import {seedFor,utcDate} from './common.ts'
import {instruments,type Instrument,type Trial} from './instinct.ts'

export type PracticeTry={seed:number,score:number,day?:string}
export type PracticeBook=Partial<Record<Instrument,PracticeTry[]>>
export const practiceLimit=12
export const soloSeed=(kind:Instrument,day:string)=>seedFor('instinct-solo-1',kind,day)

function field(v:unknown,key:string){
  if(!v||typeof v!=='object')return
  return Object.getOwnPropertyDescriptor(v,key)?.value
}

// Local personal comparisons only. Retain a separate first mark for each
// of the last twelve boards per skill, regardless of replay count.
export function readPracticeBook(value:unknown):PracticeBook{
 const out:PracticeBook={}
 for(const kind of instruments){
  const input=field(value,kind)
  if(!Array.isArray(input))continue
  const rows:PracticeTry[]=[]
  for(let i=0;i<Math.min(practiceLimit,input.length);i++){
   const row=field(input,String(i))
   const seed=field(row,'seed'),score=field(row,'score'),day=field(row,'day')
   if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!Number.isInteger(score)||score<0||score>100)continue
   if(day!==undefined&&(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day)||
      !Number.isFinite(Date.parse(day))||utcDate(Date.parse(day))!==day||soloSeed(kind,day)!==seed))continue
   if(!rows.some(t=>t.seed===seed))rows.push(day===undefined?{seed,score}:{seed,score,day})
  }
  if(rows.length)out[kind]=rows
 }
 return out
}
export function markPractice(book:PracticeBook|undefined,{kind,seed}:Trial,score:number,day?:string):PracticeBook{
 const out=readPracticeBook(book)
 if(!instruments.includes(kind))return out
 const rows=out[kind]??[]
 if(rows.some(r=>r.seed===seed))return out
 const item=readPracticeBook({[kind]:[{seed,score,day}]})[kind]?.[0]
 if(item)out[kind]=[item,...rows].slice(0,practiceLimit)
 return out
}
