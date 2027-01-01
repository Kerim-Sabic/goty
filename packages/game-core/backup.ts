import {readPracticeBook} from './practiceBook.ts'
import {validBook,wornKeeper} from './expedition.ts'
import {roles,readSettings,atlasCards,type Save} from './progress.ts'
import {ids} from './common.ts'
import {mirrorRights} from './receipts.ts'
import {readEventMemory} from './eventMemory.ts'
import type {World} from './world.ts'

export function requireAccount(reviewed:string,active?:string){
 if(!reviewed||reviewed!==active)throw Error('Account changed')
 return reviewed
}
export function savedRevision(owner:string,row:unknown){
 const value=row as {user_id?:string,revision?:unknown}|null
 requireAccount(owner,value?.user_id)
 const n=value?.revision
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<1)throw Error('Could not check the cloud save.')
 return n
}

// The player confirmed a particular device save. Nothing read after the
// asynchronous account check should silently replace that choice.
export function prepareUpload(expected:number|null,reviewed:string|null,current:string|null){
 if(!reviewed||reviewed!==current||expected!==null&&(!Number.isSafeInteger(expected)||expected<1||expected===Number.MAX_SAFE_INTEGER)){
  throw Error('Save changed. Review it again.')
 }
 let value:unknown
 try{value=JSON.parse(reviewed)}catch{}
 if(!shapeOfBackup(value))throw Error('Play a round before saving.')
 return {journey:publicBackup(value),revision:(expected??0)+1}
}
type Copy={reserves?:Record<string,World>,save:Save,solo:World,realm?:World,preview:Record<string,number>,territory:boolean}
function localMap(w:World){
 const size=w?.small?91:169
 const crew=w?.crews?.[w?.players?.traveller?.crew]
 const hex=(id:number)=>Number.isInteger(id)&&id>=0&&id<size
 return !!crew&&Array.isArray(w.crews)&&w.crews.length===(w.small?4:6)
   &&w.crews.every((c,i)=>c?.id===i&&hex(c.capital)&&Array.isArray(c.members)
     &&Array.isArray(c.buildings)&&Array.isArray(c.visible)&&c.visible.every(hex)
     &&Array.isArray(c.cleared)&&Array.isArray(c.relics))
   &&Array.isArray(w.tiles)&&w.tiles.length===size&&Array.isArray(w.adj)&&w.adj.length===size
   &&w.tiles.every((t,i)=>t?.id===i&&ids.includes(t.game)&&Array.isArray(w.adj[i])&&w.adj[i].every(hex))
   &&Array.isArray(w.hold)&&Array.isArray(w.flags)&&Array.isArray(w.chat)&&Array.isArray(w.events)
   &&Array.isArray(w.awards)&&w.awards.every(a=>Array.isArray(a?.members))
   &&Number.isSafeInteger(w.start)&&Number.isSafeInteger(w.now)&&w.start<=w.now
   &&Number.isSafeInteger(w.end)&&w.now<=w.end
   &&(w.lanterns===undefined||(w.lanterns!=null&&Number.isSafeInteger(w.lanterns.stage)
     &&w.lanterns.stage>=0&&w.lanterns.stage<=5&&w.lanterns.count===w.lanterns.stage))
   &&(w.players.traveller.litDay===undefined||Number.isSafeInteger(w.players.traveller.litDay))
}
// An opt-in personal backup can never grant a paid entitlement or settle a match.
export function shapeOfBackup(value:unknown):value is Copy{
 const j=value as Copy,s=j?.save
 return s?.version===2&&validBook(s.bridge)&&(s.ridgeOutfit===undefined||wornKeeper(s)?.id===s.ridgeOutfit)
   &&(s.stationOutfit===undefined||wornKeeper(s)?.id===s.stationOutfit)
   &&(s.realmOutfit===undefined||wornKeeper(s)?.id===s.realmOutfit)
   &&roles.includes(s.role)&&Number.isInteger(s.world)&&s.world>=0&&s.world<6
   &&['en','bs','hr','sr'].includes(s.locale)&&s.settings!=null&&s.stats!=null&&s.daily!=null
   &&Number.isSafeInteger(s.xp)&&s.xp>=0&&Number.isSafeInteger(s.rounds)&&s.rounds>=0
   &&Array.isArray(s.atlas)&&s.atlas.every(c=>typeof c?.name==='string'&&typeof c?.id==='string'
     &&(c.art==null||typeof c.art==='string')&&(c.description==null||typeof c.description==='string'))
   &&(!s.events||Array.isArray(s.events.unlocked)&&s.events.unlocked.length<=1024&&s.events.unlocked.every(k=>typeof k==='string'&&k.length<=100)
     &&(s.events.equipped===undefined||s.events.unlocked.includes(s.events.equipped)))
   &&(!s.wishlist||Array.isArray(s.wishlist)&&s.wishlist.length<=512&&s.wishlist.every(item=>typeof item==='string'&&item.length<=80))
   &&(!s.keepsakes||Array.isArray(s.keepsakes.earned)&&Array.isArray(s.keepsakes.goldDays)&&Number.isSafeInteger(s.keepsakes.xp))
   &&Array.isArray(s.history)&&s.history.every(e=>e&&ids.includes(e.game)&&Number.isFinite(e.score))
   &&Array.isArray(s.heroSkins)&&!!j.preview&&typeof j.preview==='object'&&localMap(j.solo)
   &&(!j.reserves||Object.entries(j.reserves).every(([k,w])=>localMap(w)&&k===String(w.players.traveller.crew)+(w.small?'-91':'-169')))
   &&(!j.realm||localMap(j.realm))&&(s.crew==null||j.realm?.players.traveller?.crew===s.crew)
}
// Personal progress can move between devices. Only the active account supplies inventory.
export function restoreBackup<T extends Copy>(copy:T,verified:string[]):T{
 const data=publicBackup(copy)
 return {...data,save:mirrorRights({...data.save,atlas:atlasCards(data.save.atlas)},verified)}
}
// The outfit and capital a player chose are choices, not rights. The copy keeps them, in a shape
// mirrorRights can judge, and nothing else: no inventory, and no untrusted type. Every way back into
// play is restoreBackup, which re-checks both against the verified inventory of the active account.
function chosen(s:Save):Pick<Save,'skin'|'landmark'>{
 const skin=s.skin,landmark=s.landmark
 return {skin:Number.isSafeInteger(skin)&&skin>=0&&skin<64?skin:0,
  landmark:typeof landmark==='string'&&/^[a-z][a-z0-9-]{0,31}$/.test(landmark)?landmark:undefined}
}
export function publicBackup<T extends Copy>(j:T):T{
 if(!shapeOfBackup(j))throw Error('Corrupt journey')
 // Cleaned before mirrorRights too: an object with a broken toString or valueOf would throw there.
 const choice=chosen(j.save),save={...mirrorRights({...j.save,...choice},[]),...choice}
 const copy={...j,save:{...save,settings:{...readSettings(save.settings),alerts:false}}}
 // Event memory travels with the history it completes, in the sanitized shape only.
 if(save.instinctPractice!==undefined)copy.save.instinctPractice=readPracticeBook(save.instinctPractice)
 const eventMemory=readEventMemory(save)
 if(eventMemory)copy.save.eventMemory=eventMemory
 else Reflect.deleteProperty(copy.save,'eventMemory')
 Reflect.deleteProperty(copy,'lastSettlement')
 Reflect.deleteProperty(copy,'unconfirmed')
 return copy
}
