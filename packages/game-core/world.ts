import {ids,rng,seedFor,shuffle,type GameId} from './common.ts'
import {seasonDates} from './seasons.ts'

// All timestamps are UTC milliseconds. Pass the authoritative clock and a
// server-validated score. Commit the resulting snapshot in one transaction.
export const HOUR=3_600_000, DAY=24*HOUR, SEASON=28*DAY, IMMUNITY=12*HOUR
export const BANNERS=5, FLOOR=35, BOSS=65
export const buildings=['watchtower','road','wall','market','harbor','beacon'] as const
export type Building=typeof buildings[number]
export const costs:Record<Building,number>={watchtower:36,road:60,wall:72,market:84,harbor:48,beacon:96}
export const phrases=['attack','defend','scout','build','thanks','good-game','👋','👏','💪','🎯'] as const
export type Phrase=typeof phrases[number]
const twists=['rich-ruins','relic-rush','festival'] as const
const landmarks=['Petalreach','Meridian','Emberfall','Frostveil','Sunken Crown','Cloudbreak'] as const
export type Tile={
 id:number,q:number,r:number,game:GameId,owner:number|null,capital:boolean,protected:boolean,
 score:number,capturedAt:number,decay:number,water:boolean,
 feature:'relic'|'ruins'|'shortcut'|'landmark'|null,link:number|null
}
export type Crew={
 id:number,capital:number,members:string[],gold:number,fifths:number,buildings:Building[],wall:GameId|null,
 visible:number[],relics:number[],cleared:number[]
}
type Player={crew:number,banners:number,scouts:number,litDay?:number}
type Flip={at:number,id:number,from:number|null,to:number,score:number}
type Award={day:number,crew:number,hex:number,ms:number,members:string[],outfit:string}
type Flag={at:number,winner:number,loser:number,capital:number}
type Message={at:number,player:string,crew:number,code:Phrase,id:number|null}
export type World={
 seed:number,small:boolean,season:number,start:number,end:number,now:number,limit:number,
 twist:typeof twists[number],landmark:typeof landmarks[number],tiles:Tile[],adj:number[][],
 crews:Crew[],players:Record<string,Player>,golden:number,hold:number[],awards:Award[],
 flags:Flag[],chat:Message[],events:Flip[]
 // Campaign dates can straddle a rewards season. Keep only a team's dated
 // win for Mastery, separate from the current map's playable rivalries.
 previousFlagWins?:Pick<Flag,'at'|'winner'>[]
 // Optional for saves made before the fair. Private in shared realms.
 lanterns?:{stage:number,count:number}
}
const moves=[[-1,1],[-1,0],[0,-1],[1,-1],[1,0],[0,1]]
const day=(at:number)=>Math.floor(at/DAY)
function check(ok:unknown,reason:string):asserts ok{
 if(!ok)throw new Error(reason)
}
const validTime=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<8_640_000_000_000_000-SEASON
const tile=(w:World,id:number)=>{
 check(Number.isInteger(id)&&w.tiles[id],'Unknown hex')
 return w.tiles[id]
}
const crew=(w:World,id:number)=>{
 check(Number.isInteger(id)&&w.crews[id],'Unknown crew')
 return w.crews[id]
}
function player(w:World,p:string){
 check(typeof p==='string'&&Object.hasOwn(w.players,p),'Join a crew first')
 return w.players[p]
}
function update(w:World,c:Crew){
 const crews=w.crews.slice()
 crews[c.id]=c
 return {...w,crews}
}
function change(w:World,p:string,fields:Partial<Player>){
 return {...w,players:{...w.players,[p]:{...player(w,p),...fields}}}
}
function replace(w:World,t:Tile){
 const tiles=w.tiles.slice()
 tiles[t.id]=t
 return {...w,tiles}
}
export function neighbors(w:World,id:number){
 return w.adj[tile(w,id).id].slice()
}
const distance=({q,r}:Tile)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))
function ring(radius:number){
 let q=radius,r=0
 const cells:{q:number,r:number}[]=[]
 for(const [dq,dr] of moves)for(let i=0;i<radius;i++){
   cells.push({q,r})
   q+=dq;r+=dr
 }
 return cells
}

