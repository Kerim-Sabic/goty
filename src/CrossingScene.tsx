import React,{memo,useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {AppState,Image,View,type ImageSourcePropType} from 'react-native'
import Animated,{cancelAnimation,Easing,type SharedValue,useAnimatedReaction,useAnimatedStyle,useDerivedValue,useSharedValue,withTiming} from 'react-native-reanimated'
import {scheduleOnRN} from 'react-native-worklets'
import {useScreen} from './ui'

type Finish='cedar'|'jade'|'lantern'
type Sections=0|1|2|3
export type SightLayer=1|2|4
type Readiness=(layer:SightLayer,ok:boolean)=>void
export type CrossingSceneProps={
  width:number
  progress:Sections
  finish:Finish
  animate?:boolean
  reference?:number
  span?:number
  ghost?:number
  compact?:boolean
  giftOnRight?:boolean
  dusk?:boolean
  onSight?:Readiness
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
  koi:require('../assets/canal-life/fish.webp'),
  land:require('../assets/canal-life/land.webp'),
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
  onSight?:Readiness,layer?:SightLayer,
  id?:string,index?:number,cols?:number,rows?:number,opacity?:number
}
const Layer=memo(function Layer({source,width,x,y,w,h,id,index=0,cols=1,rows=1,opacity=1,layer,onSight}:LayerProps){
  const a=width*w,b=width*h
  return <View testID={id} style={{position:'absolute',left:x*width,top:y*width,width:a,height:b,opacity,overflow:'hidden'}}>
    <Image source={source} accessible={false} fadeDuration={0} resizeMode="stretch"
      onLoad={layer&&onSight?()=>onSight(layer,true):undefined}
      onError={layer&&onSight?()=>onSight(layer,false):undefined}
      style={{position:'absolute',left:-(index%cols)*a,top:-Math.floor(index/cols)*b,width:a*cols,height:b*rows}}/>
  </View>
})

// All moving sprites sample one UI-thread clock. React only handles lifecycle
// changes, and the cue callback crosses to JS only on discrete contacts.
const ARRIVE=WALK_START+WALK, SETTLE=800, END=ARRIVE+SETTLE
function gait(ms:number){
  'worklet'
  return Math.max(0,Math.min(120,Math.floor((ms-WALK_START)*120/WALK)))
}

type MotionProps=Omit<LayerProps,'opacity'|'index'|'rows'>&{
  cols:number,rows:number,clock:SharedValue<number>,track:'hinge'|'walk'|'land'|'water',dusk?:boolean
}
function Motion({width,source,x,y,w,h,cols,rows,id,clock,track,dusk}:MotionProps){
  const a=width*w,b=width*h
  const slot=useDerivedValue(()=>{
    const t=clock.value
    if(track==='walk')return gait(t)
    if(track==='land')return Math.max(0,Math.min(15,Math.floor((t-ARRIVE)*16/SETTLE)))
    if(track==='water')return Math.min(47,Math.floor(t*48))
    return Math.min(11,Math.floor(t*12/HINGE))
  })
  const position=useAnimatedStyle(()=>{
    const i=slot.value
    if(track==='water')return {opacity:(dusk?.68:.89)*Math.min(1,i/9,(47-i)/9)}
    if(track==='land')return {opacity:i>0&&i<15?1:0}
    if(track==='walk')return {transform:[{translateX:width*.76*i/120}]}
    return {}
  })
  const frame=useAnimatedStyle(()=>{
    const i=slot.value%(cols*rows)
    const hide=track==='walk'&&clock.value>=ARRIVE+SETTLE/16&&clock.value<END-SETTLE/16
    return {opacity:hide?0:1,transform:[{translateX:-(i%cols)*a},{translateY:-Math.floor(i/cols)*b}]}
  })
  return <Animated.View testID={id} style={[{position:'absolute',left:x*width,top:y*width,width:a,height:b,overflow:'hidden'},position]}>
    <Animated.Image accessible={false} source={source} fadeDuration={0} resizeMode="stretch"
      style={[{position:'absolute',left:0,top:0,width:a*cols,height:b*rows},frame]}/>
  </Animated.View>
}

// Keep the swim inside the free pool and above the reference rail (.448).
// The west and east gifts occupy [.254, .458] and [.542, .746] respectively.
function Koi({width,arrival,dusk,west}:{width:number,arrival:boolean,dusk:boolean,west?:boolean}){
  const swim=useSharedValue(0)
  const delay=useRef(arrival?HINGE+50:1200).current
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>
    const pass=()=>{
      swim.value=0
      swim.value=withTiming(1,{duration:2400,easing:Easing.linear})
      timer=setTimeout(pass,9800)
    }
    timer=setTimeout(pass,delay)
    return ()=>{clearTimeout(timer);cancelAnimation(swim)}
  },[swim,delay])
  return <Motion id="crossing-koi" width={width} source={art.koi} x={west?.294:.466} y={.20}
    w={.24} h={.24} cols={8} rows={6} track="water" clock={swim} dusk={dusk}/>
}

