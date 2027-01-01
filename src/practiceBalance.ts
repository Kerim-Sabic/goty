import {BANNERS,DAY,type World} from '../packages/game-core/world.ts'

// A saved local map belongs to both the banner and the chosen board size.
export const practiceKey=(crew:number,small:boolean)=>String(crew)+(small?'-91':'-169')

// Preview only the player's two counters. Bots cannot spend a player's
// scouts or banners. Joining still advances the full simulation in Game.
export function practiceBalance(saved:World|undefined,player:string,now:number){
 const prior=saved?.players[player]
 if(!saved||!prior)return {returning:false,banners:BANNERS,scouts:0}
 const dayChanged=Math.floor(now/DAY)>Math.floor(saved.now/DAY)
 return {returning:true,banners:dayChanged?BANNERS:prior.banners,scouts:prior.scouts}
}
