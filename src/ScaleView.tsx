import React,{useLayoutEffect,useEffect,useRef,useState} from 'react'
import {Platform,View,type PointerEvent} from 'react-native'
import Animated,{type SharedValue,useAnimatedReaction,useDerivedValue,useSharedValue,useAnimatedStyle,withTiming,withDelay,withSequence,withSpring,Easing} from 'react-native-reanimated'
import {scheduleOnRN} from 'react-native-worklets'
import {GestureDetector,usePanGesture,usePinchGesture,useSimultaneousGestures,useTapGesture,useExclusiveGestures} from 'react-native-gesture-handler'
import {MeasureGrip} from './MeasureGrip'
import {LinearGradient} from 'expo-linear-gradient'
import {translate} from './words'
import {chain,scaleScore,type ScaleRound} from '../packages/game-core/scale'
import {band,fraction,shiftSize,tick,exactSize} from '../packages/game-core/scalePresentation'
import {scaleStage,projectPair,magnify,type Projection} from '../packages/game-core/scaleCamera'
import {Pic,T,CTA,Tap,IconFace,useScreen,white,center,spread,row,fill,gold} from './ui'
import {Back,navy} from './Chrome'
import {SkyWorld} from './Realms'
import {art} from './art'
import {fx} from './sound'
import {wordsFor,difference,decimal} from './bridgeCopy'
import {useScaleArt,MissingScaleArt,ScaleImage} from './ScaleArt'
import {Tally} from './Motion'

const ivory='#FFF9EB',slate='#BDD1E9',aqua='#66E4CE',panel='#101E39'
const skyText={textShadowColor:'#08132AC9',textShadowRadius:4,textShadowOffset:{width:0,height:1}}

const web=Platform.OS==='web'
const InputArea=web?({children}:{gesture:unknown,children:React.ReactElement})=>children:GestureDetector
const dragStyle=web?{touchAction:'none',userSelect:'none',cursor:'pointer'} as const:{}
const dragHint={en:'Drag up',bs:'Povuci gore',hr:'Povuci gore',sr:'Повуци'}
const trueSize={en:'True size',bs:'Prava mjera',hr:'Prava mjera',sr:'Права мера'}
type Point={clientX:number,clientY:number}
type Drag={start:Point,before:number,span:number,base:number,wasAdjusted:boolean,points:Map<number,Point>,rail?:DOMRect}
const span=(a:Point,b:Point)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)

