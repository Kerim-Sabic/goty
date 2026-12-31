import React,{memo,useEffect,useRef,useState} from 'react'
import {Image,View,type ImageSourcePropType} from 'react-native'
import {useScreen} from './ui'

type Finish='cedar'|'jade'|'lantern'
type Sections=0|1|2|3
export type CrossingSceneProps={
  width:number
  progress:Sections
  finish:Finish
  animate?:boolean
  reference?:number
  span?:number
  ghost?:number
  compact?:boolean
}

const art={
  day:require('../assets/crossing/canal.webp'),
  dusk:require('../assets/crossing/dusk.webp'),
  dayShade:require('../assets/crossing/canal-water.webp'),
  duskShade:require('../assets/crossing/dusk-water.webp'),
  cedar:require('../assets/crossing/cedar.webp'),
  jade:require('../assets/crossing/jade.webp'),
  lantern:require('../assets/crossing/lantern.webp'),
  posts:require('../assets/crossing/posts.webp'),
  pip:require('../assets/crossing/pip.webp'),
  rail:require('../assets/crossing/rail.webp'),
  dash:require('../assets/crossing/dash.webp'),
  tip:require('../assets/crossing/tip.webp'),
  more:require('../assets/crossing/more.webp'),
  mini:require('../assets/crossing/mini.webp'),
}

// Every coordinate is a fraction of the same orthographic image WIDTH.
// Pivots are at x=.20/.40/.60. The deck at y=.305 runs behind the sight faces.
const LEFT=.2,GAP=.6,SIGHT=.28
const HINGE=500,WALK_START=600,WALK=2500
type LayerProps={
  width:number,source:ImageSourcePropType,x:number,y:number,w:number,h:number,
  id?:string,index?:number,cols?:number,rows?:number,opacity?:number
}
const Layer=memo(function Layer({source,width,x,y,w,h,id,index=0,cols=1,rows=1,opacity=1}:LayerProps){
  const a=width*w,b=width*h
  return <View testID={id} style={{position:'absolute',left:x*width,top:y*width,width:a,height:b,opacity,overflow:'hidden'}}>
    <Image source={source} accessible={false} fadeDuration={0} resizeMode="stretch"
      style={{position:'absolute',left:-(index%cols)*a,top:-Math.floor(index/cols)*b,width:a*cols,height:b*rows}}/>
  </View>
})

