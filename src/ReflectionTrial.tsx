import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {AppState,Platform,View,type GestureResponderEvent,type PointerEvent} from 'react-native'
import {Canvas,Path} from '@shopify/react-native-skia'
import {LinearGradient} from 'expo-linear-gradient'
import {T,Tap,row,ink} from './ui'
import type {Locale} from '../packages/game-core/common'
import {reflectionGesture,reflectionPosition,reflectionRound,type ReflectionPoint as Point,type ReflectionDrag} from '../packages/game-core/reflectionTrial'

type Props={seed:number,locale:Locale,move?:unknown,submit:(move:unknown)=>void,calm:boolean}
const copy={
 en:['Place the reflection','Move the white stars','Left','Up','Down','Right','Fine steps','Lock in','Your outline','True reflection','Equal paths at right angles'],
 bs:['Postavi odraz','Pomjeri bijele zvijezde','Lijevo','Gore','Dolje','Desno','Mali koraci','Potvrdi','Tvoj obris','Pravi odraz','Jednako daleko pod pravim uglom'],
 hr:['Postavi odraz','Pomakni bijele zvijezde','Lijevo','Gore','Dolje','Desno','Mali koraci','Potvrdi','Tvoj obris','Pravi odraz','Jednako daleko pod pravim kutom'],
 sr:['Постави одраз','Помери беле звезде','Лево','Горе','Доле','Десно','Мали кораци','Потврди','Твој обрис','Прави одраз','Једнако далеко под правим углом']
}
const gold='#ffce65',white='#f4fcff',mint='#56ffcd',night='#071932'
const at=(x:number,y:number)=>({x,y})
type Board=ReturnType<typeof reflectionRound>
function Sky({b,width,mark,done}:{b:Board,width:number,mark:Point,done:boolean}){
 const shapes:{d:string,color:string,w:number}[]=[]
 const draw=(points:Point[],color:string,w=0,close=false)=>shapes.push({
  d:'M '+points.map(p=>p.x+' '+p.y).join(' L ')+(close?' Z':''),color,w})
 const ring=(p:Point,r:number,color:string,w=0)=>{
  const arc=' A '+r+' '+r+' 0 1 0 '
  shapes.push({d:'M '+(p.x-r)+' '+p.y+arc+(p.x+r)+' '+p.y+arc+(p.x-r)+' '+p.y+' Z',color,w})
 }
 const {origin:o,normal:n}=b.mirror
 const along=(t:number,h=0)=>at(o.x-t*n.y+h*n.x,o.y+t*n.x+h*n.y)
 // A luminous seam, with a slightly lighter field on the missing side.
 draw([along(-1200),along(1200),along(1200,1200),along(-1200,1200)],'#5dc3fc17',0,true)
 const axis=[along(-1200),along(1200)]
 draw(axis,'#65bdff30',28)
 draw(axis,'#579ad4',10)
 draw(axis,white,4)
 if(done){
  b.stars.forEach((p,i)=>{
   const q=b.image[i],mid=at((p.x+q.x)/2,(p.y+q.y)/2)
   draw([p,q],i?'#94dfebe0':white,i?3:5)
   if(!i){
    const a=at(mid.x+22*n.x,mid.y+22*n.y)
    draw([a,at(a.x-22*n.y,a.y+22*n.x),at(mid.x-22*n.y,mid.y+22*n.x)],white,4)
    for(const end of [p,q]){
     const x=(mid.x+end.x)/2,y=(mid.y+end.y)/2
     draw([at(x-10*n.y,y+10*n.x),at(x+10*n.y,y-10*n.x)],white,4)
    }
   }
  })
 }
 function figure(pts:Point[],color:string,hollow:boolean){
  const chain=[pts[1],pts[0],pts[2],pts[3]]
  draw(chain,night,10)
  draw(chain,color,5)
  pts.forEach((p,i)=>{
   const r=[23,14,12,10][i]
   if(!hollow)ring(p,r+8,color+'27')
   const glyph=Array.from({length:8},(_,j)=>{
    const a=j*Math.PI/4,d=j%2?r*.42:r
    return at(p.x+d*Math.cos(a),p.y+d*Math.sin(a))
   })
   if(i){
    ring(p,r,night)
    ring(p,r,color,hollow?5:0)
   }else{
    draw(glyph,night,0,true)
    draw(glyph,color,hollow?5:0,true)
   }
  })
 }
 const guess=b.image.map(p=>at(p.x-b.target.x+mark.x,p.y-b.target.y+mark.y))
 figure(b.stars,gold,false)
 if(!done){
  ring(mark,33,'#ffffff50',4)
  figure(guess,white,true)
 }else{
  figure(b.image,mint,false)
  // The hollow submission remains readable even on a perfect overlap.
  draw([guess[1],mark,guess[2],guess[3]],'#ffffffaf',3)
  guess.forEach((p,i)=>ring(p,[31,20,18,16][i],white,4))
 }
 const scale=width/1000
 return Platform.OS==='web'?
  <svg width={width} height={width/2} viewBox="0 0 1000 500" aria-hidden="true" focusable="false">
   {shapes.map(({d,color,w},i)=><path key={i} d={d} strokeWidth={w} stroke={w?color:'none'}
    strokeLinecap="round" strokeLinejoin="round" fill={w?'none':color}/>)}
  </svg>:
  <Canvas style={{width,height:width/2}} pointerEvents="none">
   {shapes.map(({d,color,w},i)=><Path key={i} path={d} transform={[{scale}]} color={color}
    style={w?'stroke':'fill'} strokeWidth={w} strokeCap="round" strokeJoin="round"/>)}
  </Canvas>
}

