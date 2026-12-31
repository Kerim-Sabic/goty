import {type Locale} from './common.ts'
import {isPathComplete,type LineRound} from './line.ts'
import {matchNobody,reviewedRoster} from './nobody.ts'

// Keep the exact footprint of the v1 One Line board even if generation changes.
export const canal:LineRound={
 seed:0,difficulty:'easy',mode:'endless',locale:'en',calm:true,rows:5,cols:5,
 waypoints:[10,0,13,4,18,22],walls:[[6,7],[10,15],[11,16],[12,17],[13,18]],parTimeMs:18000
}
export const validCanal=(path:unknown):path is number[]=>
 Array.isArray(path)&&path.length===25&&path.every(Number.isInteger)&&isPathComplete(canal,path)

export function channel(path:readonly number[],index:number){
 const from=path[index-1],to=path[index+1],cell=path[index]
 const heading=(adjacent:number)=>[-5,1,5,-1].indexOf(adjacent-cell)
 if(from===undefined&&to===undefined)return
 if(from===undefined||to===undefined)return {art:'head',turn:heading(from??to)}
 const a=heading(from),b=heading(to)
 if(Math.abs(a-b)===2)return {art:'run',turn:a%2}
 // The rendered elbow joins north to west.
 return {art:'bend',turn:(a+3)%4===b?a:b}
}

export const ornaments=['lotus','lantern','koi'] as const
export type Ornament=typeof ornaments[number]
const display:Record<string,Ornament>={
 Q144:'lantern',Q7559:'lantern',Q2934:'lotus',Q726:'koi',
 Q1367:'koi',Q473194:'lotus',Q787:'lotus',Q9394:'lotus',
 Q26018:'koi',Q2216236:'lantern',Q2102:'koi',Q19939:'lantern'
}
// Only the category goes in the save. An explanation may use the curated label.
export function festivalAnswer(text:string,locale:Locale){
 const id='zodiac_animals'
 const hit=matchNobody(id,text.trim(),locale,'')
 if(!hit||!display[hit.qid])return
 const member=reviewedRoster(id,locale,'').find(a=>a.qid===hit.qid)
 if(member)return {ornament:display[hit.qid],label:member[locale]}
}
