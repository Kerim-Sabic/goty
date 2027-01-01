import {discoveryRecap} from '../packages/game-core/rare.ts'
import {compareCards,isCompareRound} from '../packages/game-core/compareEdition'
import {atlasCards as destinationCards,isAtlasRound} from '../packages/game-core/atlasEdition'
import {instinctScores} from '../packages/game-core/instinct'
import {createWorld,joinCrew,advance,nextSeason,attackTicket,finishRound,settleAttack,scout,raid,type World} from '../packages/game-core/world'
import {settleSeason} from '../packages/game-core/achievements'
import {opponents,tickPractice} from '../packages/game-core/practice'
import {seedFor,utcDate,type GameId} from '../packages/game-core/common'
import {sessionResult as nobodyResult} from '../packages/game-core/answerSession.ts'
import {type NobodyMoves} from '../packages/game-core/nobody'
import {touchdownCards} from '../packages/game-core/touchdown'
import {topCards} from '../packages/game-core/top'
import {lassoView,type LassoRound} from '../packages/game-core/lasso'
import {chain} from '../packages/game-core/scale'
import {init,readSettings, reward,atlasCards,type Save,type Card} from '../packages/game-core/progress'
import {shapeOfBackup} from '../packages/game-core/backup'
import {openSave} from './saveSlot'
import {readQueue,type Unconfirmed} from './finishQueue'
import type {Finished,Ticket} from './Arcade'
import {getLocales} from 'expo-localization'

