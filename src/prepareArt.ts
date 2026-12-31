import {wornKeeper} from '../packages/game-core/expedition'
import {Asset} from 'expo-asset'
import {Image} from 'react-native'
import {art} from './art'
import {roles,type Save} from '../packages/game-core/progress'
import {outfitAsset} from '../packages/game-core/monthly'
import {realms} from './Realms'
import {gameProps} from './ArcadeDisplay'
import specimens from '../art/benchmarks/sizes.json'

const ready=new Set<string>()
// Decode the small persistent controls before a cold trip to the map.
// Without this the dock labels can arrive three frames before their icons.
const dock=['pier','lantern','map','play','crew','hero'].map(k=>'controls/dock-'+k)
const mapControls=[...dock,'icons/gear','icons/scout','icons/gold','icons/banner','icons/back','icons/flag','controls/bar-disabled']
// A resumed match can go straight from the menu to a running shot.
const siege=['siege/field','siege/flags','siege/catapults','siege/smoke','icons/clock',
 'siege/light','siege/heavy','siege/shield','siege/projectile',
 'games/dial','games/stopwatch','games/parachute',
 ...specimens.filter(piece=>piece.axis==='height').map(piece=>'scale/'+piece.id)]
export function prepareArt(save:Save,screen:string){
 if(screen==='Expedition'||screen==='Survey'||screen==='Round'||screen==='RouteRound')preload(['controls/wing-gold',...mapControls])
 if(screen==='Siege'||screen==='LiveSiege'||screen==='SiegeMatch')return preload(siege)
 const stage='realm/atlas/valley-'+Math.floor(save.world/2)
 if(screen==='Play')return preload([stage,...Object.values(gameProps),'divine/bravo','divine/respect','divine/wow','games/dial','games/vault','scale/ball','scale/duck','scale/mug','games/slate','touchdown/pin'])
 const keeper=wornKeeper(save)
 const outfit=keeper?.art??outfitAsset(save.role,save.skin)
 if(screen==='Session'){
   return preload([stage,'icons/medal',outfit,...(save.settings.reduced||save.settings.calm?[]:[outfit+(save.skin===4?'-loop':'-cheer')])])
 }
 const sky=realms[save.world]?.key
 const map=['icons/play','icons/map','icons/hero','icons/crew','icons/gear','icons/scout','icons/gold','icons/banner','icons/back','games/locked']
 const hero=[...roles.map(r=>'wardrobe/'+r+'-0'),'icons/medal','icons/crown','treasure/closed',outfit]
 const lookout=!keeper&&save.skin===0&&(save.role==='mage'||save.role==='knight')&&!save.settings.calm&&!save.settings.reduced?'realm/heroes/'+save.role+'-idle':outfit
 const names=screen==='Round'?[...map,lookout,'games/rope','games/stopwatch','scale/tv','scale/fridge']:screen==='Map'||screen==='Pass'||screen==='Results'?[...map,...hero,'realm/sky/'+sky,'realm/flight/'+sky]:screen==='Hero'?[...hero,'treasure/open',...(save.settings.reduced||save.settings.calm?[]:['treasure/reveal-0','treasure/reveal-1','treasure/reveal-2'])]:[]
 preload(names)
}

function preload(names:string[]){
 for(const name of names){
   if(ready.has(name)||!art[name])continue
   ready.add(name)
   void Image.prefetch(Asset.fromModule(art[name]).uri).then(ok=>{if(!ok)ready.delete(name)},()=>ready.delete(name))
 }
}
