import {points,rng,type Difficulty,type Locale,type Mode,type RoundInput,type Plugin} from './common.ts'
// Physical dimensions of the individual pieces in the studio. Animals and
// vehicles vary, so the card identifies the specimen instead of an average.
import benchmarks from '../../art/benchmarks/sizes.json' with {type:'json'}
const qids=['Q851478','Q694547','Q386215','Q5843','Q15026','Q502057','Q12793935','Q14560','Q200814','Q11442','Q1349717','Q3382191','Q245005','Q58663']
const household=benchmarks.map((b,i)=>{
 const truth=Math.round(b.meters*100)
 return {id:b.id,name:b.name,axis:b.axis,truth,unit:'cm',qid:qids[i],lo:Math.floor(truth*.47),hi:Math.ceil(truth*1.58),step:truth<15?.25:1}
})
export const chain=[
 {id:'cat',name:'Pip the cat',axis:'height',truth:30,unit:'cm',qid:'Q146',lo:14,hi:44,step:1},
 {id:'tv',name:'Television',axis:'height',truth:75,unit:'cm',qid:'Q8075',lo:32,hi:105,step:1},
 {id:'fridge',name:'Fridge',axis:'height',truth:180,unit:'cm',qid:'Q37828',lo:84,hi:265,step:1},
 {id:'car',name:'City car',axis:'length',truth:3.47,unit:'m',qid:'Q1420',lo:1.5,hi:6.5,step:.01},
 {id:'whale',name:'Blue whale',axis:'length',truth:25,unit:'m',qid:'Q42196',lo:10,hi:46,step:.1},
 {id:'tower',name:'Sky tower',axis:'height',truth:300,unit:'m',qid:'witlands-tower',lo:140,hi:540,step:5},
 {id:'moon',name:'The Moon',axis:'diameter',truth:3475,unit:'km',qid:'Q405',lo:1200,hi:5600,step:25},
 ...household,
 {id:'ball',name:'Football',axis:'diameter',truth:22,unit:'cm',qid:'Q12252328',lo:10,hi:35,step:1},
] as const
export const meters=(item:typeof chain[number])=>item.truth*(item.unit==='cm'?.01:item.unit==='m'?1:1000)
export const referenceFor=(piece:number)=>piece===0?chain.length-1:piece===chain.length-1?0:piece===7?chain.length-1:piece-1
function pairable(piece:number,reference:number){
 const item=chain[piece],ref=chain[reference]
 if(!ref||!item||piece===reference)return false
 const ratio=meters(item)/meters(ref)
 return reference===referenceFor(piece)||ratio>=.4&&ratio<=3.35
}
export type ScaleRound={piece:number,reference:number,start:number,mode:Mode}
export function nextScale(previous:ScaleRound,seed:number):ScaleRound{
 const piece=previous.piece===6?0:(previous.piece+1)%(chain.length-1)
 return newComparison(piece,seed,'medium',previous.mode)
}
export function newComparison(piece:number,seed:number,difficulty:Difficulty,mode:Mode):ScaleRound{
 const item=chain[piece]
 const random=rng(seed+372)
 const direction=random()<.57?-1:1
 const delta=({easy:.265,medium:.31,hard:.39})[difficulty]*(.8+.25*random())
 const init=Math.round(item.truth*(1+direction*delta)/item.step)*item.step
 return {piece,reference:referenceFor(piece),start:seed===0&&piece===0?22:Number(Math.min(item.hi,Math.max(item.lo,init)).toFixed(2)),mode}
}
export type ScaleInput=RoundInput<ScaleRound,{guess:number}>
export function scaleScore(guess:number,truth:number){
 if(!Number.isFinite(guess)||!Number.isFinite(truth)||Math.min(guess,truth)<=0)return 0
 return points(100-100*Math.log2(Math.max(guess/truth,truth/guess)))
}
export function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless'):ScaleRound{
 const random=rng(seed),piece=seed===0?0:Math.floor(random()*chain.length)
 const round=newComparison(piece,seed,difficulty,mode)
 const eligible=chain.map((_,id)=>id).filter(i=>pairable(piece,i))
 if(seed!==0)round.reference=eligible[Math.floor(random()*eligible.length)]
 return round
}
function validate({round,moves,elapsedMs}:ScaleInput){
 const target=chain[round?.piece],v=moves?.guess
 return !!target&&Number.isInteger(round.piece)&&Number.isInteger(round.reference)&&pairable(round.piece,round.reference)&&Number.isFinite(elapsedMs)&&elapsedMs>=0&&Number.isFinite(v)&&v>=target.lo&&v<=target.hi&&Math.abs(v/target.step-Math.round(v/target.step))<.00001
}
function score(input:ScaleInput){
 return validate(input)?scaleScore(input.moves.guess,chain[input.round.piece].truth):0
}
export const scale:Plugin<ScaleRound,{guess:number}>={generate,validate,score}