type Crossing=Pick<CrossingSceneProps,'width'|'progress'|'finish'|'animate'|'giftOnRight'>
function Build({width,progress,finish,animate,still,dusk,onSight,giftOnRight}:Crossing&{still:boolean,dusk:boolean,onSight?:Readiness}){
  const {tap}=useScreen()
  const [active,setActive]=useState(()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive')
  useEffect(()=>{
    const listener=AppState.addEventListener('change',state=>setActive(state==='active'))
    return ()=>listener?.remove()
  },[])
  const quiet=still||!active
  const request=animate?progress:0
  const completed=useRef(0)
  const clock=useSharedValue(request&&!quiet?0:END)
  const seated=useSharedValue(HINGE)
  const idle=useSharedValue(0)
  const armed=useSharedValue(false)
  const full=progress===3
  const sound=useRef(tap)
  sound.current=tap
  const live=useRef(false)
  const cue=useCallback((key:string,step?:number)=>{
    if(live.current&&AppState.currentState==='active')sound.current(key,1,step)
  },[])
  useLayoutEffect(()=>{
    live.current=false
    armed.value=false
    if(quiet){
      completed.current=request
      clock.value=END
    }else if(!request){
      completed.current=0
      // The hosts release animate at 3190/3280 ms. The planted look may
      // finish after that flag drops. An earlier skip always seats at once.
      if(!full||clock.value<ARRIVE)clock.value=END
    }else if(completed.current!==request){
      completed.current=0
      clock.value=0
      live.current=true
      armed.value=true
      const duration=full?END:HINGE
      clock.value=withTiming(duration,{duration,easing:Easing.linear})
    }
    return ()=>{live.current=false}
  },[request,full,quiet,clock,armed])
  useEffect(()=>()=>{cancelAnimation(clock)},[clock])

  useAnimatedReaction(()=>{
    if(!armed.value)return -2
    const ms=clock.value
    if(ms<HINGE*11/12)return -1
    if(!full||ms<WALK_START)return 0
    const step=gait(ms)
    return step===120?21:1+Math.floor((step-4)/6)
  },(event,last)=>{
    if(event<0||event===last)return
    if(event===0){
      if(clock.value<HINGE+120)scheduleOnRN(cue,'bridge-seat')
    }else if(event===21){
      if(last!=null&&last>0)scheduleOnRN(cue,'pip-curious')
    }else if((gait(clock.value)-4)%6<=2)scheduleOnRN(cue,'pip-paw',event)
  })
  const wash=useAnimatedStyle(()=>({opacity:Math.min(1,clock.value/HINGE)}))
  const oldWash=useAnimatedStyle(()=>({opacity:clock.value<HINGE?1:0}))
  const shade=dusk?art.duskShade:art.dayShade
  return <>
    {request>1&&!quiet&&<Animated.View style={[{position:'absolute',left:0,top:0,width,height:width*.68},oldWash]}>
      <Layer width={width} source={shade} rows={3} index={progress-2}
        x={.15} y={.218} w={.7} h={.28}/>
    </Animated.View>}
    {progress>0&&<Animated.View style={[{position:'absolute',left:0,top:0,width,height:width*.68},wash]}>
      <Layer width={width} source={shade} rows={3} index={progress-1}
        x={.15} y={.218} w={.7} h={.28}/>
    </Animated.View>}
    {full&&!quiet&&<Koi west={giftOnRight} width={width} arrival={!!animate} dusk={dusk}/>}
    {[0,1,2].map(i=>i<progress&&<Motion key={i} id={'crossing-section-'+(i+1)} width={width}
      source={art[finish]} track="hinge" clock={i===progress-1?clock:seated}
      cols={4} rows={3} x={.13+i*.2} y={.045} w={.3} h={.35}/>)}
    <Motion id="crossing-pip" width={width} source={art.pip} track="walk" clock={full?clock:idle}
      cols={4} rows={3} x={.005} y={.159} w={.23} h={.19}/>
    {full&&!quiet&&<Motion id="crossing-landing" width={width} source={art.land} track="land" clock={clock}
      cols={4} rows={4} x={.765} y={.159} w={.23} h={.19}/>}
    <Layer layer={2} onSight={onSight} id="crossing-posts" width={width} source={art.posts} x={.17} y={.2304} w={.66} h={.14}/>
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
export function CrossingScene({width,progress,finish,animate=false,reference,span,ghost,compact=false,giftOnRight,onSight,dusk=finish==='lantern'}:CrossingSceneProps){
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
      <Layer layer={1} onSight={onSight} width={width} id="crossing-canal" source={dusk?art.dusk:art.day} x={0} y={0} w={1} h={.68}/>
      <Build giftOnRight={giftOnRight} dusk={dusk} onSight={onSight} animate={animate} width={width} progress={progress} finish={finish}
        still={calm||reduced}/>
    </>}
    {rail>0&&<Layer layer={4} onSight={onSight} id="crossing-reference" width={width} source={art.rail} x={LEFT} y={.448+rise} w={rail} h={.056}/>}
    {attempt!==undefined&&<Attempt width={width} length={attempt} sight={SIGHT+rise}/>}
  </View>
}
