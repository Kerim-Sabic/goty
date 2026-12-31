import {chain,scale,scaleScore,newComparison} from './scale.ts'
import {type Locale,seedFor} from './common.ts'
import {petalLook,canEquipPetal} from './petalLooks.ts'
import {validCanal,ornaments,type Ornament} from './garden.ts'
import type {Save} from './progress.ts'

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
export function wornKeeper({role,skin,bridge}:Pick<Save,'role'|'skin'|'bridge'>){
 const look=petalLook(bridge?.outfit)
 if(look&&look.role===role&&skin===0&&canEquipPetal(look.id,keepersEarned(bridge)))return look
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
