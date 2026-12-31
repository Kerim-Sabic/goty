import {points,rng,type Difficulty,type Locale,type Mode,type RoundInput,type Plugin} from './common.ts'
// Physical dimensions of the individual pieces in the studio. Animals and
// vehicles vary, so the card identifies the specimen instead of an average.
export const chain=[
 {id:'cat',name:'Pip the cat',axis:'height',truth:30,unit:'cm',qid:'Q146',lo:14,hi:44,step:1},
 {id:'tv',name:'Television',axis:'height',truth:75,unit:'cm',qid:'Q8075',lo:32,hi:105,step:1},
 {id:'fridge',name:'Fridge',axis:'height',truth:180,unit:'cm',qid:'Q37828',lo:84,hi:265,step:1},
 {id:'car',name:'City car',axis:'length',truth:4,unit:'m',qid:'Q1420',lo:1.5,hi:6.5,step:.05},
 {id:'whale',name:'Blue whale',axis:'length',truth:27.1,unit:'m',qid:'Q42196',lo:10,hi:46,step:.1},
 {id:'tower',name:'Eiffel Tower',axis:'height',truth:330,unit:'m',qid:'Q243',lo:140,hi:540,step:5},
 {id:'moon',name:'The Moon',axis:'diameter',truth:3475,unit:'km',qid:'Q405',lo:1200,hi:5600,step:25},
 {id:'ball',name:'Football',axis:'diameter',truth:22,unit:'cm',qid:'Q12252328',lo:10,hi:35,step:1},
] as const
export const meters=(item:typeof chain[number])=>item.truth*(item.unit==='cm'?.01:item.unit==='m'?1:1000)
export const referenceFor=(piece:number)=>piece===0?chain.length-1:piece===chain.length-1?0:piece-1
export type ScaleRound={piece:number,reference:number,start:number,mode:Mode}
export function nextScale(previous:ScaleRound,seed:number):ScaleRound{
 const piece=(previous.piece+1)%(chain.length-1)
 return {...newComparison(piece,seed,'medium',previous.mode),reference:piece===0?referenceFor(0):previous.piece}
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
 return newComparison(piece,seed,difficulty,mode)
}
function validate({round,moves,elapsedMs}:ScaleInput){
 const target=chain[round?.piece],v=moves?.guess
 return !!target&&Number.isInteger(round.piece)&&round.reference===referenceFor(round.piece)&&Number.isFinite(elapsedMs)&&elapsedMs>=0&&Number.isFinite(v)&&v>=target.lo&&v<=target.hi&&Math.abs(v/target.step-Math.round(v/target.step))<.00001
}
function score(input:ScaleInput){
 return validate(input)?scaleScore(input.moves.guess,chain[input.round.piece].truth):0
}
export const scale:Plugin<ScaleRound,{guess:number}>={generate,validate,score}