// The hex grid stays regular for rendering. Changes to its coastline, lakes,
// starting compass points and links change the shape of playable territory.
export function createWorld(seed:number,small:boolean,now:number):World{
 check(Number.isSafeInteger(seed)&&typeof small==='boolean'&&validTime(now),'Invalid realm')
 const start=day(now)*DAY,season=Math.floor(start/SEASON),radius=small?5:7
 const n=small?4:6,worldSeed=seedFor('world',seed,season,radius),random=rng(worldSeed)
 const cells=[{q:0,r:0}]
 for(let d=1;d<=radius;d++)cells.push(...ring(d))
 const byPoint=new Map(cells.map(({q,r},i)=>[q+','+r,i]))
 const idx=(q:number,r:number)=>byPoint.get(q+','+r)!
 const adj=cells.map(({q,r})=>moves.map(([x,y])=>idx(q+x,r+y)).filter(Number.isInteger))
 const games=shuffle(cells.map((_,i)=>ids[i%ids.length]),seedFor(worldSeed,'games'))
 const tiles:Tile[]=cells.map(({q,r},id)=>({
   id,q,r,game:games[id],owner:null,capital:false,protected:false,score:40+Math.floor(random()*33),
   capturedAt:start,decay:0,water:false,feature:id===0?'landmark':null,link:null
 }))
 const positions=ring(small?4:5)
 const offset=(seedFor(seed,'spin')+season)%positions.length
 const crews:Crew[]=Array.from({length:n},(_,id)=>{
   const {q,r}=positions[(offset+id*positions.length/n)%positions.length]
   const capital=idx(q,r),visible=[capital,...adj[capital]]
   for(const cell of visible){
     const t=tiles[cell]
     t.owner=id;t.protected=true;t.capital=cell===capital;t.score=65
   }
   return {id,capital,members:[],gold:0,fifths:0,buildings:[],wall:null,visible,relics:[],cleared:[]}
 })
 // One guaranteed lake rotates on the unprotected second ring. No two water
 // cells touch. A harbor can cross one, ordinary paths go around it.
 const lake=ring(2)[(seedFor(seed,'lake')+season)%12]
 tiles[idx(lake.q,lake.r)].water=true
 const free=shuffle(tiles.filter(t=>!t.protected&&distance(t)>2),seedFor(worldSeed,'coast'))
 for(const coast of [true,false]){
   let remaining=coast?n:n-1
   for(const t of free){
     if((distance(t)===radius)!==coast||adj[t.id].some(i=>tiles[i].water))continue
     t.water=true
     if(!--remaining)break
   }
 }
 const starters=new Set<number>()
 for(const c of crews){
   const options=c.visible.flatMap(i=>adj[i]).filter(i=>!tiles[i].protected&&!tiles[i].water&&!starters.has(i))
   check(options.length,'No starting frontier')
   const first=options.sort((a,b)=>distance(tiles[a])-distance(tiles[b]))[0]
   starters.add(first);c.visible.push(first)
   tiles[first].score=42;tiles[first].game='scale'
 }
 const secrets=shuffle(tiles.filter(t=>!t.protected&&!t.water&&!t.feature&&!starters.has(t.id)),seedFor(worldSeed,'secrets'))
 for(let i=0;i<n;i++){
   secrets[i].feature='relic'
   secrets[i+n].feature='ruins'
 }
 // Pair distant endpoints. Adjacent portals would add no usable route.
 const portals=secrets.slice(2*n)
 for(let i=0;i<n;i+=2){
   const a=portals.shift()!
   const j=portals.findIndex(b=>Math.max(Math.abs(b.q-a.q),Math.abs(b.r-a.r),Math.abs(b.q+b.r-a.q-a.r))>=4)
   check(j>=0,'No distant shortcut')
   const [b]=portals.splice(j,1)
   a.feature=b.feature='shortcut';a.link=b.id;b.link=a.id
 }
 const w:World={seed,season,small,start,end:start+SEASON,now,tiles,crews,players:{},adj,limit:small?5:12,
   twist:twists[season%twists.length],landmark:landmarks[season%landmarks.length],
   golden:-1,hold:crews.map(()=>0),awards:[],flags:[],chat:[],events:[]}
 w.golden=goldenAt(w,start)
 return w
}

