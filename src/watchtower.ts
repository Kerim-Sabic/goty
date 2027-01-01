import type {GameId} from '../packages/game-core/common.ts'
import {inspectHex,type World} from '../packages/game-core/world.ts'

/** Comparisons only. Hidden ownership, immunity and ruins are resolved after scouting. */
export function towerPreviews(w:World,player:string):{id:number,score:number,game:GameId}[]{
 if(w.now>=w.end||!Object.hasOwn(w.players,player))return []
 const crew=w.players[player].crew
 if(!w.crews[crew]?.buildings.includes('watchtower'))return []
 const choices:{id:number,score:number,game:GameId}[]=[]
 for(const {id} of w.tiles){
   const {visible,score,game}=inspectHex(w,crew,id)
   if(!visible&&score!==null&&score<100&&game!==null)choices.push({id,score,game})
 }
 return choices.sort((a,b)=>a.score-b.score||a.id-b.id)
}
