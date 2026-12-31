import {rng,seedFor} from './common.ts'
import {HOUR,advance,joinCrew,finishRound,targets,scout,attack,nextSeason,defense,type World} from './world.ts'

// Only local campaigns use these simulated seats. Running one long catch-up
// or several short ones uses the same UTC slots and the same per-slot draws.
export const botName=(i:number)=>'bot-'+i
export function opponents(w:World,user:string){
 const human=w.players[user].crew
 for(const c of w.crews){
  if(c.id===human||c.members.length)continue
  w=joinCrew(w,botName(c.id),c.id,w.now)
 }
 return w
}
function step(w:World,at:number){
 w=advance(w,at)
 for(const c of w.crews){
  const p=botName(c.id)
  if(!w.players[p]?.banners)continue
  const random=rng(seedFor('pilot',w.seed,c.id,at))
  const rim=w.tiles.filter(t=>!t.protected&&!t.water&&!c.visible.includes(t.id)&&w.adj[t.id].some(i=>w.tiles[i].owner===c.id))
  w=finishRound(w,p,at)
  if(rim.length)w=scout(w,p,rim[Math.floor(rim.length*random())].id,at)
  const ids=targets(w,p)
  const score=Math.round(45+25*(random()+random()))
  const choices=ids.map(id=>({id,cost:defense(w,id,at)+(w.tiles[id].owner==null?6:0)+random()*17}))
  choices.sort((a,b)=>a.cost-b.cost)
  if(choices.length)w=attack(w,p,choices[0].id,score,at)
 }
 return w
}
export function tickPractice(w:World,now:number){
 const period=6*HOUR
 if(now>=w.end){
   for(let t=(Math.floor(w.now/period)+1)*period;t<w.end;t+=period)w=step(w,t)
   w=nextSeason(advance(w,w.end),now-now%period)
 }
 for(let t=(Math.floor(w.now/period)+1)*period;t<=now&&t<w.end;t+=period)w=step(w,t)
 return advance(w,now)
}
