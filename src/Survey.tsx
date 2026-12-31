import React,{useEffect,useRef,useState} from 'react'
import {View,Platform,type PointerEvent} from 'react-native'
import {type Locale} from '../packages/game-core/common'
import {scoreCrossing} from '../packages/game-core/crossing'
import type {CrossingRecord,Finish} from '../packages/game-core/expedition'
import {StageSky} from './Expedition'
import {PetalStage} from './PetalStage'
import {Back,navy} from './Chrome'
import {useScreen,Tap,CTA,T,row,center,spread,gold,white,IconFace} from './ui'
import {decimal,difference,wordsFor} from './bridgeCopy'
import {fx} from './sound'

const mint='#84FFE0',ice='#C5E9FF'
const shadow={textShadowColor:'#201322CC',textShadowOffset:{width:0,height:2},textShadowRadius:4}
const web=Platform.OS==='web'
const bound=(i:number)=>Math.max(10,Math.min(85,Math.round(i)))
type Geometry={seed:number,span:number,reference:number}
type SurveyProps={
 locale:Locale,spec:Geometry,finish:Finish,back:()=>void,next:()=>void,
 onAdjust?:()=>void,onLock:(record:CrossingRecord)=>void,previous?:CrossingRecord,
 actions?:(record:CrossingRecord)=>React.ReactNode
 challenge?:boolean, garden?:()=>void, gardenLabel?:string
}
function BrassRuler({width,ticks,change,locale}:{width:number,ticks:number,change:(tick:number)=>void,locale:Locale}){
 const {large}=useScreen(),[focus,setFocus]=useState(false)
 const track=width-36
 const active=useRef<{id:number,x:number,before:number,offset:number}|undefined>(undefined)
 const spot=track*(ticks-10)/75
 function start(id:number,x:number){
  if(active.current)return
  const offset=Math.abs(x-18-spot)<21?x-18-spot:0
  active.current={id,x,before:ticks,offset}
  if(!offset)change(bound(10+(x-18)*75/track))
 }
 function move(id:number,x:number){
   const a=active.current
   if(a&&a.id===id&&Math.abs(x-a.x)>=1)change(bound(10+(x-18-a.offset)*75/track))
 }
 function cancel(){
  const a=active.current
  active.current=undefined
  if(a)change(a.before)
 }
 useEffect(()=>{
   if(!web)return
   window.addEventListener('blur',cancel)
   return ()=>window.removeEventListener('blur',cancel)
 },[])
 const px=(e:PointerEvent)=>e.nativeEvent.clientX-(e.currentTarget as unknown as HTMLElement).getBoundingClientRect().left
 const handlers=web?{
   onPointerDown:(e:PointerEvent)=>{
    if(e.nativeEvent.button!==0||active.current)return
    const {pointerId}=e.nativeEvent,el=e.currentTarget as unknown as HTMLElement
    el.setPointerCapture(pointerId)
    start(pointerId,px(e))
   },
   onPointerMove:(e:PointerEvent)=>move(e.nativeEvent.pointerId,px(e)),
   onPointerUp:(e:PointerEvent)=>{if(e.nativeEvent.pointerId===active.current?.id)active.current=undefined},
   onPointerCancel:cancel,onLostPointerCapture:cancel
 }:{}
 return <View testID="survey-ruler" {...handlers} accessible tabIndex={0} accessibilityRole="adjustable"
  accessibilityLabel={wordsFor(locale)('estimate')} accessibilityValue={{min:1,max:8.5,now:ticks/10,text:decimal(ticks/10,locale,1)+' m'}}
  accessibilityActions={[{name:'increment'},{name:'decrement'}]}
  onAccessibilityAction={e=>change(ticks+(e.nativeEvent.actionName==='increment'?1:-1))}
  onFocus={()=>setFocus(true)} onBlur={()=>{setFocus(false);cancel()}}
  onStartShouldSetResponder={()=>!web}
  onResponderGrant={e=>start(0,e.nativeEvent.locationX)}
  onResponderMove={e=>move(0,e.nativeEvent.locationX)}
  onResponderRelease={()=>{active.current=undefined}} onResponderTerminate={cancel}
  style={{width,height:52,...center,borderRadius:16,backgroundColor:'#04172E',
   borderColor:focus?mint:'#4D7396',borderWidth:focus?2:1,...web?{cursor:'pointer',touchAction:'none',userSelect:'none'} as const:{}}}>
  <View pointerEvents="none" style={{width:track,height:40}}>
    <View style={{position:'absolute',top:8,width:track,height:5,borderRadius:4,backgroundColor:'#617F9A'}}/>
    <View style={{position:'absolute',top:8,width:spot,height:5,borderRadius:4,backgroundColor:'#5CE5D0'}}/>
    {Array.from({length:16},(_,i)=><View key={i} style={{position:'absolute',top:4,left:i*track/15-1,width:2,height:i%2?10:15,backgroundColor:i%2?'#7390AA':'#FFE2A5'}}/>)}
    {[1,2,3,4,5,6,7,8].map(i=><View key={i} style={{position:'absolute',top:22,width:28,left:(i-1)*track/7.5-14}}><T verbatim title size={large?12:14} color={ice}>{i}</T></View>)}
    <View testID="survey-thumb" style={{position:'absolute',top:-3,left:spot-14}}><IconFace size={28} active>
     <View style={{width:4,height:15,borderRadius:3,backgroundColor:'#572F0F'}}/>
    </IconFace></View>
  </View>
 </View>
}
export function Survey({locale:l,spec,finish,back,next,onAdjust,onLock,previous,actions,challenge,garden,gardenLabel}:SurveyProps){
 const {w,h,reduced,large,calm}=useScreen(),t=wordsFor(l),short=h<720||large&&h<780
 const {seed,span,reference}=spec
 const [ticks,show]=useState(previous?previous.guess*10:30)
 const value=useRef(ticks)
 const [record,reveal]=useState(previous)
 const locked=useRef(!!previous)
 const [animate,roll]=useState(false)
 const lastCue=useRef(-Infinity),moved=useRef(false)
 const measure=(n:number)=>decimal(n,l,1)+' m'
 const adjust=(i:number)=>{
   const next=bound(i)
   if(locked.current||next===value.current)return
   if(!moved.current){moved.current=true;onAdjust?.()}
   value.current=next
   show(next)
   const now=performance.now()
   if(now-lastCue.current>=110){fx('rail-tick');lastCue.current=now}
 }
 useEffect(()=>{
   if(!web||!!record)return
   const key=(e:KeyboardEvent)=>{
     if(e.metaKey||e.ctrlKey||e.altKey||e.defaultPrevented)return
     const n=value.current
     const steps:Record<string,number>={ArrowRight:n+1,ArrowUp:n+1,ArrowDown:n-1,ArrowLeft:n-1,Home:10,End:85,PageUp:n+10,PageDown:n-10}
     if(Object.hasOwn(steps,e.key)){e.preventDefault();adjust(steps[e.key])}
   }
   window.addEventListener('keydown',key)
   return ()=>window.removeEventListener('keydown',key)
 },[record])
 useEffect(()=>{
   if(!animate)return
   if(reduced||calm){roll(false);return}
   const stop=setTimeout(()=>roll(false),3190)
   return ()=>clearTimeout(stop)
 },[animate,reduced,calm])
 function lock(){
   if(locked.current)return
   locked.current=true
   const guess=value.current/10
   const result={seed,guess,score:scoreCrossing(seed,guess)}
   onLock(result)
   reveal(result)
   roll(!reduced&&!calm)
 }
 const size=Math.floor(Math.min(w-20,(h-(short?368:428))/.68))
 const footerHeight=short?236:282
 const nudge=(by:number)=><Tap quiet testID={by>0?'survey-plus':'survey-minus'} label={by>0?'Larger':'Smaller'} hint={measure(.1)}
   disabled={by>0?ticks>=85:ticks<=10} onPress={()=>adjust(value.current+by)} style={{...center,width:52,height:52}}>
    <IconFace size={46}><T verbatim size={28} title color={white}>{by>0?'+':'−'}</T></IconFace>
 </Tap>
 const footerWidth=w-32
 return <View testID="survey" style={{flex:1,backgroundColor:navy}}>
  <StageSky/>
  <View style={{...spread,paddingHorizontal:12,paddingTop:short?2:12}}>
   <Back testID="survey-back" onPress={back}/>
   <T verbatim title size={short?16:20} color={white} style={shadow}>Petalreach</T>
   {animate?<Tap testID="survey-skip" label={t('skip')} onPress={()=>roll(false)} style={center}><T title verbatim size={14} color={gold}>{t('skip')}</T></Tap>:<View style={{width:44}}/>}
  </View>
  <View style={{...center,gap:short?4:10,paddingHorizontal:8}}>
   <T title verbatim size={short?20:28} color={white} style={shadow}>{record?t('complete'):t('question')}</T>
   <View style={{...row,gap:6,backgroundColor:'#0A1935ED',paddingHorizontal:14,paddingVertical:4,borderRadius:20}}>
    <T verbatim title size={short?14:18} color={gold}>{t('rail')}</T>
    <T verbatim title size={short?16:20} color={white} testID="rail-metres">{measure(reference)}</T>
   </View>
  </View>
  <View style={{...center,flex:1,minHeight:0}}>
   <View style={{borderRadius:20,borderColor:'#FFDD96',borderWidth:2,overflow:'hidden',backgroundColor:'#11213A'}}>
    <PetalStage width={Math.max(198,size)} progress={record?3:0} finish={finish} reference={reference} span={span} ghost={record?.guess} animate={animate}/>
   </View>
  </View>
  <View style={{paddingHorizontal:16,height:footerHeight,justifyContent:'center',gap:short?4:10,paddingBottom:short?8:20}}>
   {record?<View accessibilityLiveRegion="polite" testID="survey-answer" style={{gap:short?2:6}}>
    <T title verbatim color={gold} size={short?18:27} style={shadow}>{t('actual')} {measure(span)}  ·  {record.score}/100</T>
    <T verbatim title color={white} size={short?15:19}>{t('you')} {measure(record.guess)}  ·  {difference(record.guess,span,'m',l,true)}</T>
    <T verbatim color={mint} size={short?14:17}>{decimal(span/reference,l)} {t('rails')} {record.guess!==span?'  ·  Δ '+decimal(Math.abs(record.guess-span)/reference,l)+' '+t('rails'):''}</T>
   </View>:<>
    <T verbatim size={short?14:17} color={ice} style={shadow}>{t('hint')}</T>
    <View style={{...spread}}>
      {nudge(-1)}
      <View style={center}><T verbatim size={short?14:16} title color={ice}>{t('estimate')}</T>
       <T testID="survey-reading" title verbatim color={gold} size={short?28:36}>{measure(ticks/10)}</T>
      </View>
      {nudge(1)}
    </View>
    <BrassRuler width={footerWidth} ticks={ticks} change={adjust} locale={l}/>
   </>}
   {record?<>
     {actions?.(record)}
     {garden?<View style={{...row,gap:6}}>
      <Tap face="slate" label={t('again')} testID="survey-next" onPress={next} style={{flex:1,minHeight:54}}>
       <T title color={white} size={short?15:18} verbatim>{t('again')}</T>
      </Tap>
      <CTA label={gardenLabel??t('garden')} testID="survey-garden" onPress={garden} style={{flex:1.7,minHeight:58}} size={short?16:20}/>
     </View>:<CTA label={challenge?t('done'):t('again')} testID="survey-next" onPress={next} size={short?20:23}/>}
   </>:<View style={{...row,gap:6}}>
     <Tap face="slate" label={t('reset')} testID="survey-reset" disabled={ticks===30} onPress={()=>adjust(30)} quiet style={{paddingHorizontal:12,minHeight:52}}>
      <T title verbatim size={short?14:17} color={white}>{t('reset')}</T>
     </Tap>
     <CTA testID="survey-lock" label={t('lock')} onPress={lock} style={{flex:1}} size={short&&large?15:short?17:22}/>
   </View>}
  </View>
 </View>
}
