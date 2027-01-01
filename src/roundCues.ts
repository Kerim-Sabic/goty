import {useLayoutEffect,useMemo} from 'react'
import {playEffect} from './sound'

type Verdict='good-hit'|'great-hit'|'miss'

// Keep ownership with this particular round. A fast answer replaces the
// previous one, and Back retires the verdict without touching the new page.
export function useRoundCues(){
  const cues=useMemo(()=>{
    let answer:((settled?:boolean)=>void)|undefined,mechanism:(()=>void)|undefined
    let last=-Infinity
    function clear(settled=false){
      answer?.(settled)
      mechanism?.()
      answer=mechanism=undefined
    }
    return {
      clear:()=>clear(),
      settle:()=>clear(true),
      verdict(name:Verdict,click?:number){
        const now=performance.now()
        clear()
        answer=playEffect(name,1,now-last<400?.59:.86)
        if(click)mechanism=playEffect('dial-locks',click,.45)
        last=now
      },
      next(){
        // Let the recent answer serve as the confirmation for an instant Next.
        if(performance.now()-last>360)playEffect('button',1,.68)
      },
      startWatch(){
        clear()
        mechanism=playEffect('dial-locks',1.15,.86)
      },
    }
  },[])
  useLayoutEffect(()=>cues.clear,[cues])
  return cues
}

// A series of small corrections needs less attack than a full-size button.
export function useNudge(){
  return useMemo(()=>{
    let last=-Infinity
    return ()=>{
      const now=performance.now()
      if(now-last<115)return
      playEffect('button',1.12,now-last<280?.29:.5)
      last=now
    }
  },[])
}
