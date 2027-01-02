import type {NobodyResult} from '../packages/game-core/nobody'
import {oddity} from '../packages/game-core/oddity.ts'

type Picks=Parameters<typeof oddity>[1]
export type Find='unranked'|NonNullable<ReturnType<typeof oddity>>['id']

// The reveal holds the best answer. Respond to the latest turn, so a
// weaker follow-up cannot replay the ovation for a previous discovery.
// A stop with one answer has no list of tries: it is read as a find on
// that question's own board. Three-answer rounds keep their old bands.
export function answerMoment(r:NobodyResult,banked=false,picks?:Picks){
 if(!r.pick)return 'miss'
 const last=r.tried?.at(-1)
 if(banked||last&&last.qid!==r.pick.qid)return 'kept'
 if(!r.tried)return oddity(r.score,picks)?.id??'unranked'
 if(r.score>=93)return 'exceptional'
 if(r.score>=81)return 'rare'
 if((r.tried?.length??0)>1)return 'better'
 return r.score>=70?'unusual':r.score>=58?'clear':'familiar'
}

/** Milliseconds after the reveal, bank name, playback rate, strength. */
export type Layer=readonly [at:number,name:string,rate:number,strength:number]

// Each find owns a sound no lower find has, and lasts longer than the one
// below. The wake also deepens and grows with the find.
// Common: the sub's own bubble. Uncommon: a knock with drips and a splash.
// Rare: one sonar contact. Epic: a splash, the contact, a deep bloom.
// Legendary: the deep answers a third lower, then a breath and one bell.
// The wake carries its own bubbles for about a second: the two quiet finds
// wait for them to clear. A ping is tonal and reads over the wake.
const dives:Record<Find,readonly Layer[]>={
 unranked:[[0,'dive-wake',1.16,.42]],
 common:[[0,'dive-wake',1.14,.48],[860,'water-step',1,1]],
 uncommon:[[0,'dive-wake',1.08,.58],[820,'water-gate',1,1],[1020,'water-float',1,.85]],
 rare:[[0,'dive-wake',1,.74],[620,'dive-sonar',1.04,.95]],
 epic:[[0,'dive-wake',.94,.86],[300,'water-float',1,1],[620,'dive-sonar',1,1],[1060,'great-hit',1.08,.42]],
 legendary:[[0,'dive-wake',.88,1],[280,'water-float',1,1],[600,'dive-sonar',1,1],[1040,'dive-sonar',.86,1],
   [1480,'great-hit',.9,.6],[1900,'cloud-clears',1,.55]]
}
// Calm and reduced motion: a tick replaces the moving wake, the signature
// follows at once, and the splash, breath and bell are left out.
const stills:Record<Find,readonly Layer[]>={
 unranked:[[0,'score-tick',.96,.85]],
 common:[[0,'score-tick',.96,.85],[70,'water-step',1,1]],
 uncommon:[[0,'score-tick',.96,.85],[70,'water-gate',1,1],[270,'water-float',1,.85]],
 rare:[[0,'score-tick',.96,.85],[70,'dive-sonar',1.04,.95]],
 epic:[[0,'score-tick',.96,.85],[70,'dive-sonar',1,1],[510,'great-hit',1.08,.42]],
 legendary:[[0,'score-tick',.96,.85],[70,'dive-sonar',1,1],[470,'dive-sonar',.86,1],[800,'great-hit',.9,.6]]
}
export const findCue=(find:Find,still=false)=>(still?stills:dives)[find]

type Play=(name:string,rate:number,strength:number)=>(()=>void)|void
function perform(layers:readonly Layer[],play:Play){
 const voices:ReturnType<Play>[]=[]
 const timers=layers.map(([at,name,rate,strength])=>{
   if(at)return setTimeout(()=>voices.push(play(name,rate,strength)),at)
   voices.push(play(name,rate,strength))
 })
 // Leaving cancels what has not begun and stops what is still sounding.
 return ()=>{
   for(const timer of timers)clearTimeout(timer)
   for(const stop of voices.splice(0))stop?.()
 }
}

export function playAnswer(r:NobodyResult,banked:boolean,still:boolean,play:Play,picks?:Picks){
 const moment=answerMoment(r,banked,picks)
 if(moment==='miss')return play('miss',1,1)
 if(moment==='kept')return play('score-tick',.96,.85)
 if(!r.tried)return perform(findCue(moment as Find,still),play)
 // A short burst of bubbles follows the descent. In still mode keep
 // the confirmation short, with no moving wake or long sonar tail.
 const top=moment==='exceptional',rare=top||moment==='rare'
 const attack=play(still?'score-tick':'dive-wake',rare?.95:1.08,rare?.94:.78)
 let finish:ReturnType<Play>
 const timer=setTimeout(()=>{
   if(top||moment==='better')finish=play('level-up',top?1.1:1,top?.68:.55)
   else if(rare)finish=play('dive-sonar',1.04,.92)
   else if(moment==='unusual')finish=play('great-hit',1,.68)
   else finish=play('good-hit',moment==='clear'?1.11:.96,.66)
 },still?70:rare?530:370)
 return ()=>{
   clearTimeout(timer)
   attack?.()
   finish?.()
 }
}
