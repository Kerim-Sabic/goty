import {chain,scale,scaleScore,newComparison} from './scale.ts'
import {type Locale,seedFor,ids} from './common.ts'
import {petalLook,canEquipPetal} from './petalLooks.ts'
import {validCanal,ornaments,type Ornament} from './garden.ts'
import type {Save} from './progress.ts'
import {findOutfit,type Family,type Outfit} from './realmWardrobe.ts'
import {meridianLook} from './meridianLooks.ts'
import {cloudLook} from './cloudLooks.ts'

export type Finish='cedar'|'jade'
export type Step=0|1|2|3
export type Comparison={key:string,guess:number,adjusted:boolean}
export type CrossingRecord={seed:number,guess:number,score:number}
export type BridgeBook={
 v:1, id:'petalreach.bridge', locale:Locale, steps:Comparison[], finish:Finish,
 captured?:boolean, best?:CrossingRecord, last?:CrossingRecord,
 // Private garden decorations. Never treated as server-issued entitlements.
 water?:number[], flower?:Ornament, outfit?:string
}
export const bridgeId='petalreach.bridge'
export const newBook=(locale:Locale):BridgeBook=>({v:1,id:bridgeId,locale,steps:[],finish:'cedar'})
export const stepOf=(book?:BridgeBook):Step=>(book?.steps.length??0) as Step
// The comparison chain and the complete canal story are independent paths.
// Completing one never invents attempts, captures or XP in the other.
export const keepersEarned=(book?:BridgeBook)=>stepOf(book)===3||
 !!(book?.last&&book.flower&&ornaments.includes(book.flower)&&validCanal(book.water))
