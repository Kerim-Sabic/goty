import {cloudLooks} from './cloudLooks.ts'
import {petalLooks} from './petalLooks.ts'
import {meridianLooks} from './meridianLooks.ts'
import {emberLooks} from './emberLooks.ts'
import {frostLooks} from './frostLooks.ts'
import {sunkenLooks} from './sunkenLooks.ts'

// The same order as the realm map and its horizon art. Every collection has
// one set that can be earned in play and a separate set for preview only.
export const collections=[
 {title:'Cloudbreak',id:'petal-cloud',looks:cloudLooks,mascot:1},
 {title:'Petalreach',id:'petal-canal',looks:petalLooks,mascot:2},
 {title:'Meridian',id:'family-meridian',looks:meridianLooks,mascot:1},
 {title:'Emberfall',id:'family-emberfall',looks:emberLooks,mascot:0},
 {title:'Frostveil',id:'family-frostveil',looks:frostLooks,mascot:0},
 {title:'Sunken Crown',id:'family-sunken',looks:sunkenLooks,mascot:1},
] as const
export type Family=0|1|2|3|4|5
export type Outfit=typeof collections[number]['looks'][number]
const index=new Map<string,{world:Family,look:Outfit}>()
const wearableSets=new Set<string>()
const shareArt=new Set<string>()
collections.forEach(({looks},world)=>{
 wearableSets.add(looks[0].set)
 for(const look of looks){
   index.set(look.id,{world:world as Family,look})
   if(look.set===looks[0].set)shareArt.add(look.art)
 }
})
// Share previews and exports use the same catalogue as the local wardrobe.
export const isEarnablePortrait=(key:string)=>shareArt.has(key)
export const isRewardSet=(name:string)=>wearableSets.has(name)
export const findOutfit=(id?:string)=>id===undefined?undefined:index.get(id)
export const wardrobeWorld=(id?:string):Family|undefined=>findOutfit(id)?.world
