import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {AppState,Platform,View,type GestureResponderEvent,type PointerEvent} from 'react-native'
import {Canvas,Path} from '@shopify/react-native-skia'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {
  isParallelMove,parallelAt,parallelCorrection,parallelLayout,parallelRound,parallelTurn,
  type ParallelLine,
} from '../packages/game-core/parallelTrial'
import {T,Tap,center,fill,ink,row,useScreen} from './ui'
import {useTimeline} from './Motion'

type Props={seed:number,locale:Locale,move?:unknown,submit:(move:unknown)=>void,calm:boolean}
type Field=ReturnType<typeof parallelLayout>
type Point={x:number,y:number}
const web=Platform.OS==='web'
const ivory='#FFF9EE',gold='#FFD361',mint='#75F9DC',deep='#061A2B',mist='#BED5E9'
const copy={
  en:{
    ask:'Match the white line.',drag:'Drag either gold end.',lock:'Lock in',invalid:'Invalid angle',
    white:'White line',brass:'Gold line',left:'Counterclockwise',right:'Clockwise',
    tilt:['near horizontal','slopes down to the right','near vertical','slopes up to the right'],
    yours:'Yours',target:'Parallel',miss:'Off by',exact:'Exactly parallel!',
  },
  bs:{
    ask:'Prati nagib bijele linije.',drag:'Povuci zlatni kraj.',lock:'Potvrdi',invalid:'Neispravan ugao',
    white:'Bijela linija',brass:'Zlatna linija',left:'Suprotno od kazaljke na satu',right:'U smjeru kazaljke na satu',
    tilt:['približno vodoravna','pada udesno','približno uspravna','raste udesno'],
    yours:'Tvoj ugao',target:'Paralela',miss:'Razlika',exact:'Tačno paralelno!',
  },
  hr:{
    ask:'Prati nagib bijele crte.',drag:'Povuci zlatni kraj.',lock:'Potvrdi',invalid:'Neispravan kut',
    white:'Bijela crta',brass:'Zlatna crta',left:'Suprotno od kazaljke na satu',right:'U smjeru kazaljke na satu',
    tilt:['približno vodoravna','pada udesno','približno okomita','raste udesno'],
    yours:'Tvoj kut',target:'Usporednica',miss:'Razlika',exact:'Točno usporedno!',
  },
  sr:{
    ask:'Прати нагиб беле линије.',drag:'Повуци златни крај.',lock:'Потврди',invalid:'Неисправан угао',
    white:'Бела линија',brass:'Златна линија',left:'Супротно од казаљке на сату',right:'У смеру казаљке на сату',
    tilt:['приближно водоравна','пада удесно','приближно усправна','расте удесно'],
    yours:'Твој угао',target:'Паралела',miss:'Разлика',exact:'Тачно паралелно!',
  },
} as const
const degrees=(value:number,locale:Locale)=>String(value).replace('.',locale==='en'?'.':',')+'°'
function tip(line:ParallelLine,angle:number,sign:number){
  const a=angle*Math.PI/180
  return {x:line.x+sign*line.radius*Math.cos(a),y:line.y+sign*line.radius*Math.sin(a)}
}