type LocalLook=Pick<Save,'role'|'skin'|'bridge'|'ridgeOutfit'|'stationOutfit'|'realmOutfit'>&Partial<Pick<Save,'stats'|'rounds'|'atlas'>>
export const ridgeProgress=(stats?:Save['stats'])=>ids.filter(game=>{
 const count=stats?.[game]?.count
 return count!==undefined&&Number.isSafeInteger(count)&&count>0
}).length
export const ridgeEarned=(stats?:Save['stats'])=>ridgeProgress(stats)>=4
// A score route and a discovery route unlock the same free set. Count distinct
// games only. A historical best is never recomputed under later rules.
export function stationProgress(stats?:Save['stats']){
 const played=ridgeProgress(stats)
 const high=ids.filter(game=>{
   const stat=stats?.[game]
   return stat&&Number.isSafeInteger(stat.count)&&stat.count>0&&Number.isSafeInteger(stat.best)&&stat.best>=70&&stat.best<=100
 }).length
 return {played,high,earned:high>=3||played===ids.length}
}
export const kilnGoal=12
export function kilnEarned(rounds=0){return Number.isSafeInteger(rounds)&&rounds>=kilnGoal}
// Different paths reward a deeper practice habit and discovering the world.
// No consecutive-day requirement. Use permanent totals instead of short history.
export const surveyGoal=3, harborGoal=24
export function surveyProgress(stats?:Save['stats']){
 return ids.filter(game=>{
   const count=stats?.[game]?.count??0
   return Number.isSafeInteger(count)&&count>=3
 }).length
}
export function harborProgress(cards?:Save['atlas']){
 if(!Array.isArray(cards))return 0
 const seen=new Set<string>()
 for(const c of cards){
   if(typeof c?.id!=='string'||!c.id.trim()||typeof c.name!=='string')continue
   const specimen=typeof c.art==='string'&&c.art.startsWith('scale/')&&!c.id.startsWith('scale:')
   seen.add(specimen?'scale:'+c.id:c.id)
   if(seen.size>=harborGoal)break
 }
 return seen.size
}
// The result belongs to one round. A snapshot of the previous milestones
// lets the results screen present every new set without another claim or write.
export function earnedCollections(save:Pick<Save,'rounds'|'stats'|'atlas'>):Family[]{
 const earned:Family[]=[]
 if(ridgeEarned(save.stats))earned.push(0)
 if(stationProgress(save.stats).earned)earned.push(2)
 if(kilnEarned(save.rounds))earned.push(3)
 if(surveyProgress(save.stats)>=surveyGoal)earned.push(4)
 if(harborProgress(save.atlas)>=harborGoal)earned.push(5)
 return earned
}
export function awardedCollections(before:readonly Family[]|undefined,save:Save):Family[]{
 return before?earnedCollections(save).filter(world=>!before.includes(world)):[]
}
function realmReward(look:Outfit,save:Pick<LocalLook,'stats'|'rounds'|'atlas'>){
 if(look.set==='kiln')return kilnEarned(save.rounds)
 if(look.set==='survey')return surveyProgress(save.stats)>=surveyGoal
 if(look.set==='harbor')return harborProgress(save.atlas)>=harborGoal
 return false
}
export function wornKeeper({role,skin,bridge,ridgeOutfit,stationOutfit,realmOutfit,stats,rounds,atlas}:LocalLook){
 if(realmOutfit!==undefined){
   if(stationOutfit!==undefined||ridgeOutfit!==undefined||bridge?.outfit||skin!==0)return
   const look=findOutfit(realmOutfit)?.look
   if(look?.role===role&&realmReward(look,{rounds,stats,atlas}))return look
   return
 }
 if(stationOutfit!==undefined){
   const station=meridianLook(stationOutfit)
   if(ridgeOutfit===undefined&&!bridge?.outfit&&skin===0&&station?.role===role&&station.set==='station'&&stationProgress(stats).earned)return station
   return
 }
 if(ridgeOutfit!==undefined){
   const ridge=cloudLook(ridgeOutfit)
   if(!bridge?.outfit&&skin===0&&ridge?.role===role&&ridge.set==='ridge'&&ridgeEarned(stats))return ridge
   return
 }
 const look=petalLook(bridge?.outfit)
 if(look&&look.role===role&&skin===0&&canEquipPetal(look.id,keepersEarned(bridge)))return look
}
// Build the patch from the current save, including its independent bridge record.
export function wearLook(save:Save,id:string):Partial<Save>|undefined{
 const look=findOutfit(id)?.look
 if(!look||wornKeeper(save)?.id===id)return
 const hero={role:look.role,skin:0,chosen:true,ridgeOutfit:undefined,stationOutfit:undefined,realmOutfit:undefined}
 const bridge=save.bridge?.outfit?{...save.bridge,outfit:undefined}:save.bridge
 if(look.set==='ridge'&&ridgeEarned(save.stats))return {...hero,ridgeOutfit:id,bridge}
 if(look.set==='station'&&stationProgress(save.stats).earned)return {...hero,stationOutfit:id,bridge}
 if(realmReward(look,save))return {...hero,realmOutfit:id,bridge}
 if(save.bridge&&canEquipPetal(look.id,keepersEarned(save.bridge)))
   return {...hero,bridge:{...save.bridge,outfit:id}}
}
export const built=(book?:BridgeBook):Step=>book?.last?3:stepOf(book)
export const routeSeed=(piece:number)=>piece===0?0:seedFor(bridgeId,'chain-v1',piece)
export const routeRound=(piece:number)=>newComparison(piece,routeSeed(piece),'easy','endless')
export const routeKey=(piece:number)=>bridgeId+'/scale/v1/content-1/'+piece+'/'+routeSeed(piece)
export function addSection(book:BridgeBook,piece:number,guess:number,adjusted:boolean,captured=false):BridgeBook{
 if(!Number.isInteger(piece)||piece<0||piece>2||piece!==book.steps.length)return book
 if(!scale.validate({round:routeRound(piece),moves:{guess},elapsedMs:1200}))return book
 const step={key:routeKey(piece),guess,adjusted}
 return {...book,steps:[...book.steps,step],captured:!!(captured||book.captured)}
}
export function sectionResult(book:BridgeBook,piece=book.steps.length-1){
 const found=book.steps[piece],object=chain[piece]
 if(!found||!object)return
 const {guess}=found
 return {piece,guess,truth:object.truth,score:scaleScore(guess,object.truth),delta:guess-object.truth}
}
export function validBook(b:BridgeBook|undefined){
 if(b===undefined)return true
 if(!b||b.id!==bridgeId||b.v!==1||!['en','bs','hr','sr'].includes(b.locale)||!['jade','cedar'].includes(b.finish))return false
 if(!Array.isArray(b.steps)||b.steps.length>3||!b.steps.every((s,i)=>s&&typeof s.adjusted==='boolean'&&s.key===routeKey(i)
  &&scale.validate({round:routeRound(i),moves:{guess:s.guess},elapsedMs:1200})))return false
 if(b.outfit!==undefined&&!canEquipPetal(b.outfit,keepersEarned(b)))return false
 if(b.flower!==undefined&&(!b.water||!ornaments.includes(b.flower)))return false
 if(b.water!==undefined&&(!b.last||!validCanal(b.water)))return false
 return [b.last,b.best].every(r=>r===undefined||!!r&&Number.isSafeInteger(r.seed)&&r.seed>=0&&Number.isInteger(r.score)&&r.score>=0&&r.score<=100&&Number.isFinite(r.guess)&&r.guess>=1&&r.guess<=8.5&&Number.isInteger(r.guess*10))
}