// Keep the actual images mounted between successive builds. Re-keying the
// whole bridge causes WebKit to flash an empty canal while it decodes the art.
function useBuildClock(request:number,duration:number,still:boolean){
  const [clock,tick]=useState({request,ms:0})
  const settled=useRef(0)
  useEffect(()=>{
    if(!request||still){
      settled.current=request
      tick({request,ms:duration})
      return
    }
    // If the user settled this animation, only a new request can replay it.
    if(settled.current===request)return
    settled.current=0
    let id=0,previous=-1
    const start=performance.now()
    function frame(now:number){
      const ms=Math.max(0,now-start)
      if(ms>=duration){
        settled.current=request
        tick({request,ms:duration})
        return
      }
      const slot=ms<HINGE?Math.floor(ms*12/HINGE):12+Math.floor(Math.max(0,ms-WALK_START)*120/WALK)
      if(slot!==previous){tick({request,ms});previous=slot}
      id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(id)
  },[request,duration,still])
  return !request||still?duration:clock.request===request?clock.ms:0
}

type Crossing=Pick<CrossingSceneProps,'width'|'progress'|'finish'|'animate'>
function Build({width,progress,finish,animate,still}:Crossing&{still:boolean}){
  const duration=progress===3?WALK_START+WALK:HINGE
  const elapsed=useBuildClock(animate?progress:0,duration,still)
  const panel=Math.min(11,Math.floor(elapsed*12/HINGE))
  // One whole gait cycle advances .076w. Quantise position *with* the
  // planted pose so an interrupted animation cannot slide a foot on the deck.
  const step=progress===3?Math.max(0,Math.min(120,Math.floor((elapsed-WALK_START)*120/WALK))):0
  // Front paws take weight on poses 4 and 10. A delayed frame must not
  // play a burst of missed contacts, or chirp when the player skips.
  const {tap}=useScreen()
  const seated=useRef(0)
  useEffect(()=>{
    if(!animate||still){seated.current=0;return}
    if(panel===11&&seated.current!==progress&&elapsed<HINGE+120){
      seated.current=progress
      tap('bridge-seat')
    }
  },[animate,still,progress,panel,elapsed,tap])
  const contact=Math.floor((step-4)/6)
  const previous=useRef(-1)
  const walking=animate&&!still&&progress===3
  useEffect(()=>{
    if(!walking){previous.current=-1;return}
    if(step===120){
      if(previous.current>=0&&previous.current<20)tap('pip-curious')
      previous.current=20
    }else if(contact>previous.current){
      previous.current=contact
      if((step-4)%6<=2)tap('pip-paw')
    }
  },[walking,step,contact,tap])
  const shade=finish==='lantern'?art.duskShade:art.dayShade
  const wash=Math.min(1,elapsed/HINGE)
  return <>
    {[1,2,3].map(n=>(n===progress||n===progress-1&&wash<1)&&
      <Layer key={n} width={width} source={shade} rows={3} index={n-1}
        x={.15} y={.218} w={.7} h={.28} opacity={n===progress?wash:1}/>)}
    {[0,1,2].map(i=>i<progress&&<Layer key={i} id={'crossing-section-'+(i+1)} width={width}
      source={art[finish]} index={i===progress-1?panel:11} cols={4} rows={3} x={.13+i*.2} y={.045} w={.3} h={.35}/>)}
    <Layer id="crossing-pip" width={width} source={art.pip} index={step%12}
      cols={4} rows={3} x={.005+.76*step/120} y={.159} w={.23} h={.19}/>
    <Layer id="crossing-posts" width={width} source={art.posts} x={.17} y={.2304} w={.66} h={.14}/>
  </>
}

function Attempt({width,length,sight}:{width:number,length:number,sight:number}){
  const clipped=LEFT+length>.976
  const run=Math.min(1-LEFT,length)
  const n=Math.ceil(run/.04)
  return <View testID="crossing-ghost" style={{position:'absolute',left:LEFT*width,top:(sight-.024)*width,width:run*width,height:.048*width}}>
    {Array.from({length:n},(_,i)=><Layer key={i} width={width} source={art.dash} opacity={.8}
      x={run*i/n} y={.016} w={run*.68/n} h={.016}/>)}
    <Layer id={clipped?'crossing-overflow':'crossing-end'} width={width} source={clipped?art.more:art.tip}
      x={clipped?.746:run-.020} y={clipped?0:.004} w={clipped?.048:.04} h={clipped?.048:.04}/>
  </View>
}

// No input, displayed answers, score computation, rewards or persistence here.
// The host supplies ghost only after locking. Extents are never rounded in metres.
export function CrossingScene({width,progress,finish,animate=false,reference,span,ghost,compact=false}:CrossingSceneProps){
  const {reduced,calm}=useScreen()
  const valid=span!==undefined&&Number.isFinite(span)&&span>0
  const rail=valid&&reference!==undefined&&Number.isFinite(reference)&&reference>0?GAP*reference/span:0
  const attempt=valid&&ghost!==undefined&&Number.isFinite(ghost)&&ghost>=0?GAP*ghost/span:undefined
  const rise=compact?.008:0
  const miniRow=finish==='lantern'?2:finish==='jade'?1:0
  return <View testID="crossing-scene" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{width,height:width*.68,overflow:'hidden'}}>
    {compact?<Layer id="crossing-mini" source={art.mini} index={miniRow*4+progress}
      width={width} x={0} y={0} w={1} h={.68} cols={4} rows={3}/>:<>
      <Layer width={width} id="crossing-canal" source={finish==='lantern'?art.dusk:art.day} x={0} y={0} w={1} h={.68}/>
      <Build animate={animate} width={width} progress={progress} finish={finish}
        still={calm||reduced}/>
    </>}
    {rail>0&&<Layer id="crossing-reference" width={width} source={art.rail} x={LEFT} y={.448+rise} w={rail} h={.056}/>}
    {attempt!==undefined&&<Attempt width={width} length={attempt} sight={SIGHT+rise}/>}
  </View>
}