// A public, seeded daily rotation over capturable land, without repeats.
function goldenAt(w:World,at:number){
 const land=w.tiles.filter(t=>!t.protected&&!t.water)
 return shuffle(land,seedFor(w.seed,w.season,'golden'))[day(at)-day(w.start)].id
}
export function income(w:World,id:number){
 const c=crew(w,id)
 const base=w.tiles.reduce((v,t)=>v+(t.owner===id?(t.feature==='landmark'&&w.twist==='festival'?4:1):0),0)
 return base*(c.buildings.includes('market')?6:5)/5
}
function decay(w:World,t:Tile,at:number){
 const days=Math.floor((at-t.capturedAt)/DAY)-Math.floor((w.now-t.capturedAt)/DAY)
 if(!days)return t.decay
 const beacon=t.owner!==null&&w.crews[t.owner].buildings.includes('beacon')&&
   w.adj[t.id].some(i=>!w.tiles[i].water&&w.tiles[i].owner!==t.owner)
 return t.decay+days*(beacon?4:6)
}
export function defense(w:World,id:number,now:number){
 check(validTime(now)&&now>=w.now,'Clock went backwards')
 const t=tile(w,id)
 const wall=t.owner!==null&&w.crews[t.owner].wall===t.game
 return Math.max(FLOOR,Math.min(100,t.score+(wall?3:0))-decay(w,t,Math.min(now,w.end)))
}

// No ownership or construction changes within an advance. Thus income ticks
// and capture anniversaries can be batched without changing the result.
export function advance(w:World,now:number):World{
 check(validTime(now)&&now>=w.now,'Clock went backwards')
 const until=Math.min(now,w.end)
 if(until===w.now)return w
 const hours=Math.floor(until/HOUR)-Math.floor(w.now/HOUR)
 const crews=hours?w.crews.map(c=>{
   const amount=c.fifths+hours*Math.round(income(w,c.id)*5)
   return {...c,gold:c.gold+Math.floor(amount/5),fifths:amount%5}
 }):w.crews
 let tiles=w.tiles
 for(const t of w.tiles){
   const loss=decay(w,t,until)
   if(loss===t.decay)continue
   if(tiles===w.tiles)tiles=w.tiles.slice()
   tiles[t.id]={...t,decay:loss}
 }
 let {players,golden,awards}=w
 let hold=w.hold.slice(),at=w.now
 while(at<until){
   const date=day(at),midnight=(date+1)*DAY,stop=Math.min(until,midnight)
   const owner=tiles[golden].owner
   if(owner!==null)hold[owner]+=stop-at
   at=stop
   if(at<midnight)break
   const ms=Math.max(...hold)
   if(ms){
     // Resolve an exact aggregate tie with a pre-seeded order independent
     // of account age, login time or the owner at the end of the day.
     const winner=shuffle(crews,seedFor(w.seed,date,'tie')).find(c=>hold[c.id]===ms)!
     awards=[...awards,{day:date,crew:winner.id,hex:golden,ms,members:winner.members.slice(),outfit:'golden-'+date}]
   }
   hold=crews.map(()=>0)
   if(at<w.end)golden=goldenAt(w,at)
 }
 if(day(until)!==day(w.now)){
   players=Object.fromEntries(Object.entries(players).map(([name,p])=>[name,{...p,banners:BANNERS}]))
 }
 const next={...w,now:until,tiles,crews,players,awards,golden,hold}
 if(next.previousFlagWins&&seasonDates(until).start>w.start)delete next.previousFlagWins
 return next
}
function active(w:World,now:number){
 const next=advance(w,now)
 check(next.now<next.end,'Season ended')
 return next
}
export function nextSeason(w:World,now=w.end):World{
 check(validTime(now)&&now>=w.end,'Season still live')
 const start=w.start+Math.floor((now-w.start)/SEASON)*SEASON
 const next=createWorld(w.seed,w.small,start)
 for(const [p,v] of Object.entries(w.players)){
   next.players[p]={crew:v.crew,scouts:v.scouts,banners:BANNERS}
   next.crews[v.crew].members.push(p)
 }
 // The previous day's recipients may still be offline at rollover. Retain
 // their dated outfit receipts until the reward service has claimed them.
 next.awards=advance(w,w.end).awards.slice()
 // Both calendars run for 28 days. Only the immediately preceding map
 // can overlap this pass. One victory per crew completes the flag goal.
 const from=seasonDates(now).start
 if(from<w.end){
   const wins:NonNullable<World['previousFlagWins']>=[]
   for(const {at,winner} of w.flags??[]){
     if(at>=from&&at>=w.start&&at<w.end&&!wins.some(f=>f.winner===winner))wins.push({at,winner})
   }
   if(wins.length)next.previousFlagWins=wins
 }
 return advance(next,now)
}

