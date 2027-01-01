import cookware from '../../content/nobody/discovery/cookware.json' with {type:'json'}
import home from '../../content/nobody/discovery/recall-home.json' with {type:'json'}
import nature from '../../content/nobody/discovery/recall-nature.json' with {type:'json'}
import places from '../../content/nobody/discovery/recall-places.json' with {type:'json'}
import specialty from '../../content/nobody/discovery/recall-specialty.json' with {type:'json'}
import type {Locale} from './common.ts'

// Within-prompt editorial order, 1 = specialist, 7 = obvious.
// A pair describes an English and a shared regional reading of this prompt.
// Scores are game points, never presented as numbers of actual respondents.
const ratings: Record<string,Record<string,number|number[]>>={
 ...home,...nature,...places,...specialty,
 kitchen:{...home.kitchen,...Object.fromEntries(cookware.map(a=>[a.qid,a.recall]))}
}
export function recallRating(id:string,qid:string,locale:Locale){
 if(!Object.hasOwn(ratings,id)||!Object.hasOwn(ratings[id],qid))return
 const a=ratings[id][qid]
 return typeof a==='number'?a:a[locale==='en'?0:1]
}
