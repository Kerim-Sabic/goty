import {roles,type Save} from './progress.ts'
import {ids} from './common.ts'
import {mirrorRights} from './receipts.ts'
import type {World} from './world.ts'

export function requireAccount(reviewed:string,active?:string){
 if(!reviewed||reviewed!==active)throw Error('Account changed')
 return reviewed
}
type Copy={reserves?:Record<string,World>,save:Save,solo:World,realm?:World,preview:Record<string,number>,territory:boolean}
function localMap(w:World){
 const size=w?.small?91:169
 const crew=w?.crews?.[w?.players?.traveller?.crew]
 return !!crew&&Array.isArray(w?.tiles)&&w.tiles.length===size&&w.adj?.length===size
   &&w.tiles.every((t,i)=>t?.id===i&&ids.includes(t.game)&&Array.isArray(w.adj[i]))
   &&Array.isArray(w.events)&&Array.isArray(w.awards)&&Number.isSafeInteger(w.now)
   &&Number.isSafeInteger(w.end)&&w.now<=w.end
}
// An opt-in personal backup can never grant a paid entitlement or settle a match.
export function shapeOfBackup(value:unknown):value is Copy{
 const j=value as Copy,s=j?.save
 return s?.version===2&&roles.includes(s.role)&&Number.isInteger(s.world)&&s.world>=0&&s.world<6
   &&['en','bs','hr','sr'].includes(s.locale)&&s.settings!=null&&s.stats!=null&&s.daily!=null
   &&Number.isSafeInteger(s.xp)&&s.xp>=0&&Number.isSafeInteger(s.rounds)&&s.rounds>=0
   &&Array.isArray(s.atlas)&&s.atlas.every(c=>typeof c?.name==='string'&&typeof c?.id==='string')
   &&Array.isArray(s.history)&&Array.isArray(s.heroSkins)&&!!j.preview&&localMap(j.solo)
   &&(!j.reserves||Object.entries(j.reserves).every(([k,w])=>localMap(w)&&k===String(w.players.traveller.crew)+(w.small?'-91':'-169')))
   &&(!j.realm||localMap(j.realm))&&(s.crew==null||j.realm?.players.traveller?.crew===s.crew)
}
// Personal progress can move between devices. Only the active account supplies inventory.
export function restoreBackup<T extends Copy>(copy:T,verified:string[]):T{
 const data=publicBackup(copy)
 return {...data,save:mirrorRights(data.save,verified)}
}
export function publicBackup<T extends Copy>(j:T):T{
 if(!shapeOfBackup(j))throw Error('Corrupt journey')
 const save=mirrorRights(j.save,[])
 const copy={...j,save:{...save,settings:{...save.settings,alerts:false}}}
 Reflect.deleteProperty(copy,'lastSettlement')
 return copy
}