export const local='traveller'
export const crewNames=['Greenfinches','Red Foxes','Kingfishers','Night Owls','Wildcats','Sea Wolves']
export type Journey={lastSettlement?:string,unconfirmed?:Unconfirmed[],reserves?:Record<string,World>,save:Save,solo:World,realm?:World,preview:Record<number,number>,territory:boolean}
export function worldOf(j:Journey){return j.save.crew==null?j.solo:j.realm!}
export function putWorld(j:Journey,w:World):Journey {
 return {...j,[j.save.crew==null?'solo':'realm']:w,save:{...j.save,keepsakes:settleSeason(j.save,w,local,Date.now()),world:worldOf(j).season!==w.season?(j.save.world+1)%6:j.save.world,scouts:w.players[local].scouts}}
}
export function current(w:World,clock=Date.now()){
 const now=Math.max(w.now,clock)
 return tickPractice(opponents(w,local),now)
}
export function newWorld(crew=0,small=true,now=Date.now()){
 return opponents(joinCrew(createWorld(seedFor('Cloud fleet',small?1:0),small,now),local,crew,now),local)
}
export function loadJourney(){
 const code=getLocales()[0]?.languageCode
 const fresh=init(code==='bs'||code==='hr'||code==='sr'?code:'en')
 return openSave<Journey>(()=>localStorage,file=>{
   if(file?.save?.version!==2)return
   const save={...fresh,...file.save,settings:readSettings(file.save.settings)}
   if(!file.realm?.players?.[local])save.crew=null
   const v={...file,save,preview:file.preview??{},territory:!!file.territory}
   if(!shapeOfBackup(v))return
   v.unconfirmed=readQueue(v.unconfirmed,v.lastSettlement)
   save.atlas=atlasCards(save.atlas)
   return v
 },v1=>{
   if(v1){
     fresh.started=!!v1.captured
     for(const key of ['sound','haptics','reduced','calm','large'] as const)if(typeof v1[key]==='boolean')fresh.settings[key]=v1[key]
     if(v1.sound===false)fresh.settings.score=fresh.settings.music=false
     if(Number.isSafeInteger(v1.attempts)&&v1.attempts>0&&Number.isInteger(v1.best)&&v1.best>=0&&v1.best<=100)
      fresh.stats.scale={best:v1.best,xp:v1.best,count:v1.attempts,total:v1.best}
   }
   return {save:fresh,solo:newWorld(),preview:{},territory:false}
 })
}
export function discoveries({ticket,round,moves}:Finished):Card[]{
 if(ticket.id==='touchdown')return isAtlasRound(round)?destinationCards(round,moves):touchdownCards(round,moves)
 if(ticket.id==='top')return isCompareRound(round)?compareCards(round,moves):topCards(round,moves)
 if(ticket.id==='lasso'){
   const r=round as LassoRound
   return (lassoView(r,moves.pulls)?.bundled??[]).map(i=>{
     const g=r.groups[i]
     return {id:'lasso-'+ticket.locale+'-'+g.id,name:g.name,description:g.members.map(n=>r.words[n]).join(' · '),art:'games/rope'}
   })
 }
 if(ticket.id==='scale')return [round.piece,round.reference].map(n=>{
  const o=chain[n]
  return {id:'scale:'+o.qid,name:o.name,art:'scale/'+o.id,description:o.truth+' '+o.unit+' · '+o.axis}
 })
 if(ticket.id==='nobody')return (moves as NobodyMoves).answers.flatMap((x,i)=>{
  const r=x.tries?discoveryRecap(round,x):nobodyResult(round,i,x.text)
  if(!r)return []
  return [...(r.tried??(r.pick?[r.pick]:[])),...r.missed].map(a=>({id:a.qid,name:a.name,art:'realm/0',description:x.id.replaceAll('_',' ')+' · '+a.hands+' / 100 hands'}))
 })
 if(ticket.id==='lockpick')return (round.secrets as string[]).map(word=>({id:'dial-'+ticket.locale+'-'+word,name:word,art:'games/dial',description:'Lockpick'}))
 return []
}
export type Pending={kind:'boss'|'attack',id:number,issued?:ReturnType<typeof attackTicket>}
export function conclude(j:Journey,r:Finished,pending?:Pending,day=utcDate(),now=Date.now()){
 const {ticket,score}=r
 const mode=ticket.challenge?'duel':ticket.mode
 const save=reward(j.save,{game:ticket.id,score,mode,seed:ticket.seed,ms:r.elapsedMs,day,
   ...(ticket.edition==='instinct-1'?{skills:instinctScores(r.round,r.moves)}:{}),
   ...(ticket.edition?{edition:ticket.edition,difficulty:ticket.difficulty,locale:ticket.locale,...(ticket.variant?{variant:ticket.variant}:{})}:{}),...(ticket.scaleRev?{scaleRev:ticket.scaleRev}:{})},discoveries(r))
 let w=current(worldOf(j),now),message='',taken=false
 w=finishRound(w,local,w.now)
 if(pending){
  const id=pending.id,me=w.players[local]
  try{
   if(pending.kind==='boss'){
    w=raid(w,local,id,r.score,w.now)
    taken=w.crews[me.crew].cleared.includes(id)
    message=taken?'Ruins cleared':'Boss defended'
   }else if(pending.issued){
    w=settleAttack(w,pending.issued,r.score,w.now)
    taken=w.tiles[id].owner===me.crew
    message=taken?'Hex captured':'Defended'
   }
  }catch{message='Territory changed · scout earned'}
 }
 return {journey:putWorld({...j,save},w),message,taken}
}
// The same prompt can have a different answer roster in regional Endless.
export function disputeDetails(ticket:Ticket,prompt:string,text:string){
 // Quick dip's "day" travels with the display and history. The ticket
 // authority issued the base roster, so the report must name that roster.
 return {prompt,text,locale:ticket.locale,...(ticket.edition?{edition:ticket.edition}:{}),
  ...(ticket.edition==='discovery-1'&&ticket.variant&&ticket.variant!=='day'?{variant:ticket.variant}:{})}
}
export function dispute(ticket:Ticket,prompt:string,text:string){
 if(ticket.id!=='nobody')return
 const key='witlands.disputes.1'
 const queue=JSON.parse(localStorage.getItem(key)??'[]')
 localStorage.setItem(key,JSON.stringify([...queue.slice(-499),{...disputeDetails(ticket,prompt,text),time:Date.now()}]))
}