export function joinCrew(world:World,p:string,id:number,now:number):World{
 const w=active(world,now),c=crew(w,id)
 check(typeof p==='string'&&/^[a-zA-Z0-9_.:@-]{1,128}$/.test(p)&&!Object.hasOwn(Object.prototype,p),'Invalid player')
 check(!Object.hasOwn(w.players,p),'Already in a crew')
 check(c.members.length<w.limit,'Crew full')
 const joined=update(w,{...c,members:[...c.members,p]})
 return {...joined,players:{...w.players,[p]:{crew:id,banners:BANNERS,scouts:0}}}
}
// Call exactly once per replay-verified completion, including losses and War.
// A platform ledger is responsible for de-duplicating submitted round IDs.
export function finishRound(world:World,p:string,now:number):World{
 const w=active(world,now)
 return change(w,p,{scouts:player(w,p).scouts+1})
}
export function canScout(w:World,p:string,id:number){
 const who=player(w,p)
 return w.now<w.end&&who.scouts>0&&!w.crews[who.crew].visible.includes(tile(w,id).id)
}
export function scout(world:World,p:string,id:number,now:number):World{
 const w=active(world,now),who=player(w,p)
 check(canScout(w,p,id),'Scout unavailable')
 return discover(change(w,p,{scouts:who.scouts-1}),w.crews[who.crew],id)
}
function discover(w:World,c:Crew,id:number){
 const found={...c,visible:[...c.visible,id]}
 if(w.tiles[id].feature==='relic'){
   found.relics=[...c.relics,id]
   found.gold+=w.twist==='relic-rush'?40:20
 }
 return update(w,found)
}
// A scouted ruin is an independent solo boss. Its first successful clear
// pays the crew once, even if another member tries the same boss later.
export function raid(world:World,p:string,id:number,score:number,now:number):World{
 const w=active(world,now),c=w.crews[player(w,p).crew]
 check(tile(w,id).feature==='ruins'&&c.visible.includes(id)&&!c.cleared.includes(id),'No active ruin')
 validScore(score)
 if(score<=BOSS)return w
 return update(w,{...c,cleared:[...c.cleared,id],gold:c.gold+(w.twist==='rich-ruins'?100:50)})
}
export function build(world:World,id:number,building:Building,region:GameId,now:number):World{
 const w=active(world,now),c=crew(w,id)
 check(buildings.includes(building)&&ids.includes(region),'Invalid building or region')
 check(c.buildings.length<3&&!c.buildings.includes(building),'Invalid slot')
 const price=costs[building]
 check(c.gold>=price,'Insufficient gold')
 return update(w,{...c,gold:c.gold-price,buildings:[...c.buildings,building],wall:building==='wall'?region:c.wall})
}

