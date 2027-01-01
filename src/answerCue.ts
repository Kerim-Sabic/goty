import type {NobodyResult} from '../packages/game-core/nobody'

// The reveal holds the best answer. Respond to the latest turn, so a
// weaker follow-up cannot replay the ovation for a previous discovery.
export function answerMoment(r:NobodyResult,banked=false){
 if(!r.pick)return 'miss'
 const last=r.tried?.at(-1)
 if(banked||last&&last.qid!==r.pick.qid)return 'kept'
 if(r.score>=93)return 'exceptional'
 if(r.score>=81)return 'rare'
 if((r.tried?.length??0)>1)return 'better'
 return r.score>=70?'unusual':r.score>=58?'clear':'familiar'
}

type Play=(name:string,rate:number,strength:number)=>(()=>void)|void
export function playAnswer(r:NobodyResult,banked:boolean,still:boolean,play:Play){
 const moment=answerMoment(r,banked)
 if(moment==='miss')return play('miss',1,1)
 if(moment==='kept')return play('score-tick',.96,.85)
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
