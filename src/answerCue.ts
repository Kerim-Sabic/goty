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
 if(moment==='familiar')return play('good-hit',.96,.71)
 const top=moment==='exceptional',cheer=top||moment==='rare'
 // One contact, then a soft rising sound as the meter settles. Keep the
 // long audience tail behind the bell, and retire both on handover.
 const attack=cheer?play('nobody',top?1.03:1,top?.40:.26):play('score-tick',1.06,.8)
 let finish:ReturnType<Play>
 const timer=setTimeout(()=>{
   if(top||moment==='better')finish=play('level-up',top?1.1:1,top?.75:.6)
   else if(moment==='clear')finish=play('good-hit',1.08,.81)
   else finish=play('great-hit',cheer?1.12:1,cheer?.97:.8)
 },still?70:cheer?230:155)
 return ()=>{
   clearTimeout(timer)
   attack?.()
   finish?.()
 }
}
