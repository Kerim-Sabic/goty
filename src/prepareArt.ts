import {wornKeeper} from '../packages/game-core/expedition'
import {Asset} from 'expo-asset'
import {Image} from 'react-native'
import {art} from './art'
import {nextPrize,roles,type Save} from '../packages/game-core/progress'
import {outfitAsset} from '../packages/game-core/monthly'
import {realms} from './Realms'
import specimens from '../art/benchmarks/sizes.json'

const ready=new Set<string>()
// Button faces, the map counters and tab symbols are now self-contained.
const mapControls=['icons/flag']
// A resumed match can go straight from the menu to a running shot.
const siege=['siege/field','siege/flags','siege/catapults','siege/smoke','icons/clock',
 'siege/light','siege/heavy','siege/shield','siege/projectile',
 'games/dial','games/stopwatch','games/parachute',
 ...specimens.filter(piece=>piece.axis==='height').map(piece=>'scale/'+piece.id)]
export function prepareArt(save:Save,screen:string){
 if(screen==='Expedition'||screen==='Survey'||screen==='Round'||screen==='RouteRound')preload(mapControls)
 if(screen==='Siege'||screen==='LastVolley'||screen==='LiveSiege'||screen==='SiegeMatch')return preload(siege)
 const stage='realm/deck-'+save.world
 // Full Play pieces load from the selection itself. Give the strip and the
 // active realm priority over artwork the guest may never choose.
 if(screen==='Play')return preload(['games/miniatures',stage])
 const keeper=wornKeeper(save)
 const outfit=keeper?.art??outfitAsset(save.role,save.skin)
 if(screen==='Session'){
   return preload([stage,'games/contact',outfit,...(save.settings.reduced||save.settings.calm?[]:[outfit+(save.skin===4?'-loop':'-cheer')])])
 }
 const sky=realms[save.world]?.key
 const hero=[...roles.map(r=>'wardrobe/'+r+'-0'),'icons/medal','icons/crown','treasure/closed',outfit]
 const lookout=!keeper&&save.skin===0&&(save.role==='mage'||save.role==='knight')&&!save.settings.calm&&!save.settings.reduced?'realm/heroes/'+save.role+'-idle':outfit
 // A new visitor often opens Play straight from the map. Leave the locked
 // treasure and unselected outfits to Hero, and warm bridge props on its route.
 if(screen==='Round')return preload([lookout])
 if(screen==='Expedition')return preload(['scale/tv','scale/fridge'])
 if(screen==='Map'||screen==='Pass'||screen==='Results')
   return preload([outfit,'icons/crown','realm/sky/'+sky,'realm/flight/'+sky])
 if(screen==='Hero')return preload(hero)
 if(screen==='Treasure'){
   const prize=nextPrize(save)
   if(prize)preload(['treasure/open',outfitAsset(prize.role,prize.skin)])
 }
}

function preload(names:string[]){
 for(const name of names){
   if(ready.has(name)||!art[name])continue
   ready.add(name)
   void Image.prefetch(Asset.fromModule(art[name]).uri).then(ok=>{if(!ok)ready.delete(name)},()=>ready.delete(name))
 }
}
