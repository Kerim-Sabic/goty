export const ids=['nobody','lockpick','scale','touchdown','lasso','line','perfect','top'] as const
export type GameId=typeof ids[number]
export type Locale='en'|'bs'|'hr'|'sr'
export type Mode='daily'|'endless'|'duel'|'war'
export type Difficulty='easy'|'medium'|'hard'
export type RoundInput<R,M>={round:R,moves:M,elapsedMs:number}
export interface Plugin<R,M>{
 generate(seed:number,difficulty:Difficulty,locale?:Locale,mode?:Mode):R
 validate(input:RoundInput<R,M>):boolean
 score(input:RoundInput<R,M>):number
}
export const clamp=(x:number,min=0,max=100)=>Math.min(max,Math.max(min,x))
export const points=(x:number)=>Number.isFinite(x)?Math.round(clamp(x)):0
export function seedFor(...parts:(string|number)[]){
 let n=2166136261
 for(const s of parts.join('|')) n=Math.imul(n^s.charCodeAt(0),16777619)
 return n>>>0
}
export function rng(seed:number){
 let n=seed>>>0
 return ()=>{
   n=(n+0x6D2B79F5)|0
   let v=Math.imul(n^(n>>>15),1|n)
   v^=v+Math.imul(v^(v>>>7),61|v)
   return ((v^(v>>>14))>>>0)/4294967296
 }
}
export function shuffle<T>(items:readonly T[],seed:number){
 const r=rng(seed),result=[...items]
 for(let i=result.length-1;i>0;i--){
  const j=Math.floor(r()*(i+1))
  ;[result[i],result[j]]=[result[j],result[i]]
 }
 return result
}
export function utcDate(ms=Date.now()){return new Date(ms).toISOString().slice(0,10)}
export const dailySeed=(game:GameId,day=utcDate())=>seedFor('v1',game,day)

