import {SCALE_REVS,type ScaleRev} from './scaleRevision.ts'
import {knownEdition,type PlayEdition} from './playEdition.ts'
import {type GameId, type Locale,type Mode,utcDate,points} from './common.ts'
import {rememberEvicted} from './eventMemory.ts'

export const ranks=['Rookie','Scout','Pathfinder','Keeper','Captain','Master','Champion','Legend']
export const rankCosts=[0,150,500,1100,2100,3800,6300,10000]
export function gameRank(xp:number){return ranks.filter((_,i)=>xp>=rankCosts[i]).at(-1)??ranks[0]}
export const heroLevel=(xp:number)=>1+Math.floor(xp/250)
import {roles,type Role} from './roles.ts'
export {roles,type Role}
export const outfits=['Cloudbreak','Emberfall','Frostveil','Sunken Crown','Celestial']
export const prizeNames=['Emberfall','Frostveil','Sunken Crown']
export type Stat={count:number,best:number,xp:number,total:number}
export type Entry={difficulty?:import('./common.ts').Difficulty,locale?:Locale,variant?:string,skills?:import('./instinct.ts').TrialScore[],edition?:PlayEdition,scaleRev?:ScaleRev,dailyRev?:'almanac-1',game:GameId,seed:number,mode:Mode,day:string,score:number,ms:number}
export const blank:Stat={count:0,best:0,xp:0,total:0}
export type Card={id:string,name:string,art?:string,description?:string}
export type Save={
 favourites?:GameId[],
 instinctPractice?:import('./practiceBook.ts').PracticeBook,
 editionDays?:Record<string,PlayEdition>
 bridge?:import('./expedition.ts').BridgeBook
 // A free private look. Never mirrored into the paid or public inventory.
 ridgeOutfit?:string
 stationOutfit?:string
 realmOutfit?:string
 events?:import('./events.ts').EventRecord
 // What event windows still need from rounds that left history (eventMemory.ts). Bounded.
 eventMemory?:import('./events.ts').EventMemory
 wishlist?:string[],
 emblem?:{mark:number,ink:number},
 keepsakes?:import('./achievements.ts').Keepsakes,
 version:2,locale:Locale,started:boolean,xp:number,rounds:number,scouts:number,role:Role,skin:number,
 chosen:boolean,world:number,heroSkins:string[],opened:number,owned:string[],landmark?:string,
 atlas:Card[],stats:Partial<Record<GameId,Stat>>,history:Entry[],
 // Unlike history, this index survives the 512-entry activity limit.
 scaleDays?:Record<string,ScaleRev>,
 // The Nobody Daily revision of each UTC day played under one. Written once, never changed by a later schedule.
 nobodyDays?:Record<string,'almanac-1'>,
 daily:Record<string,number>,streak:number,lastDaily?:string,
 settings:{sound:boolean,haptics:boolean,reduced:boolean,large:boolean,calm:boolean,music:boolean,score:boolean,alerts:boolean},
 crew:number|null
}
export function init(locale:Locale='en'):Save{
 return {version:2,started:false,locale,xp:0,rounds:0,scouts:0,role:'knight',chosen:false,world:1,skin:0,
  opened:0,heroSkins:roles.map(h=>h+'-0'),owned:[],atlas:[],stats:{},history:[],daily:{},streak:0,crew:null,
  settings:{sound:true,haptics:true,reduced:false,large:false,calm:false,music:true,score:true,alerts:false}}
}
// Pre-score saves used the effects switch as a master mute. Both local and
// cloud restores must honour it, including the first frame after restore.
export function readSettings(raw?:Partial<Save['settings']>):Save['settings']{
 const settings=init().settings
 if(!raw)return settings
 for(const key of Object.keys(settings) as (keyof typeof settings)[]){
   const v=raw[key]
   if(typeof v==='boolean')settings[key]=v
 }
 if(typeof raw.score!=='boolean')settings.score=settings.music=settings.sound&&settings.music
 if(settings.calm)settings.alerts=false
 return settings
}
/** Opens a Daily on the device. Pass the revision the board is dealt with, so an interrupted start keeps it. */
export function consumeDaily(s:Save,game:GameId,day=utcDate(),dailyRev?:'almanac-1',edition?:PlayEdition,scaleRev?:ScaleRev):Save{
 const key=day+'/'+game
 if(key in s.daily)throw Error('Daily used')
 const next={...s,daily:{...s.daily,[key]:-1}}
 if(game==='scale'&&scaleRev&&SCALE_REVS.includes(scaleRev))return {...next,scaleDays:{...s.scaleDays,[day]:scaleRev}}
 if(knownEdition(game,edition))return {...next,editionDays:{...s.editionDays,[key]:edition}}
 return game==='nobody'&&dailyRev==='almanac-1'?recordNobodyDay(next,day,dailyRev):next
}
/** The first recorded revision of a day is kept. */
function recordNobodyDay(s:Save,day:string,rev:'almanac-1'):Save{
 return s.nobodyDays?.[day]!==undefined?s:{...s,nobodyDays:{...s.nobodyDays,[day]:rev}}
}
export function earned(s:Save){return Math.min(12,Math.floor(s.rounds/3))}
export function nextPrize(s:Save){
 if(s.opened>=earned(s))return
 const n=s.opened
 const skin=1+Math.floor(n/4)
 const role=[s.role,...roles.filter(r=>r!==s.role)].find(r=>!s.heroSkins.includes(r+'-'+skin))
 return role?{role,skin}:undefined
}
export function collect(s:Save){
 const next=nextPrize(s)
 if(!next)return s
 return {...s,opened:s.opened+1,heroSkins:[...s.heroSkins,next.role+'-'+next.skin]}
}
// Early versions used Wikidata IDs for both a measured specimen and its
// namesake in the stadium. Give specimens their own key, even on older saves.
export function atlasCards(cards:Card[]){
 const unique=new Map<string,Card>()
 for(const card of cards){
  const item=card.art?.startsWith('scale/')&&!card.id.startsWith('scale:')?{...card,id:'scale:'+card.id}:card
  unique.set(item.id,item)
 }
 return [...unique.values()]
}
export function reward(s:Save,entry:Entry,cards:Card[]=[]):Save{
 if(!Number.isSafeInteger(entry.score)||entry.score!==points(entry.score)||!Number.isFinite(entry.ms)||entry.ms<0)throw Error('Unverified result')
 const {game,day,score,mode}=entry
 const xp=10+Math.ceil(score*.6)
 const stat=s.stats[game]??blank
 const stats={...s.stats,[game]:{count:stat.count+1,best:Math.max(score,stat.best),xp:stat.xp+score,total:stat.total+score}}
 const atlas=atlasCards([...s.atlas,...cards])
 const full=[entry,...s.history]
 const next={...s,keepsakes:s.keepsakes&&{...s.keepsakes,xp:s.keepsakes.xp+xp},stats,atlas,scouts:s.scouts+1,xp:s.xp+xp,rounds:s.rounds+1,history:full.slice(0,512)}
 // Only when rounds actually leave history: keep the event progress, including goals after a claim.
 if(full.length>512){
  const memory=rememberEvicted(next,full.slice(512),day)
  if(memory)next.eventMemory=memory
  else delete next.eventMemory
 }
 if(mode==='daily'){
  const key=day+'/'+game
  if(s.daily[key]!==-1)throw Error('Daily not open')
  next.daily={...s.daily,[key]:score}
  if(knownEdition(game,entry.edition)&&!s.editionDays?.[day+'/'+game])next.editionDays={...s.editionDays,[day+'/'+game]:entry.edition}
  if(game==='scale'&&entry.scaleRev&&SCALE_REVS.includes(entry.scaleRev))next.scaleDays={...s.scaleDays,[day]:entry.scaleRev}
  if(game==='nobody'&&entry.dailyRev==='almanac-1'&&s.nobodyDays?.[day]===undefined)next.nobodyDays={...s.nobodyDays,[day]:entry.dailyRev}
  if(!s.settings.calm&&s.lastDaily!==day){
   const gap=s.lastDaily?(Date.parse(day)-Date.parse(s.lastDaily))/86400000:Infinity
   next.streak=gap<=3?s.streak+1:1
   next.lastDaily=day
  }
 }
 return next
}
