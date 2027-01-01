import {isField,isDive} from './fieldVariant.ts'
import {PREVIEW_SCALE_SCHEDULE} from './scaleRevision.ts'
import {dailySeed,utcDate,type GameId} from './common.ts'
import {editionOn,editionSchedule,knownEdition,playEdition,type PlayEdition} from './playEdition.ts'

// Keep in sync with the concrete plugins in both dispatch tables. Old links,
// receipts and Daily history without a tag still refer to the original game.
export const readyEditions:readonly PlayEdition[]=Object.freeze(['discovery-1','instinct-1','atlas-1','words-1','links-1','compare-1'] as const)
export const localScaleSchedule=PREVIEW_SCALE_SCHEDULE
export const localSchedule=editionSchedule(readyEditions.map(edition=>({edition,from:'2027-01-01',until:'2032-01-01'})))
export function freshEdition(game:GameId,day?:string){
 const tag=day?editionOn(localSchedule,game,day):playEdition(game)
 return tag&&readyEditions.includes(tag)?tag:undefined
}

type Scope={id:GameId,edition?:unknown,mode:string,day?:string|null,difficulty:string,seed:number,
 variant?:string,scaleRev?:unknown,dailyRev?:unknown}
export function playableEdition(t:Scope){
 if(t.edition===undefined)return true
 if(!knownEdition(t.id,t.edition)||!readyEditions.includes(t.edition)||t.dailyRev!==undefined||t.scaleRev!==undefined||
    !Number.isInteger(t.seed)||t.seed<0||t.seed>0xffffffff)return false
 if(t.mode==='daily'){
   if(!t.day||!/^\d{4}-\d\d-\d\d$/.test(t.day)||!Number.isFinite(Date.parse(t.day))||utcDate(Date.parse(t.day))!==t.day||
     t.seed!==dailySeed(t.id,t.day)||t.difficulty!=='medium'||t.day<'2027-01-01'||t.day>='2032-01-01')return false
 }else if(t.day!=null)return false
 if(t.id==='top'&&t.variant!=null)return false
 if(t.id==='lasso'&&t.variant!=null&&(t.mode!=='endless'||t.variant!=='calm'))return false
 if(t.id==='lockpick'&&t.variant!=null&&((t.mode!=='endless'&&t.mode!=='duel')||t.variant!=='four'))return false
 if(t.id==='touchdown'&&t.variant!=null&&((t.mode!=='endless'&&t.mode!=='duel')||!/^(africa|asia|europe|north-america|south-america|oceania)$/.test(t.variant)))return false
 if(t.id==='perfect'&&t.variant!=null){
   if(t.variant==='calm')return t.mode==='endless'||t.mode==='duel'
   return t.mode==='endless'&&/^range-[12](-calm)?$/.test(t.variant)
 }
 if(t.id==='nobody'&&(isField(t.variant)||isDive(t.variant)))return t.mode==='endless'
 if(t.variant!=null&&t.id==='nobody'&&t.variant!=='day')return false
 return true
}