// One unmarked field. The straightedge has porcelain points, the moving
// beam has two round brass grips. The reveal translates a parallel through
// the player's pin without turning the player's line or adding a gauge.
function Beams({width,height,field,choice,target,held,progress}:{
  width:number,height:number,field:Field,choice:number,target:number,held:boolean,progress?:number
}){
  const {reference,player,unit}=field
  const paths:{d:string,color:string,weight:number}[]=[]
  const add=(d:string,color:string,weight=0)=>paths.push({d,color,weight})
  const xy=(p:Point)=>p.x+' '+p.y
  const bar=(line:ParallelLine,a:number,color:string,w:number)=>
    add('M'+xy(tip(line,a,-1))+' L'+xy(tip(line,a,1)),color,w)
  const rhombus=({x,y}:Point,r:number,color:string)=>
    add('M'+x+' '+(y-r)+' l'+r+' '+r+' l'+(-r)+' '+r+' l'+(-r)+' '+(-r)+' Z',color)
  const disc=({x,y}:Point,r:number,color:string)=>{
    const arc=' a'+r+' '+r+' 0 1 0 '
    add('M'+(x-r)+' '+y+arc+(2*r)+' 0'+arc+(-2*r)+' 0 Z',color)
  }
  const k=Math.min(1.35,Math.max(.78,unit/175))
  const ends=[-1,1]
  if(progress===1){
    // Use the nearer of the two ends, even over the 0/180 seam.
    const trueTilt=choice+parallelCorrection(choice,target)
    for(const s of ends){
      add('M'+xy(player)+' L'+xy(tip(player,choice,s))+' L'+xy(tip(player,trueTilt,s))+' Z','#266372')
    }
  }
  bar(reference,target,deep,8*k)
  bar(reference,target,ivory,4*k)
  for(const s of ends){
    const p=tip(reference,target,s)
    rhombus(p,8*k,deep)
    rhombus(p,6*k,ivory)
  }
  bar(player,choice,deep,10*k)
  bar(player,choice,'#CD711B',7*k)
  bar(player,choice,gold,4*k)
  if(progress!==undefined){
    const t=1-(1-progress)**3
    const ghost={
      x:reference.x+t*(player.x-reference.x),y:reference.y+t*(player.y-reference.y),
      radius:reference.radius+t*(player.radius+.09*unit-reference.radius),
    }
    bar(ghost,target,mint,2.8*k)
    for(const s of ends)rhombus(tip(ghost,target,s),.032*unit,mint)
  }
  disc(player,7*k,deep)
  disc(player,5*k,gold)
  disc(player,2.5*k,deep)
  for(const s of ends){
    const p=tip(player,choice,s)
    if(held)disc(p,15*k,'#836532')
    disc(p,12*k,deep)
    disc(p,10*k,gold)
    disc(p,6*k,'#A55211')
    disc(p,4*k,'#FFF0B2')
  }
  return <View pointerEvents="none" style={fill}>
    <LinearGradient colors={['#1A4863','#0E3049','#10273F']} style={{...fill,borderRadius:22}}/>
    {web?<svg width={width} height={height} viewBox={'0 0 '+width+' '+height} aria-hidden style={{display:'block',position:'relative'}}>
      {paths.map(({d,color,weight},i)=><path key={i} d={d} fill={weight?'none':color} stroke={weight?color:'none'}
        strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round"/>)}
    </svg>:<Canvas style={fill}>
      {paths.map(({d,color,weight},i)=><Path key={i} path={d} color={color} style={weight?'stroke':'fill'}
        strokeWidth={weight} strokeCap="round" strokeJoin="round"/>)}
    </Canvas>}
  </View>
}

// Keep the live preview separate from the last released move. A delayed
// release after a cancellation or resize has no authority to change it.
type Grip=Point&{id:number,offset:number,dragged:boolean,last:number}
type Key=Partial<Pick<KeyboardEvent,'key'|'repeat'|'shiftKey'|'ctrlKey'|'altKey'|'metaKey'|'isComposing'>>&{
  preventDefault:()=>void,stopPropagation:()=>void
}
function useBeam(player:ParallelLine,width:number,height:number,side:boolean,initial:number,
  done:boolean,submit:Props['submit']){
  const [choice,show]=useState(initial),[held,hold]=useState(false)
  const committed=useRef(initial),grip=useRef<Grip|null>(null),sent=useRef(false)
  const ref=useRef<React.ComponentRef<typeof View>>(null)
  function cancel(){
    if(!grip.current)return
    grip.current=null
    hold(false)
    show(committed.current)
  }
  useLayoutEffect(cancel,[width,height,side,done])
  useLayoutEffect(()=>{
    if(!done){
      sent.current=false
      committed.current=initial
      show(initial)
    }
  },[done,initial])
  useEffect(()=>{
    if(done)return
    const app=AppState.addEventListener('change',s=>{if(s!=='active')cancel()})
    if(!web)return ()=>app.remove()
    const node=ref.current as unknown as HTMLElement|null
    const lost=(e:globalThis.PointerEvent)=>{if(e.pointerId===grip.current?.id)cancel()}
    node?.addEventListener('lostpointercapture',lost)
    window.addEventListener('blur',cancel)
    window.addEventListener('resize',cancel)
    document.addEventListener('visibilitychange',cancel)
    return ()=>{
      app.remove()
      node?.removeEventListener('lostpointercapture',lost)
      window.removeEventListener('blur',cancel)
      window.removeEventListener('resize',cancel)
      document.removeEventListener('visibilitychange',cancel)
    }
  },[done])
  function step(amount:number){
    if(done||sent.current||grip.current)return
    committed.current=parallelTurn(committed.current+amount)
    show(committed.current)
  }
  function lock(){
    if(done||sent.current||grip.current)return
    sent.current=true
    submit(committed.current)
  }
  function nearBeam(x:number,y:number){
    return side?(x-width/2)*(player.x-width/2)>=0:(y-height/2)*(player.y-height/2)>=0
  }
  function begin(id:number,x:number,y:number){
    if(done||sent.current||grip.current||!nearBeam(x,y))return false
    const tilt=parallelAt(player,x,y)
    const nearGrip=[-1,1].some(s=>{
      const p=tip(player,committed.current,s)
      return Math.hypot(x-p.x,y-p.y)<=22
    })
    // A finger can land off centre on either grip. Carry that offset
    // through a drag, but a single tap should set the exact bearing.
    const offset=nearGrip&&tilt!==null?parallelCorrection(tilt,committed.current):0
    const last=tilt===null?committed.current:parallelTurn(tilt+offset)
    grip.current={id,x,y,last,offset,dragged:false}
    hold(true)
    show(last)
    return true
  }
  function update(id:number,x:number,y:number,end=false){
    const g=grip.current
    if(!g||id!==g.id)return
    if(Math.hypot(x-g.x,y-g.y)>3)g.dragged=true
    const tilt=parallelAt(player,x,y)
    if(tilt!==null)g.last=parallelTurn(tilt+(end&&!g.dragged?0:g.offset))
    show(g.last)
    if(end){
      committed.current=g.last
      grip.current=null
      hold(false)
    }
  }
  function pointer(e:PointerEvent,phase:'start'|'move'|'end'){
    const p=e.nativeEvent
    if(phase==='start'){
      if(p.button!==0)return
      if(grip.current){cancel();return}
    }else if(p.pointerId!==grip.current?.id)return
    const node=e.currentTarget as unknown as HTMLElement
    const r=node.getBoundingClientRect()
    if(!r.width||!r.height){cancel();return}
    const x=(p.clientX-r.left)*width/r.width,y=(p.clientY-r.top)*height/r.height
    if(phase==='start'){
      if(!begin(p.pointerId,x,y))return
      node.setPointerCapture?.(p.pointerId)
      node.focus({preventScroll:true})
    }else update(p.pointerId,x,y,phase==='end')
  }
  const events=done?{}:web?{
    tabIndex:0 as const,
    onPointerDown:(e:PointerEvent)=>pointer(e,'start'),
    onPointerMove:(e:PointerEvent)=>pointer(e,'move'),
    onPointerUp:(e:PointerEvent)=>pointer(e,'end'),
    onPointerCancel:(e:PointerEvent)=>{if(e.nativeEvent.pointerId===grip.current?.id)cancel()},
    onKeyDownCapture:(e:Key)=>{
      if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
      const direction=e.key==='ArrowRight'||e.key==='ArrowUp'?1:e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:0
      const amount=e.key==='PageUp'?10:e.key==='PageDown'?-10:direction*(e.shiftKey ? .1 : 1)
      if(!amount&&e.key!=='Enter'&&!(e.key==='Escape'&&grip.current))return
      e.preventDefault()
      e.stopPropagation()
      if(amount)step(amount)
      else if(e.key==='Escape')cancel()
      else if(!e.repeat)lock()
    },
  }:{
    onStartShouldSetResponder:({nativeEvent:p}:GestureResponderEvent)=>!grip.current&&nearBeam(p.locationX,p.locationY),
    onResponderGrant:({nativeEvent:p}:GestureResponderEvent)=>begin(p.identifier,p.locationX,p.locationY),
    onResponderStart:({nativeEvent:p}:GestureResponderEvent)=>{if(p.touches.length>1)cancel()},
    onResponderMove:({nativeEvent:p}:GestureResponderEvent)=>{
      if(p.touches.length>1)cancel()
      else update(p.identifier,p.locationX,p.locationY)
    },
    onResponderRelease:({nativeEvent:p}:GestureResponderEvent)=>{
      if(p.identifier===grip.current?.id)update(p.identifier,p.locationX,p.locationY,true)
      else cancel()
    },
    onResponderTerminate:cancel,
  }
  return {ref,choice,held,step,lock,events}
}

function TurnArrow({left,color}:{left:boolean,color:string}){
  return <View pointerEvents="none" style={{width:21,height:16,transform:[{scaleX:left?-1:1}]}}>
    <View style={{position:'absolute',top:1,left:1,width:16,height:12,borderTopLeftRadius:9,borderTopRightRadius:9,
      borderTopWidth:2.5,borderLeftWidth:2.5,borderRightWidth:2.5,borderColor:color}}/>
    <View style={{position:'absolute',top:6,left:11.5,width:8.5,height:8.5,borderBottomWidth:2.5,
      borderRightWidth:2.5,borderColor:color,transform:[{rotate:'45deg'}]}}/>
  </View>
}

function Trial({seed,locale,move,submit,calm,w,h}:Props&{w:number,h:number}){
  const {reduced,large,calm:quiet}=useScreen()
  const round=useMemo(()=>parallelRound(seed),[seed])
  const done=isParallelMove(move),side=w>=440&&w>h&&h<520
  const gap=side?6:10
  const intro=side?48:54,controls=done?54:side?98:108
  const panel=side?Math.min(304,Math.max(240,Math.floor(w*.44))):Math.min(420,w-20)
  const width=Math.max(1,side?Math.min(640,w-panel-26):panel)
  const height=Math.max(1,Math.floor(side?Math.min(h-12,width*.77):Math.min(width*1.46,h-16-intro-controls-gap*2)))
  const field=useMemo(()=>parallelLayout(round,width,height,side),[round,width,height,side])
  const beam=useBeam(field.player,width,height,side,round.start,done,submit)
  const still=calm||reduced||quiet
  const progress=useTimeline(360,done&&!still,false,30)
  const choice=done?move:beam.choice,target=round.target,c=copy[locale]
  const delta=parallelCorrection(choice,target)
  const message=delta===0?c.exact:c.miss+' '+degrees(Math.abs(delta),locale)
  // Speak coarse inclinations only. No numeric answer, live comparison,
  // alignment snap or change of material before a deliberate commitment.
  const tilt=(a:number)=>c.tilt[Math.round(a/45)%4]
  const value=c.brass+', '+tilt(choice)
  const board=<View ref={beam.ref} testID="instinct-board" collapsable={false}
    accessible={!done} accessibilityRole={done?'image':'adjustable'}
    accessibilityLabel={c.white+', '+tilt(target)} accessibilityHint={done?undefined:c.drag}
    accessibilityValue={done?undefined:{text:value}} aria-valuetext={done?undefined:value}
    accessibilityActions={done?undefined:[{name:'increment'},{name:'decrement'}]}
    onAccessibilityAction={e=>{
      if(e.nativeEvent.actionName==='increment')beam.step(1)
      if(e.nativeEvent.actionName==='decrement')beam.step(-1)
    }}
    {...beam.events}
    style={{width,height,borderRadius:22,...(web&&!done?{touchAction:'none',cursor:'pointer',userSelect:'none'} as const:{})}}>
    <Beams width={width} height={height} field={field} choice={choice} target={target}
      progress={done?still?1:progress:undefined} held={beam.held}/>
  </View>
  const heading=done?<View style={{...row,width:panel,height:intro,gap:8}} accessible accessibilityLiveRegion="polite"
    accessibilityLabel={message+(delta?', '+(delta<0?c.left:c.right):'')}>
    {delta!==0&&<TurnArrow left={delta<0} color={mint}/>}
    <T testID="parallel-error" title verbatim size={side?18:21} color={mint}>{message}</T>
  </View>:<View style={{...center,width:panel,height:intro,gap:2}}>
    <T title verbatim color={ivory} size={side?large?15:17:19}>{c.ask}</T>
    <T verbatim size={side?15:16} color={gold}>{c.drag}</T>
  </View>
  const actions=done?<View style={{...row,width:panel,height:controls,backgroundColor:'#153752',borderRadius:16}}>
    {[false,true].map(answer=><View key={String(answer)} style={{flex:1,...center}}>
      <T verbatim size={15} color={ivory}>{answer?c.target:c.yours}</T>
      <T testID={answer?'parallel-target':'parallel-choice'} verbatim title size={20}
        color={answer?mint:gold}>{degrees(answer?target:choice,locale)}</T>
    </View>)}
  </View>:<View style={{width:panel,height:controls,gap:side?6:8}}>
    <View style={{...row,gap:6}}>
      {[-1,-.1,.1,1].map(n=>{
        const left=n<0,fine=Math.abs(n)<1,amount=degrees(Math.abs(n),locale)
        return <Tap key={n} testID={'parallel-'+(left?'left':'right')+(fine?'-fine':'')} verbatim
          label={(left?c.left:c.right)+' '+amount} face={fine?'slate':'blue'} disabled={beam.held}
          style={{height:side?46:48,flex:1}} onPress={()=>beam.step(n)}>
          <TurnArrow left={left} color={fine?mist:ivory}/>
          <T verbatim color={ivory} size={15}>{amount}</T>
        </Tap>
      })}
    </View>
    <Tap testID="instinct-submit" raised verbatim label={c.lock} disabled={beam.held} onPress={beam.lock}
      style={{height:side?46:52}}>
      <T title verbatim size={20} color={ink}>{c.lock}</T>
    </Tap>
  </View>
  return side?<View style={{...row,gap:10}}>
    {board}
    <View style={{...center,width:panel,gap}}>{heading}{actions}</View>
  </View>:<View style={{...center,gap}}>{heading}{board}{actions}</View>
}

export function ParallelTrial(props:Props){
  const [area,measure]=useState({w:0,h:0})
  if(props.move!==undefined&&!isParallelMove(props.move))return <T verbatim color={ivory}>{copy[props.locale].invalid}</T>
  return <View style={{flex:1,alignSelf:'stretch',...center}} onLayout={({nativeEvent:{layout}})=>{
    const w=Math.floor(layout.width),h=Math.floor(layout.height)
    measure(old=>old.w===w&&old.h===h?old:{w,h})
  }}>
    {area.w>0&&area.h>0&&<Trial key={props.seed} {...props} {...area}/>}
  </View>
}