type Info={pxWidth:number,pxHeight:number,real:{pxPerMeter:number}}
const benchmarks: {id:string,width:number,height:number,pxPerMeter:number}[]=require('../art/benchmarks/sizes.json')
const measurements:Record<string,Info>={
 ...Object.fromEntries(benchmarks.map(p=>[p.id,{pxWidth:p.width,pxHeight:p.height,real:p}])),
 ...require('../art/scale/anchors.json'),
 fridge:{pxWidth:338,pxHeight:687,real:{pxPerMeter:357.358}},
}
function dimensions(id:string){
 const obj=measurements[id]
 if(!obj)throw Error('Missing calibrated scale art for '+id)
 const px=obj.real.pxPerMeter
 return {width:obj.pxWidth/px,height:obj.pxHeight/px,size:768/px}
}
// Animate the scenery on the UI thread. Only the number needs a React update
// when the ruler crosses a measurement that can be submitted.
function Measurement({value,step,committed,unit,short,truth,small}:{small?:boolean,value:SharedValue<number>,step:number,committed:number,unit:string,short:boolean,truth?:number}){
 const [reading,setReading]=useState(committed)
 // A quick web tap can finish before the animated reaction's next frame.
 // Commit the label with the accessible ruler and the saved guess.
 useLayoutEffect(()=>{if(web)setReading(committed)},[committed])
 useAnimatedReaction(
  ()=>Math.round(Math.round(value.value/step)*step*100)/100,
  (n,last)=>{
    if(last===n||truth!==undefined)return
    if(web)setReading(n)
    else scheduleOnRN(setReading,n)
  },
  [step,truth,value]
 )
 return <T title color={aqua} size={small?17:short?22:26} style={small?{lineHeight:24}:undefined} testID="guess">{truth??reading} {unit}</T>
}
function Detail({view,initial,reference,target,pad}:{initial:Projection,view:{readonly value:Projection},reference:string,target:string,pad:number}){
 const [factor,setFactor]=useState(()=>magnify(initial))
 useAnimatedReaction(()=>magnify(view.value),(n,prev)=>{
  if(n!==prev)scheduleOnRN(setFactor,n)
 },[view])
 const image=useAnimatedStyle(()=>{
  const small=Math.min(view.value.ref,view.value.obj)
  const zoom=Math.abs(magnify(view.value))
  return {transform:[{scale:zoom?small*zoom/68:1}]}
 },[view])
 if(!factor)return null
 return <View testID="scale-magnifier" pointerEvents="none" style={{position:'absolute',top:9,
   ...(factor<0?{left:pad}:{right:pad}),...center,width:76,backgroundColor:navy,gap:2,
   borderColor:'#BDD1E942',borderWidth:1,borderRadius:16,paddingBottom:6}}>
   <LinearGradient colors={['#FFF1CB','#FFC976']} style={{marginTop:3,borderRadius:12}}>
    <Animated.View style={image}><ScaleImage key={factor<0?reference:target} name={'scale/'+(factor<0?reference:target)} size={68}/></Animated.View>
   </LinearGradient>
   <T title verbatim size={14} color={aqua}>×{Math.abs(factor)}</T>
 </View>
}
function LandingDust({burst,side,size}:{burst:SharedValue<number>,side:number,size:number}){
 const style=useAnimatedStyle(()=>{
   const u=burst.value
   return {opacity:Math.sin(Math.PI*u)*.55,transform:[
     {translateX:side*size*(.3+u*.8)},{translateY:-size*.52*u},{scale:.4+u*.92}
   ]}
 })
 return <Animated.View style={[{position:'absolute',left:-size*.5,bottom:-size*.18},style]}>
   <Pic name={side>0?'icons/cloud1':'icons/cloud0'} size={size} style={{height:size*.6}}/>
 </Animated.View>
}
type Props={practice?:boolean,round:ScaleRound,expedition?:boolean,relative?:boolean,landmark?:React.ReactNode,onAdjust?:()=>void,onLock?:(guess:number)=>void,intro?:boolean,exit:()=>void,finish:(guess:number)=>void,target?:number,step?:number,world?:number}
export function ScaleView({round,practice=false,intro=false,exit,finish,target,step=0,world=1,expedition=false,relative=false,landmark,onAdjust,onLock}:Props){
 const {w,h,reduced,large,locale}=useScreen()
 const lang=locale??'en',t=wordsFor(lang)
 const [hesitated,cueAfter]=useState(!expedition)
 const intentional=useRef(false),finished=useRef(false)
 function leave(guess:number){
   if(finished.current)return
   finished.current=true
   clearTimeout(timer.current)
   settleRef.current(guess)
 }
 const left=chain[round.reference],item=chain[round.piece]
 const images=useScaleArt()
 const [settling,settle]=useState(false)
 const [guess,remember]=useState(round.start)
 const busy=useRef(false)
 const {truth}=item
 const {lo,hi,step:delta}=practice?band(item.unit):item
 const [fine,setFine]=useState(false)
 const slow=useSharedValue(false)
 const fineText={en:'Fine',bs:'Precizno',hr:'Precizno',sr:'Прецизно'}[lang]
 const dragText={en:'Drag to resize',bs:'Povuci za veličinu',hr:'Povuci za veličinu',sr:'Повуци за величину'}[lang]
 function toggleFine(){
   if(busy.current||drag.current)return
   slow.value=!slow.value
   setFine(slow.value)
 }
 const a=dimensions(left.id),b=dimensions(item.id)
 const short=h<744,compact=h<660||short&&large
 const side=web&&w>=550&&h<530
 const dock=side?Math.max(284,Math.min(390,Math.round(w*.51))):0
 const tight=side&&h<300
 const sceneW=w-dock
 // Preserve the reference's scale and ground line through the reveal,
 // even when the translated prompt or gesture hint occupied multiple lines.
 const layout=useRef({header:0,footer:0})
 const [available,setAvailable]=useState(side?h-48:practice&&compact?Math.max(140,h-392):Math.max(200,h-335))
 // On web the first onLayout may arrive after the board has painted.
 // Use the real rectangle before presenting the reference to the player.
 const scene=useRef<React.ComponentRef<typeof View>>(null)
 const railNode=useRef<React.ComponentRef<typeof View>>(null)
 useLayoutEffect(()=>{
   if(!web)return
   const height=(scene.current as unknown as HTMLElement|null)?.getBoundingClientRect().height
   if(height)setAvailable(height)
 },[w,h,images.phase])
 const camera=scaleStage(sceneW,available,compact)
 const {size,floor,stageW,stageH,pad,margin,gap}=camera
 // Reserve the largest allowed guess up front. Tuning the fridge never
 // moves the TV, changes the scale of the ruler or slides the feet sideways.
 const largest=hi/truth
 const total=a.width+b.width*largest
 const fit=Math.min(size*.863/total,size*.60/Math.max(a.height,b.height*largest))
 // Reserve space for the magnifier before offsetting the target. Otherwise
 // the whale's snout is cropped at maximum length on narrow screens.
 const inset=fit*a.size<30
 const unit=inset?Math.min(fit,size*.70/total):fit
 const aw=unit*a.width,bw=unit*b.width*largest,refSize=unit*a.size,mySize=unit*b.size
 const first=(size-bw-gap)*.5,second=(size+aw+gap)*.5+(inset?size*.083:0)
 const zoom=Math.max(1,Math.round(Math.min(75,size*.18)/refSize))
 const value=useSharedValue(round.start)
 const locked=useSharedValue(false),drop=useSharedValue(0),display=useSharedValue(reduced?1:0)
 const burst=useSharedValue(0),adjusted=useSharedValue(false)
 const lastMark=useSharedValue(-1),lastAudio=useRef(0)
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const settleRef=useRef(finish);settleRef.current=finish
 const trackWidth=side?dock-116:w-128
 const deltaScale=(hi-lo)
 function rememberFinal(n:number){
   if(!busy.current){
     if(!intentional.current&&n!==round.start){intentional.current=true;onAdjust?.()}
     remember(n)
   }
 }
 function detent(v:number){
   const ms=performance.now()
   if(ms-lastAudio.current>164){lastAudio.current=ms;fx('stretching',.8+.32*v)}
 }
 function position(n:number){
   'worklet'
   return practice?fraction(n,lo,hi):(n-lo)/deltaScale
 }
 function move(next:number){
   'worklet'
   if(locked.value)return
   const clamped=Math.max(lo,Math.min(hi,next))
   if(clamped===value.value)return
   value.value=clamped
   adjusted.value=true
   const ratio=position(value.value)
   const mark=Math.floor(ratio*7)
   if(lastMark.value!==mark){lastMark.value=mark;scheduleOnRN(detent,ratio)}
 }

 function snap(n:number){
   'worklet'
   return tick(n,lo,hi,delta)
 }
 function release(){
   'worklet'
   if(!locked.value){
     const num=snap(value.value)
     value.value=num
     scheduleOnRN(rememberFinal,num)
   }
 }
 function nudge(by:number){
   if(locked.value||drag.current)return
   const next=snap(value.value+by*delta)
   if(value.value===next)return
   adjusted.value=true
   value.value=next
   rememberFinal(next)
 }
 function dragSize(start:number,x:number,y:number){
   'worklet'
   if(practice)return move(shiftSize(start,(x-y)/size,slow.value,lo,hi))
   move(start+deltaScale*(x*.68-y)/(size*.72))
 }
 function slide(x:number,from:number,dx:number){
   'worklet'
   if(practice)return move(shiftSize(from,dx/(trackWidth-28),slow.value,lo,hi))
   move(lo+deltaScale*(x-14)/(trackWidth-28))
 }
 // One pointer stream owns the whole web gesture. Use the down position so
 // even a fast swipe with just one move gets its full travel. Finish a pinch
 // when either finger lifts, ignoring the trailing finger until a new press.
 const drag=useRef<Drag|null>(null)
 useLayoutEffect(()=>{
   if(!web)return
   // Consume the drag on its own surface. Otherwise Chromium can suppress
   // the next button click as if it were part of a scroll.
   const nodes=[scene.current,railNode.current] as unknown as (HTMLElement|null)[]
   const hold=(e:TouchEvent)=>{if(drag.current&&e.cancelable)e.preventDefault()}
   for(const node of nodes)node?.addEventListener('touchmove',hold,{passive:false})
   return ()=>{for(const node of nodes)node?.removeEventListener('touchmove',hold)}
 },[images.phase,relative])
 function cancelDrag(){
   const d=drag.current
   drag.current=null
   if(d&&!busy.current){value.value=d.before;adjusted.value=d.wasAdjusted}
 }
 // A drag is expressed in the original stage's units. End it at its last
 // reading before rotation replaces the stage or the rail under the finger.
 useLayoutEffect(()=>{
   if(web&&drag.current){
     drag.current=null
     release()
   }
 },[w,h])
 function pointerMove({nativeEvent:e}:PointerEvent){
   const d=drag.current
   if(!d?.points.has(e.pointerId))return
   d.points.set(e.pointerId,e)
   if(d.rail){
     const dx=e.clientX-d.start.clientX
     if(!practice||Math.abs(dx)>=3||value.value!==d.before)
       slide((e.clientX-d.rail.left)*trackWidth/d.rail.width,d.before,dx*trackWidth/d.rail.width)
   }else if(d.points.size===2){
     const [a,b]=d.points.values()
     if(d.span>0)move(d.base*span(a,b)/d.span)
   }else if(span(d.start,e)>=4||value.value!==d.before){
     dragSize(d.before,e.clientX-d.start.clientX,e.clientY-d.start.clientY)
   }
 }
 function pointers(rail:boolean){
   if(!web)return {}
   return {
     onPointerDown:(event:PointerEvent)=>{
       const e=event.nativeEvent,el=event.currentTarget as unknown as HTMLElement
       if(e.button!==0||busy.current)return
       if(!drag.current){
         const before=value.value
         drag.current={start:e,before,base:before,span:0,wasAdjusted:adjusted.value,
           points:new Map([[e.pointerId,e]]),rail:rail?el.getBoundingClientRect():undefined}
         if(rail&&!practice)pointerMove(event)
       }else{
         const d=drag.current
         if(rail||d.rail||d.points.size!==1)return
         d.base=value.value;d.span=span(d.points.values().next().value!,e)
         d.points.set(e.pointerId,e)
       }
       el.setPointerCapture(e.pointerId)
     },
     onPointerMove:pointerMove,
     onPointerUp:(event:PointerEvent)=>{
       if(!drag.current?.points.has(event.nativeEvent.pointerId))return
       pointerMove(event)
       drag.current=null
       release()
     },
     onPointerCancel:(event:PointerEvent)=>{if(drag.current?.points.has(event.nativeEvent.pointerId))cancelDrag()},
     onLostPointerCapture:(event:PointerEvent)=>{if(drag.current?.points.has(event.nativeEvent.pointerId))cancelDrag()}
   }
 }
 // Native recognizers may reset translation on activation. Measure from
 // first contact so the initial movement also counts on a short swipe.
 const start=useSharedValue({x:0,y:0,before:round.start,wasAdjusted:false})
 const pinching=useSharedValue(false),pinchBase=useSharedValue(round.start)
 function begin(x:number,y:number){
   'worklet'
   start.value={x,y,before:value.value,wasAdjusted:adjusted.value}
 }
 function end(canceled:boolean){
   'worklet'
   if(locked.value)return
   if(canceled){value.value=start.value.before;adjusted.value=start.value.wasAdjusted}
   else release()
 }
 function resize(e:{absoluteX:number,absoluteY:number,numberOfPointers:number}){
   'worklet'
   if(pinching.value||e.numberOfPointers!==1)return
   const {x,y,before}=start.value
   dragSize(before,e.absoluteX-x,e.absoluteY-y)
 }
 const pan=usePanGesture({
   minDistance:4,
   onBegin:e=>{begin(e.absoluteX,e.absoluteY);pinching.value=false},
   onActivate:resize,onUpdate:resize,
   onDeactivate:e=>{if(!pinching.value)end(e.canceled)}
 })
 const pinch=usePinchGesture({
   onActivate:()=>{pinching.value=true;pinchBase.value=value.value},
   onUpdate:e=>{move(pinchBase.value*e.scale)},
   onDeactivate:e=>end(e.canceled)
 })
 const gestures=useSimultaneousGestures(pan,pinch)
 const scrub=usePanGesture({
   minDistance:practice?3:0,maxPointers:1,onBegin:e=>begin(e.absoluteX,e.absoluteY),
   onActivate:e=>slide(e.x,start.value.before,e.absoluteX-start.value.x),onUpdate:e=>slide(e.x,start.value.before,e.absoluteX-start.value.x),onDeactivate:e=>end(e.canceled)
 })
 const tap=useTapGesture({onActivate:e=>{if(!practice){slide(e.x,0,0);release()}}})
 const track=useExclusiveGestures(scrub,tap)
 const lens=useAnimatedStyle(()=>{
  const zoom=1+(1-display.value)*(step===0?.04:.38)
  return {opacity:.9+.1*display.value,transform:[{translateY:(1-zoom)*size*.335},{scale:zoom}]}
 })
 function frame(n:number){
   'worklet'
   return projectPair(camera,a,b,n/truth)
 }
 const view=useDerivedValue(()=>practice?frame(value.value):{ref:0,obj:0,refX:0,objX:0,lift:0})
 const leftStyle=useAnimatedStyle(()=>{
   if(practice){
     const f=view.value
     return {transform:[{translateX:f.refX},{translateY:(size-f.ref)*.44},{scale:f.ref/size}]}
   }
   return {transform:[{translateX:step>0?(1-display.value)*size*.23:0}]}
 })
 const rightStyle=useAnimatedStyle(()=>{
   if(practice){
     const f=view.value
     return {opacity:1,transform:[{translateX:f.objX},{translateY:(size-f.obj)*.44+Math.max(-f.lift,drop.value)},{scale:f.obj/size}]}
   }
   const ratio=value.value/truth
   // On the first exposed frame the pair must be comparable. Keep the
   // common lens motion, without fading Pip separately under an enabled lock.
   return {opacity:intro?1:Math.min(1,display.value*1.7),transform:[{translateY:(1-ratio)*mySize*.44+drop.value},{scale:ratio}]}
 })
 const cue=useAnimatedStyle(()=>({
   opacity:adjusted.value?0:display.value,
   transform:[{translateY:(1-display.value)*10}]
 }))
 const thumb=useAnimatedStyle(()=>({transform:[{translateX:position(value.value)*(trackWidth-28)}]}))
 const meter=useAnimatedStyle(()=>({transform:[{translateX:(position(value.value)-1)*(trackWidth-28)}]}))
 useEffect(()=>{
  display.value=withTiming(1,{duration:reduced?0:340,easing:Easing.out(Easing.cubic)})
  const wait=expedition&&intro?setTimeout(()=>cueAfter(true),1250):undefined
  return ()=>{clearTimeout(timer.current);clearTimeout(wait)}
 },[])
 function answer(){
   if(!images.ready()||busy.current||drag.current)return
   const chosen=snap(value.value)
   busy.current=true;locked.value=true;remember(chosen);settle(true)
   onLock?.(chosen)
   value.value=withTiming(truth,{duration:reduced?0:expedition?320:233,easing:Easing.out(Easing.cubic)})
   if(!reduced){
     if(!expedition)drop.value=withSequence(withTiming(-size*.079,{duration:103}),withTiming(3,{duration:138,easing:Easing.in(Easing.quad)}),withSpring(0,{damping:9,stiffness:260}))
     burst.value=withDelay(expedition?320:241,withTiming(1,{duration:330,easing:Easing.out(Easing.quad)}))
   }
   timer.current=setTimeout(()=>{
     const weight=truth*(item.unit==='cm'?.01:item.unit==='km'?1000:1)
     fx('object-lands',weight<.25?1.13:weight<1?1.03:weight<4?.92:.83)
     timer.current=setTimeout(()=>leave(chosen),reduced?465:expedition?630:780)
   },reduced?0:expedition?320:241)
 }
 useLayoutEffect(()=>{
  if(!web)return
  const key=(e:KeyboardEvent)=>{
    if(e.defaultPrevented||images.failed())return
    if(practice&&e.key==='Escape')cancelDrag()
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||busy.current||drag.current)return
    const ruler=document.activeElement?.getAttribute('data-testid')==='ruler'
    if(practice&&ruler){
      if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();nudge((e.key==='PageUp'?1:-1)*100)}
      if(!e.repeat&&e.key.toLowerCase()==='r')nudge((round.start-value.value)/delta)
      if(!e.repeat&&e.key.toLowerCase()==='f')toggleFine()
    }
    if(e.key.startsWith('Arrow')){e.preventDefault();nudge((e.key==='ArrowUp'||e.key==='ArrowRight'?1:-1)*(practice&&e.shiftKey?10:1))}
    if(ruler&&(e.key==='Home'||e.key==='End')){e.preventDefault();nudge((e.key==='Home'?-1:1)*deltaScale/delta)}
    if(e.key==='Enter'&&!e.repeat&&(ruler||document.activeElement===document.body)){e.preventDefault();answer()}
  }
  window.addEventListener('keydown',key)
  window.addEventListener('blur',cancelDrag)
  document.addEventListener('visibilitychange',cancelDrag)
  return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('blur',cancelDrag);document.removeEventListener('visibilitychange',cancelDrag)}
 },[])
 useEffect(()=>{if(images.phase==='failed')cancelDrag()},[images.phase])
 if(images.phase==='failed')return <MissingScaleArt world={world} retry={images.retry} leave={exit}/>
 const points=scaleScore(guess,truth)
 const name=item.id==='cat'?'Pip':item.id==='tv'?'TV':item.name
 const subject=name==='TV'?name:name.toLowerCase().replace(/^the /,'')
 const prompt=expedition&&item.id==='cat'?t('first'):item.id==='cat'?'Size up Pip':'Size the '+subject
 const length=translate(locale??'en',prompt).length
 const promptWidth=side?(practice?sceneW-72:dock-18):w-24
 const font=Math.min(tight?20:side?25:short?32:44,w*.113,promptWidth/(length*(locale==='sr'?.64:.54)*(large?1.16:1)))
 const shortName=left.id==='cat'?'Pip':left.id==='tv'?'TV':left.name
 const hasStage=!!art['scale/stage']&&world===0
 const reading=settling?truth:guess
 const shownUnit=lang==='sr'?({'cm':'см','m':'м','km':'км'}[item.unit]??item.unit):item.unit
 const detail=difference(guess,truth,practice?shownUnit:item.unit,lang)
 const precision=decimal(delta,lang)+' '+shownUnit
 const fineHint={en:'Drag more slowly',bs:'Sporija promjena',hr:'Sporija promjena',sr:'Спорија промена'}[lang]
 const adjust=(by:number)=><Tap testID={by<0?'size-minus':'size-plus'} label={by<0?'Smaller':'Larger'} hint={practice?precision:undefined} disabled={settling} onPress={()=>nudge(by)} style={{...center,minWidth:44,minHeight:44}}>
    <IconFace size={42}>
     <View style={{width:17,height:3,borderRadius:2,backgroundColor:ivory}}/>
     {by>0&&<View style={{position:'absolute',height:17,width:3,borderRadius:2,backgroundColor:ivory}}/>}
    </IconFace>
 </Tap>
 const smallReadout=side&&(tight||dock<340)
 const caption={...skyText,...(smallReadout?{lineHeight:19}:{})}
 const question=<View onLayout={e=>{if(!settling)layout.current.header=e.nativeEvent.layout.height}}
       style={side?{flex:1,...center,gap:2}:
         {...center,minHeight:settling?layout.current.header:0,paddingHorizontal:12,marginTop:compact?0:short?6:18,gap:3}}>
      {(!side||!practice)&&<T title color={ivory} verbatim={practice&&settling} size={practice&&settling?Math.min(font,(w-26)/(.74*detail.length)):font} style={skyText}>
        {settling?(expedition||practice?detail:exactSize(guess,truth)?'Spot on!':points>=80?'Sharp eye!':guess<truth?'A little small':'A little big'):prompt}
      </T>}
      <T color={ivory} size={tight?15:short?16:18} style={{...skyText,...(tight?{lineHeight:19}:{})}}>
       {tight&&practice&&settling?t('you')+' '+decimal(guess,lang)+' '+shownUnit:practice&&settling?t('you')+' '+decimal(guess,lang)+' '+shownUnit+'  ·  '+t('actual')+' '+decimal(truth,lang)+' '+shownUnit:expedition&&settling?t('you')+' '+decimal(guess,lang)+' '+item.unit+'  ·  '+t('actual')+' '+decimal(truth,lang)+' '+item.unit:expedition&&item.id==='cat'?t('football'):settling?'You chose '+guess+' '+item.unit:item.id==='cat'&&left.id==='ball'?'How tall is he next to the ball?':item.id==='fridge'&&left.id==='tv'?'How tall is it next to the TV?':'Match the real '+(item.axis==='diameter'?'size':item.axis)}
      </T>
    </View>
 return <View testID="scale" nativeID={intro&&images.phase==='pending'?'first-pair-loading':undefined}
    style={{flex:1,backgroundColor:navy}}>
    <SkyWorld world={world} flight={false}/>
    <LinearGradient colors={['#101E39ED','#101E3970','#101E3900']} style={{...fill,height:h*.221}}/>
    {side&&<LinearGradient colors={['#1B3051',panel,panel]} style={{position:'absolute',right:0,top:0,bottom:0,width:dock}}/>}
    <View style={{...spread,marginLeft:side?7:14,marginRight:dock+(side?7:14),paddingTop:compact?3:short?8:17,minHeight:side?48:undefined}}>
     {intro&&!expedition?null:<Back onPress={()=>settling?leave(guess):exit()}/>}
     <View style={{...row,gap:4,flexShrink:1}}>
      {side&&practice?<T title verbatim={settling} color={ivory} size={font} style={{flexShrink:1,...skyText}}>{settling?detail:prompt}</T>:
      <T verbatim={expedition} color={slate} size={15} style={{letterSpacing:expedition?.4:2,...skyText}}>{expedition?t('title'):'TO SCALE'}</T>}
     </View>
     <View style={{minWidth:44,alignItems:'flex-end'}}>{(target!==undefined||intro)&&
       <View style={{backgroundColor:'#101F3BCC',borderRadius:12,paddingHorizontal:8,paddingVertical:3}}>
        <T testID="scale-goal" size={15} color="#87E8D6">{(side||expedition)&&large&&compact?'> '+(target??42):'Beat '+(target??42)}</T>
       </View>}</View>
    </View>
    {!side&&question}
    <InputArea gesture={gestures}>
      <View ref={scene} testID="scale-scene" {...pointers(false)} collapsable={false} onLayout={e=>setAvailable(e.nativeEvent.layout.height)}
         style={{flex:1,marginRight:dock,justifyContent:'flex-end',alignItems:'center',...dragStyle}}>
        {!!landmark&&<View pointerEvents="none" testID="route-landmark" style={{position:'absolute',left:12,top:1}}>{landmark}</View>}
        <View pointerEvents="none" style={{width:size,height:size*.9,marginBottom:margin}}>
        {hasStage?<View style={{position:'absolute',width:stageW,height:stageH,left:(size-stageW)/2,bottom:floor-stageH*.22}}>
         <Pic name="scale/stage" size={stageW} style={{height:stageH}}/>
        </View>:<Pic name="icons/dais" size={size*1.07} style={{height:size*.571,position:'absolute',bottom:-size*.077,left:-size*.035}}/>}
        <Animated.View style={[{position:'absolute',bottom:floor-size*.165,width:size,height:size},lens]}>
          <Animated.View testID="scale-reference" style={[{position:'absolute',left:practice?0:first-refSize*.5,bottom:size*.165-(practice?size:refSize)*.06},leftStyle]}>
           {images.subject(1,left.id,practice?size:refSize)}
          </Animated.View>
          {settling&&!practice&&<View testID="attempt-outline" style={{position:'absolute',opacity:.33,left:second-mySize*guess/truth*.5,bottom:size*.165-mySize*guess/truth*.06}}>
            <ScaleImage name={'scale/'+item.id} size={mySize*guess/truth}/>
          </View>}
          <Animated.View testID="scale-target" style={[{position:'absolute',left:practice?0:second-mySize*.5,bottom:size*.165-(practice?size:mySize)*.06},rightStyle]}>
           {images.subject(2,item.id,practice?size:mySize)}
          </Animated.View>
          {settling&&!reduced&&<View style={{position:'absolute',left:practice?size/2+frame(truth).objX:second,bottom:size*.165}}>
           {[-1,1].map(side=><LandingDust key={side} side={side} burst={burst} size={Math.max(18,Math.min(47,unit*b.width*.39))}/>)}
          </View>}
        </Animated.View>
          {intro&&images.phase==='ready'&&hesitated&&!settling&&<Animated.View testID="scale-hint" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
             style={[{position:'absolute',left:second-86,width:172,bottom:floor+unit*b.height*round.start/truth+12,...center},cue]}>
            <View style={{...row,gap:6,paddingHorizontal:12,paddingVertical:6,backgroundColor:panel,borderRadius:19}}>
              <View style={{width:14,height:16,...center}}>
                <View style={{width:2,height:14,backgroundColor:aqua,borderRadius:1}}/>
                <View style={{position:'absolute',width:10,height:10,top:2,borderLeftWidth:2,borderTopWidth:2,borderColor:aqua,transform:[{rotate:'45deg'}]}}/>
              </View>
              <T verbatim size={15} color={ivory}>{dragHint[lang]}</T>
            </View>
            <View style={{position:'absolute',bottom:-4,width:10,height:10,backgroundColor:panel,transform:[{rotate:'45deg'}]}}/>
          </Animated.View>}
        {inset&&!practice&&images.phase==='ready'&&<View testID="scale-magnifier" style={{position:'absolute',left:size*.025,bottom:floor+size*.135,backgroundColor:panel,borderWidth:1,borderRadius:14,borderColor:'#BDD1E942',padding:4,...center}}>
            <ScaleImage name={'scale/'+left.id} size={refSize*zoom}/>
            <T color={white} title size={15}>×{zoom}</T>
        </View>}
       </View>
       {practice&&images.phase==='ready'&&<Detail view={view} initial={frame(round.start)} reference={left.id} target={item.id} pad={pad}/>}
     </View>
     </InputArea>
    <LinearGradient colors={[side?'#101E3900':compact?'#101E39BD':'#101E395E','#101E39F8',panel]} locations={[0,.21,1]}
      onLayout={e=>{if(!settling)layout.current.footer=e.nativeEvent.layout.height}}
      style={side?{position:'absolute',top:0,right:0,bottom:0,width:dock,paddingHorizontal:10,paddingBottom:tight?3:10,gap:tight?1:4}:
        {minHeight:settling?layout.current.footer:0,paddingHorizontal:17,paddingTop:compact?5:14,marginTop:compact?-3:-15,paddingBottom:compact?8:short?14:24,gap:compact?2:short?5:12}}>
      {!side&&<LinearGradient pointerEvents="none" colors={['#101E3900',compact?'#101E39BD':'#101E395E']}
        style={{position:'absolute',top:-15,left:0,right:0,height:15}}/>}
      {side&&question}
      <View style={{...row,alignItems:'flex-end',marginHorizontal:3,gap:10}}>
       <View style={{flex:1,...center}}>
        <T size={smallReadout?15:short?16:17} style={caption} color={slate}>{shortName}</T>
        <T title color={ivory} size={smallReadout?17:short?22:26} style={smallReadout?{lineHeight:24}:undefined}>{left.truth} {left.unit}</T>
       </View>
       <View style={{alignSelf:'center',width:1,height:34,backgroundColor:'#BDD1E93D'}}/>
       <View style={{flex:1,...center}}>
        <T verbatim={compact&&settling} color={slate} style={caption} size={smallReadout?15:short?16:17}>{compact&&settling?trueSize[locale??'en']:name}</T>
        <Measurement value={value} step={delta} committed={guess} short={short} small={smallReadout} unit={item.unit} truth={settling?truth:undefined}/>
       </View>
      </View>
      <View style={spread}>
         {adjust(-1)}
         {relative?<Tap face="slate" testID="size-reset" verbatim label={t('reset')} disabled={settling||guess===round.start}
            onPress={()=>nudge((round.start-value.value)/delta)} style={{flex:1,marginHorizontal:10}}>
            <T verbatim size={16} color={white} title>{t('reset')} · {decimal(round.start,lang)} {item.unit}</T>
         </Tap>:<InputArea gesture={track}>
        <View ref={railNode} {...pointers(true)} accessible accessibilityHint={practice?dragText:undefined} accessibilityRole="adjustable" accessibilityLabel={translate(locale??'en','Resize '+name)}
           accessibilityValue={{min:lo,max:hi,now:reading}} accessibilityState={{disabled:settling}} tabIndex={settling?-1:0}
           aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={reading} aria-valuetext={translate(locale??'en',reading+' '+item.unit)}
           testID="ruler" accessibilityActions={[{name:'increment'},{name:'decrement'}]}
           onAccessibilityAction={e=>nudge(e.nativeEvent.actionName==='increment'?1:-1)}
           style={{width:trackWidth,height:tight||practice&&compact?44:52,justifyContent:'center',...dragStyle}}>
           <View style={{marginHorizontal:14,height:6}}>
             {Array.from({length:21},(_,i)=>{
               const major=i%5===0
               return <View key={i} style={{position:'absolute',left:(trackWidth-28)*i/20-1,bottom:10,height:major?8:4,width:2,borderRadius:1,backgroundColor:major?'#BDD1E9A3':'#BDD1E959'}}/>
             })}
             <View style={{backgroundColor:'#476082',borderRadius:3,overflow:'hidden'}}>
               <Animated.View style={[{height:6,backgroundColor:aqua,borderRadius:3},meter]}/>
             </View>
           </View>
           {settling&&<View style={{position:'absolute',left:8+position(guess)*(trackWidth-28),height:12,width:12,borderRadius:6,borderWidth:2,borderColor:navy,backgroundColor:white}}/>}
           <Animated.View style={[{position:'absolute',left:-2,width:32,height:32,...center},thumb]}>
             <MeasureGrip/>
           </Animated.View>
         </View>
         </InputArea>}
         {adjust(1)}
      </View>
      {practice&&<View style={{...row,gap:8}}>
        <Tap feedback="toggle" testID="size-fine" face={fine?'blue':'slate'} verbatim label={fineText} hint={fineHint} selected={fine} disabled={settling} onPress={toggleFine} style={{flex:1,minHeight:tight?44:46,...center}}>
          <T verbatim color={fine&&!settling?aqua:ivory} size={16}>{fine?'✓ ':''}{fineText}</T>
        </Tap>
        <Tap testID="size-reset" face="slate" verbatim label={t('reset')} disabled={settling||guess===round.start} onPress={()=>nudge((round.start-value.value)/delta)} style={{flex:1,minHeight:tight?44:46,...center}}>
          <T verbatim color={ivory} size={16}>{t('reset')}</T>
        </Tap>
      </View>}
      {settling?<Tap testID="reveal-skip" verbatim label={t('skip')} quiet onPress={()=>leave(guess)}><View testID="scale-stamp" accessible accessibilityLabel={points+' / 100'} style={{...row,height:tight?46:64,gap:7}}>
       {points>=80&&<Pic name="icons/medal" size={42}/>}
       {expedition||practice?<T title size={35} testID="result-score" color={gold}>{points}</T>:<Tally end={points} size={35} quiet={reduced||points<=42}/>}
       <T color={white} title size={22}>/ 100</T>
       {(expedition||practice)&&<T verbatim color={gold} title size={15}>{t('skip')}</T>}
      </View></Tap>:<CTA label="Lock size" disabled={!images.ready()} onPress={answer} testID="drop" size={tight?18:24} style={tight?{minHeight:46}:undefined}/>}
      {practice&&!compact&&<T verbatim size={15} color={slate}>{settling?t('actual')+' · '+translate(lang,truth+' '+item.unit):(fine?fineHint:dragText)+' · ±'+precision}</T>}
      {!compact&&!practice&&<T size={15} color={slate} style={images.phase==='ready'?undefined:{opacity:0}}>{settling?'True size · '+truth+' '+item.unit:'Drag up or pinch to resize '+(item.id==='cat'?name:'the '+subject)}</T>}
    </LinearGradient>
 </View>
}
