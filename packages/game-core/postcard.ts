import {ids,type GameId,type Locale} from './common.ts'
import {roles,type Role} from './progress.ts'
import {goals} from './achievements.ts'

// A snapshot for display only. It cannot identify a player, grant inventory,
// report a result, count as a daily, or make a request on behalf of the owner.
export type IslandCard={
 world:number,crew:number,role:Role,skin:number,landmark?:string,
 held:number,game:GameId,seed:number,locale:Locale
}
const capitals=[undefined,'sun','moon']
const languages:readonly Locale[]=['en','bs','hr','sr']
export function heldTiles(best:number,marks:Record<number,number>){
 return goals.reduce((mask,goal,i)=>(marks[i]>goal||i===7&&best>42||i===8)?mask|(1<<i):mask,0)
}
export function encodeIsland(card:IslandCard){
 return ['i1',card.world,card.crew,roles.indexOf(card.role),card.skin,capitals.indexOf(card.landmark),
  card.held.toString(36),card.game,card.seed.toString(36),card.locale].join('.')
}
export function readIsland(code:unknown):IslandCard|undefined{
 if(typeof code!=='string'||code.length>64||!/^[a-z0-9.]+$/.test(code))return
 const [v,w,c,r,s,k,h,g,n,l]=code.split('.')
 if(v!=='i1'||!/^\d$/.test(w)||!/^\d$/.test(c)||!/^\d$/.test(r)||!/^\d{1,2}$/.test(s)||!/^\d$/.test(k))return
 const game=ids.find(x=>x===g),locale=languages.find(x=>x===l)
 const world=+w,crew=+c,role=roles[+r],skin=+s,held=parseInt(h,36),seed=parseInt(n,36)
 if(!game||!locale||!role||world>5||crew>5||skin>17||+k>=capitals.length)return
 if(skin>=5&&skin<=16&&roles[(skin-5)%4]!==role)return
 if(!Number.isInteger(held)||held>=1<<goals.length||!(held&256)||!Number.isInteger(seed)||seed>0xffffffff)return
 const card={world,crew,role,skin,landmark:capitals[+k],held,game,seed,locale}
 return encodeIsland(card)===code?card:undefined
}
export function islandChallenge(card:IslandCard,viewer:Locale){
 const {game:id,seed}=card
 return {id,seed,locale:id==='nobody'||id==='lockpick'||id==='lasso'?card.locale:viewer,
  mode:'endless' as const,difficulty:'easy' as const,challenge:true,visit:true}
}
