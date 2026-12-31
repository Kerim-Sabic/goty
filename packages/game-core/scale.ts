import {points,rng,type Difficulty,type Locale,type Mode,type RoundInput,type Plugin} from './common.ts'
// Physical dimensions of the individual pieces in the studio. Animals and
// vehicles vary, so the card identifies the specimen instead of an average.
export const chain=[
 {id:'cat',name:'Pip the cat',axis:'height',truth:30,unit:'cm',qid:'Q146',lo:14,hi:44,step:1},
 {id:'car',name:'City car',axis:'length',truth:4,unit:'m',qid:'Q1420',lo:1.5,hi:6.5,step:.1},
 {id:'whale',name:'Blue whale',axis:'length',truth:27.1,unit:'m',qid:'Q42196',lo:10,hi:46,step:.1},
 {id:'tower',name:'Eiffel Tower',axis:'height',truth:330,unit:'m',qid:'Q243',lo:140,hi:540,step:5},
 {id:'moon',name:'The Moon',axis:'diameter',truth:3475,unit:'km',qid:'Q405',lo:1200,hi:5600,step:25},
] as const
export type ScaleRound={piece:number,start:number,mode:Mode}
export type ScaleInput=RoundInput<ScaleRound,{guess:number}>
export function scaleScore(guess:number,truth:number){
 if(!Number.isFinite(guess)||!Number.isFinite(truth)||Math.min(guess,truth)<=0)return 0
 return points(100-100*Math.log2(Math.max(guess/truth,truth/guess)))
}
export function generate(seed:number,difficulty:Difficulty,locale:Locale='en',mode:Mode='endless'):ScaleRound{
 const random=rng(seed),piece=seed===0?0:Math.floor(random()*chain.length)
 const obj=chain[piece]
 const delta=({easy:.21,medium:.31,hard:.41})[difficulty]*(random()<.5?-1:1)
 const start=seed===0?22:Math.round(obj.truth*(1+delta)/obj.step)*obj.step
 return {piece,start,mode}
}
function validate({round,moves,elapsedMs}:ScaleInput){
 const target=chain[round?.piece],v=moves?.guess
 return !!target&&Number.isFinite(elapsedMs)&&elapsedMs>=0&&Number.isFinite(v)&&v>=target.lo&&v<=target.hi&&Math.abs(v/target.step-Math.round(v/target.step))<.00001
}
function score(input:ScaleInput){
 return validate(input)?scaleScore(input.moves.guess,chain[input.round.piece].truth):0
}
export const scale:Plugin<ScaleRound,{guess:number}>={generate,validate,score}