// Normal movement needs one scouted land neighbor of the crew. A road
// permits a blind attack through two connected friendly cells. A harbor
// can bridge a single water cell. A shortcut requires its far end to be held.
function route(w:World,c:Crew,t:Tile,known:boolean){
 if(t.water||t.protected||t.owner===c.id)return false
 if(known&&t.link!==null&&w.tiles[t.link].owner===c.id)return true
 for(const via of w.adj[t.id]){
   const middle=w.tiles[via]
   if(middle.owner===c.id){
     if(known||c.buildings.includes('road')&&w.adj[via].some(i=>w.tiles[i].owner===c.id))return true
   }else if(known&&middle.water&&c.buildings.includes('harbor')&&w.adj[via].some(i=>w.tiles[i].owner===c.id))return true
 }
 return false
}
export function inspectHex(w:World,crewId:number,id:number){
 const c=crew(w,crewId),t=tile(w,id)
 const visible=c.visible.includes(id)
 const preview=!t.water&&(visible||c.buildings.includes('watchtower')&&route(w,c,t,true))
 return {visible,game:preview?t.game:null,score:preview?defense(w,id,w.now):null,feature:visible?t.feature:null}
}
function ready(w:World,c:Crew,t:Tile){
 return (t.owner===null||w.now>=t.capturedAt+IMMUNITY)&&route(w,c,t,c.visible.includes(t.id))
}
// Route and resources for an attack in progress. This says nothing about
// an individual ticket's validity. settleAttack checks its date and identity.
export function canContinueAttack(w:World,p:string,id:number){
 const who=player(w,p),target=tile(w,id)
 return w.now<w.end&&who.banners>0&&ready(w,w.crews[who.crew],target)
}
// A tie never takes land. Don't recommend or issue a new attack when a
// crew can see that even 100 won't win. A blind road reveals no such hint.
function offered(w:World,c:Crew,t:Tile){
 return ready(w,c,t)&&inspectHex(w,c.id,t.id).score!==100
}
export function canAttack(w:World,p:string,id:number){
 const who=player(w,p),target=tile(w,id)
 return w.now<w.end&&who.banners>0&&offered(w,w.crews[who.crew],target)
}
export function targets(w:World,p:string):number[]{
 const who=player(w,p)
 if(w.now===w.end||!who.banners)return []
 const c=w.crews[who.crew]
 return w.tiles.filter(t=>offered(w,c,t)).map(t=>t.id)
}
export function nextHex(w:World,p:string){
 const c=w.crews[player(w,p).crew]
 let best:number|null=null,score=Infinity
 for(const id of targets(w,p)){
   // Do not leak the strength of a hidden tile through recommendations.
   const target=inspectHex(w,c.id,id).score??101
   if(target<score){best=id;score=target}
 }
 if(best!==null||w.now>=w.end)return best
 return w.tiles.find(t=>!c.visible.includes(t.id)&&route(w,c,t,true)&&inspectHex(w,c.id,t.id).score!==100)?.id??null
}
function validScore(score:number){
 check(Number.isInteger(score)&&score>=0&&score<=100,'Invalid score')
}
// Trusted result only. A legal attempt spends one banner regardless of the
// outcome. An ineligible, stale or malformed submission changes nothing.
export function attack(world:World,p:string,id:number,score:number,now:number):World{
 validScore(score)
 const w=active(world,now)
 check(canAttack(w,p,id),'Attack unavailable')
 return applyAttack(w,p,id,score)
}
function applyAttack(w:World,p:string,id:number,score:number){
 const now=w.now,who=player(w,p),t=tile(w,id),c=w.crews[who.crew]
 let next=change(w,p,{banners:who.banners-1})
 if(score<=defense(w,id,now))return next
 if(!c.visible.includes(id))next=discover(next,c,id)
 const flip={at:now,id,from:t.owner,to:c.id,score}
 const captured=replace(next,{...t,owner:c.id,score,capturedAt:now,decay:0})
 return {...captured,events:[...w.events.slice(-127),flip]}
}
// Persist the ticket on the trusted side. Use game-core.generate with mode
// war, replay the moves and reject impossible times before settleAttack.
// Same difficulty for all rivals, distinct seed per player and spent banner.
export function attackTicket(world:World,p:string,id:number,now:number){
 const w=active(world,now)
 check(canAttack(w,p,id),'Attack unavailable')
 return issue(w,p,id)
}
function issue(w:World,p:string,id:number){
 const now=w.now,who=player(w,p),t=tile(w,id)
 return {player:p,id,issuedAt:now,banners:who.banners,owner:t.owner,capturedAt:t.capturedAt,game:t.game,
   difficulty:'medium' as const,mode:'war' as const,
   seed:seedFor('attack',w.seed,w.start,day(now),p,who.banners,id)}
}
export function settleAttack(world:World,ticket:ReturnType<typeof attackTicket>,score:number,now:number){
 const w=active(world,now)
 check(ticket&&validTime(ticket.issuedAt)&&ticket.issuedAt<=now&&day(ticket.issuedAt)===day(now),'Expired attack')
 // A wall or newly scouted defence can reach 100 during play. The offer
 // check applies only at issue. Keep every original settlement check.
 check(canContinueAttack(w,ticket.player,ticket.id),'Attack unavailable')
 const next=issue(w,ticket.player,ticket.id)
 check(next.seed===ticket.seed&&next.banners===ticket.banners&&next.owner===ticket.owner&&
   next.capturedAt===ticket.capturedAt&&next.game===ticket.game&&next.mode===ticket.mode&&
   next.difficulty===ticket.difficulty,'Stale attack')
 validScore(score)
 return applyAttack(w,ticket.player,ticket.id,score)
}