export function ReflectionTrial(props:Props){
 return <Round key={props.seed} {...props}/>
}

function Round({seed,locale,move,submit}:Props){
 const b=useMemo(()=>reflectionRound(seed),[seed])
 const w=copy[locale],done=move!==undefined
 const ref=useRef<React.ComponentRef<typeof View>>(null)
 const active=useRef<ReflectionDrag|undefined>(undefined)
 const sent=useRef(false)
 const [area,size]=useState({width:0,height:0})
 const [fine,step]=useState(false)
 const [mark,setMark]=useState(b.start)
 const [preview,show]=useState<Point>()
 const side=area.width>=480&&area.height<355
 const panel=side?Math.max(252,Math.min(290,area.width*.4)):Math.min(396,area.width-16)
 const room=side?area.width-panel-24:area.width-16
 const width=Math.max(0,2*Math.floor(Math.min(700,room,2*(area.height-(side?12:done?148:206)))/2))
 const cancel=()=>{active.current=undefined;show(undefined)}
 useLayoutEffect(cancel,[area.width,area.height,done])
 const nudge=(dx:number,dy:number)=>{
  if(done||active.current||sent.current)return
  const d=fine?5:35
  setMark(p=>reflectionPosition(p.x+d*dx,p.y+d*dy))
 }
 useEffect(()=>{
  if(!width||done)return
  const sub=AppState.addEventListener('change',s=>{if(s!=='active')cancel()})
  if(Platform.OS!=='web')return ()=>sub.remove()
  const el=ref.current as unknown as HTMLElement|null
  const lost=(e:globalThis.PointerEvent)=>{if(active.current?.id===e.pointerId)cancel()}
  const key=(e:KeyboardEvent)=>{
   if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return
   const dirs:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
   const d=dirs[e.key]
   if(Array.isArray(d)){e.preventDefault();nudge(d[0],d[1])}
  }
  el?.addEventListener('lostpointercapture',lost)
  window.addEventListener('blur',cancel)
  window.addEventListener('resize',cancel)
  window.addEventListener('keydown',key)
  return ()=>{
   sub.remove()
   el?.removeEventListener('lostpointercapture',lost)
   window.removeEventListener('blur',cancel)
   window.removeEventListener('resize',cancel)
   window.removeEventListener('keydown',key)
  }
 },[width,done,fine])
 type Phase='start'|'move'|'end'
 function sample(id:number,p:Point,phase:Phase){
  if(sent.current||done||!width)return
  const result=reflectionGesture(active.current,mark,id,phase,p)
  active.current=result.active
  show(result.active?.preview)
  if(result.commit)setMark(result.commit)
 }
 function pointer(e:PointerEvent,phase:Phase){
  const p=e.nativeEvent
  if(phase==='start'&&p.button!==0)return
  if(phase!=='start'&&active.current?.id!==p.pointerId)return
  const el=e.currentTarget as unknown as HTMLElement
  const r=el.getBoundingClientRect()
  if(!r.width||!r.height)return cancel()
  if(phase==='start')el.setPointerCapture?.(p.pointerId)
  sample(p.pointerId,at(1000*(p.clientX-r.left)/r.width,500*(p.clientY-r.top)/r.height),phase)
 }
 function touch({nativeEvent:p}:GestureResponderEvent,phase:Phase){
  if(p.touches.length>1)return cancel()
  sample(p.identifier,at(1000*p.locationX/width,1000*p.locationY/width),phase)
 }
 const events=done?{}:Platform.OS==='web'?{
  onPointerDown:(e:PointerEvent)=>pointer(e,'start'),
  onPointerMove:(e:PointerEvent)=>pointer(e,'move'),
  onPointerUp:(e:PointerEvent)=>pointer(e,'end'),
  onPointerCancel:cancel
 }:{
  onStartShouldSetResponder:()=>true,
  onResponderGrant:(e:GestureResponderEvent)=>touch(e,'start'),
  onResponderStart:(e:GestureResponderEvent)=>{if(e.nativeEvent.touches.length>1)cancel()},
  onResponderMove:(e:GestureResponderEvent)=>touch(e,'move'),
  onResponderRelease:(e:GestureResponderEvent)=>touch(e,'end'),
  onResponderTerminate:cancel
 }
 const lock=()=>{
  if(done||active.current||sent.current)return
  sent.current=true
  submit(mark)
 }
 const arrow=(id:string,label:string,glyph:string,x:number,y:number)=>
  <Tap testID={'reflection-'+id} label={label} verbatim face="blue"
    onPress={()=>nudge(x,y)} style={{height:44,flex:1}}>
   <T verbatim title size={20} color={white}>{glyph}</T>
  </Tap>
 return <View style={{flex:1,alignItems:'center',justifyContent:'center',gap:side?8:16,flexDirection:side?'row':'column'}}
  onLayout={({nativeEvent:{layout:{width,height}}})=>size({width,height})}>
  {width>0&&<>
   <View testID="instinct-board" collapsable={false} ref={ref} {...events}
    style={{width,height:width/2,overflow:'hidden',borderRadius:14,backgroundColor:night,
    ...(Platform.OS==='web'?{touchAction:'none',userSelect:'none'} as const:{})}}>
    <LinearGradient colors={['#1b4869','#102647','#0b1833']} pointerEvents="none" style={{flex:1}}>
     <Sky b={b} width={width} mark={done?move as Point:preview??mark} done={done}/>
    </LinearGradient>
   </View>
   <View style={{width:panel,gap:side?5:10}}>
    {done?<View testID="reflection-review" accessibilityLiveRegion="polite" style={{gap:4}}>
     <T verbatim color={white} size={16}>{'○  '+w[8]}</T>
     <T verbatim color={mint} size={16}>{'●  '+w[9]}</T>
     <T verbatim title color={gold} size={16}>{w[10]}</T>
    </View>:<>
     <View>
      <T verbatim title color={gold} size={side?16:20}>{w[0]}</T>
      <T verbatim color={white} size={15}>{w[1]}</T>
     </View>
     <View style={{...row,gap:5}}>
      {arrow('left',w[2],'←',-1,0)}
      {arrow('up',w[3],'↑',0,-1)}
      <Tap testID="reflection-fine" label={w[6]} selected={fine} face="blue" verbatim
        onPress={()=>step(x=>!x)} style={{width:56,height:44}}>
       <T verbatim title size={15} color={fine?gold:white} style={{textDecorationLine:fine?'underline':'none'}}>{locale==='en'?'Fine':locale==='sr'?'Фино':'Fino'}</T>
      </Tap>
      {arrow('down',w[4],'↓',0,1)}
      {arrow('right',w[5],'→',1,0)}
     </View>
     <Tap testID="instinct-submit" label={w[7]} verbatim raised disabled={!!preview}
       onPress={lock} style={{height:side?46:52}}>
      <T verbatim title size={17} color={ink}>{w[7]}</T>
     </Tap>
    </>}
   </View>
  </>}
 </View>
}