export function quickChat(world:World,p:string,code:Phrase,id:number|null,now:number):World{
 const w=active(world,now),who=player(w,p)
 check(phrases.includes(code),'Use quick chat')
 if(id!==null)tile(w,id)
 const message={at:now,player:p,crew:who.crew,code,id}
 return {...w,chat:[...w.chat.slice(-63),message]}
}
export function siegePairs(w:World):[number,number][]{
 if(w.now>=w.end||new Date(w.now).getUTCDay()!==6)return []
 const result:[number,number][]=[]
 for(const a of w.crews)for(const b of w.crews){
   if(a.id>=b.id||a.members.length<5||b.members.length<5)continue
   if(w.flags.some(f=>day(f.at)===day(w.now)&&Math.min(f.winner,f.loser)===a.id&&Math.max(f.winner,f.loser)===b.id))continue
   if(w.tiles.some(t=>t.owner===a.id&&w.adj[t.id].some(i=>w.tiles[i].owner===b.id)))result.push([a.id,b.id])
 }
 return result
}
// Only the authoritative 5v5 Siege resolver calls this. A flag is a trophy,
// never a transfer of the losing capital or its permanent ring.
export function recordSiege(world:World,winner:number,loser:number,now:number):World{
 const w=active(world,now)
 crew(w,winner);crew(w,loser)
 check(siegePairs(w).some(([a,b])=>a===Math.min(winner,loser)&&b===Math.max(winner,loser)),'No Saturday match')
 return {...w,flags:[...w.flags,{at:now,winner,loser,capital:w.crews[loser].capital}]}
}
export function replay(w:World,since:number){
 check(validTime(since)&&since<=w.now,'Invalid replay time')
 const events=w.events.filter(e=>e.at>since)
 return events.map((e,i)=>({...e,offset:Math.floor(5000*i/events.length)}))
}
