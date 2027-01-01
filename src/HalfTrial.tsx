import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {AppState,Platform,View,type GestureResponderEvent,type PointerEvent} from 'react-native'
import {Canvas,Path} from '@shopify/react-native-skia'
import {LinearGradient} from 'expo-linear-gradient'
import {clamp,type Locale} from '../packages/game-core/common'
import {cutPosition,halfAnswer,halfCut,halfRound,readHalfMove,type HalfRound,type PanePoint} from '../packages/game-core/halfTrial'
import {T,Tap,row,useScreen} from './ui'
import {useTimeline} from './Motion'

type Props={seed:number,locale:Locale,move?:unknown,submit:(move:unknown)=>void,calm:boolean}
const words={
  en:['Slide the line to halve the glass','Left','Right','Big step left','Big step right','Lock in','Your cut','Best cut','Area gap'],
  bs:['Pomjeri liniju i prepolovi staklo','Lijevo','Desno','Veći korak lijevo','Veći korak desno','Potvrdi','Tvoj rez','Najbolji rez','Razlika površina'],
  hr:['Pomakni crtu i prepolovi staklo','Lijevo','Desno','Veći korak lijevo','Veći korak desno','Potvrdi','Tvoj rez','Najbolji rez','Razlika površina'],
  sr:['Помери линију и преполови стакло','Лево','Десно','Већи корак улево','Већи корак удесно','Потврди','Твој рез','Најбољи рез','Разлика површина']
}
const gold='#ffcf63',mint='#86ffeb',white='#fff8e7',ink='#081933'
const outline=(points:PanePoint[])=>'M'+points.map(p=>p.x+' '+p.y).join('L')+'Z'
function Glass({board,width,value,optimal,still}:{
  board:HalfRound,width:number,value:number,optimal?:number,still:boolean
}){
  const done=optimal!=null
  const elapsed=useTimeline(280,done&&!still,false,30)
  const progress=still?1:1-(1-elapsed)**3
  const paths:{d:string,color:string,w:number}[]=[]
  const add=(d:string,color:string,w=0)=>paths.push({d,color,w})
  const {left,right}=halfCut(board,value)
  const rim=outline(board.pane)
  add(rim,ink,22)
  add(rim,'#289fa8')
  if(left.length>=3)add(outline(left),'#1faca9')
  if(right.length>=3)add(outline(right),'#4756a1')
  // Edge glints stay on the perimeter so they never suggest another cut.
  add(rim,'#baf8fa',6)
  for(const [i,a] of board.pane.entries()){
    const b=board.pane[(i+1)%board.pane.length]
    if(b.x>a.x) add('M'+a.x+' '+a.y+'L'+b.x+' '+b.y,'#edffff',7)
  }
  const line=(v:number,y:number,end:number)=>{
    const x=(h:number)=>v+board.slope*(h-280)
    return 'M'+x(y)+' '+y+'L'+x(end)+' '+end
  }
  const blade=line(value,0,560)
  add(blade,ink,17)
  add(blade,gold,8)
  if(!done){
    // Split grip leaves the actual division visible beneath the thumb.
    const x=clamp(value,42,958)
    for(const direction of [-1,1]){
      const arrow='M'+(x+direction*24)+' 268L'+(x+direction*36)+' 280L'+(x+direction*24)+' 292'
      add(arrow,ink,14)
      add(arrow,gold,7)
    }
  }else{
    for(let y=6;y<560*progress;y+=42){
      const dash=line(optimal,y,Math.min(560,y+22))
      add(dash,ink,13)
      add(dash,white,7)
    }
  }
  return Platform.OS==='web'?
    <svg width={width} height={width*.56} viewBox="0 0 1000 560" aria-hidden="true" focusable="false">
      {paths.map(({d,w,color},i)=><path key={i} d={d} stroke={w?color:'none'} strokeWidth={w}
        fill={w?'none':color} strokeLinejoin="round" strokeLinecap="round"/>)}
    </svg>:
    <Canvas style={{width,height:width*.56}} pointerEvents="none">
      {paths.map(({d,w,color},i)=><Path key={i} path={d} transform={[{scale:width/1000}]} color={color}
        style={w?'stroke':'fill'} strokeWidth={w} strokeCap="round" strokeJoin="round"/>)}
    </Canvas>
}

// Keep provisional samples separate from the committed move. A system cancel,
// second finger or relayout discards the preview without changing the last mark.
function usePlacement(width:number,board:HalfRound,enabled:boolean,commit:(m:number)=>void){
  const ref=useRef<React.ComponentRef<typeof View>>(null)
  const active=useRef<number|null>(null)
  const [preview,show]=useState<number>()
  function cancel(){
    active.current=null
    show(undefined)
  }
  useLayoutEffect(cancel,[width,enabled])
  useEffect(()=>{
    const app=AppState.addEventListener('change',s=>{if(s!=='active')cancel()})
    if(Platform.OS!=='web')return ()=>app.remove()
    const el=ref.current as unknown as HTMLElement|null
    const lost=(e:globalThis.PointerEvent)=>{if(active.current===e.pointerId)cancel()}
    el?.addEventListener('lostpointercapture',lost)
    window.addEventListener('blur',cancel)
    window.addEventListener('resize',cancel)
    document.addEventListener('visibilitychange',cancel)
    return ()=>{
      app.remove()
      el?.removeEventListener('lostpointercapture',lost)
      window.removeEventListener('blur',cancel)
      window.removeEventListener('resize',cancel)
      document.removeEventListener('visibilitychange',cancel)
    }
  },[width>0])
  function sample(id:number,x:number,y:number,phase:'start'|'move'|'end'){
    if(phase==='start'){
      if(active.current!==null){cancel();return}
      active.current=id
    }
    if(active.current!==id)return
    if(!enabled||!width||!Number.isFinite(x+y)){cancel();return}
    const next=clamp(Math.round(cutPosition(board.slope,{x:x*1000/width,y:y*1000/width})),0,1000)
    if(phase==='end'){
      cancel()
      commit(next)
    }else show(next)
  }
  function pointer(e:PointerEvent,phase:'start'|'move'|'end'){
    const p=e.nativeEvent
    if(phase==='start'&&p.button!==0)return
    if(phase!=='start'&&active.current!==p.pointerId)return
    const el=e.currentTarget as unknown as HTMLElement
    const r=el.getBoundingClientRect()
    if(!r.width||!r.height){cancel();return}
    if(phase==='start')el.setPointerCapture?.(p.pointerId)
    sample(p.pointerId,(p.clientX-r.left)*width/r.width,(p.clientY-r.top)*width*.56/r.height,phase)
  }
  const events=!enabled?{}:Platform.OS==='web'?{
    onPointerDown:(e:PointerEvent)=>pointer(e,'start'),
    onPointerMove:(e:PointerEvent)=>pointer(e,'move'),
    onPointerUp:(e:PointerEvent)=>pointer(e,'end'),
    onPointerCancel:(e:PointerEvent)=>{if(active.current===e.nativeEvent.pointerId)cancel()},
  }:{
    onStartShouldSetResponder:()=>true,
    onResponderGrant:({nativeEvent:p}:GestureResponderEvent)=>sample(p.identifier,p.locationX,p.locationY,'start'),
    onResponderStart:({nativeEvent:p}:GestureResponderEvent)=>{if(p.touches.length>1)cancel()},
    onResponderMove:({nativeEvent:p}:GestureResponderEvent)=>{
      if(p.touches.length>1)cancel()
      else sample(p.identifier,p.locationX,p.locationY,'move')
    },
    onResponderRelease:({nativeEvent:p}:GestureResponderEvent)=>{
      if(p.identifier===active.current)sample(p.identifier,p.locationX,p.locationY,'end')
      else cancel()
    },
    onResponderTerminate:cancel,
  }
  return {ref,events,preview,active}
}

export function HalfTrial(props:Props){
  return <Round key={props.seed} {...props}/>
}
function Round({seed,locale,move,submit,calm}:Props){
  const board=useMemo(()=>halfRound(seed),[seed])
  const [area,resize]=useState({width:0,height:0})
  const [mark,place]=useState<number>()
  const sent=useRef(false)
  const done=move!==undefined
  const still=useScreen().reduced||calm
  const side=area.width>=480&&area.height<380
  const panel=side?Math.min(290,Math.max(226,area.width*.41)):Math.min(410,area.width-16)
  const width=Math.floor(Math.min(740,area.width-(side?panel+24:16),
    (area.height-(side?12:done?144:194))/.56))
  const grip=usePlacement(width,board,!done,place)
  const value=readHalfMove(move)?.value??grip.preview??mark??board.start
  const optimal=done?halfAnswer(seed).value:undefined
  const c=words[locale]
  const share=done?halfCut(board,value).share:0
  const left=Math.round(1000*share)
  const pct=(n:number)=>(n/10).toFixed(1).replace('.',locale==='en'?'.':',')+'%'
  const nudge=(delta:number)=>{
    if(!done&&!sent.current&&grip.active.current===null)
      place(prev=>clamp((prev??board.start)+delta,0,1000))
  }
  function lock(){
    if(sent.current||done||mark===undefined||grip.active.current!==null)return
    sent.current=true
    submit({value:mark})
  }
  const button=(id:string,glyph:string,label:string,step:number)=>
    <Tap testID={'half-'+id} verbatim label={label} face="blue" style={{height:44,flex:1}}
      disabled={grip.preview!=null} onPress={()=>nudge(step)}>
      <T title verbatim size={20} color={white}>{glyph}</T>
    </Tap>
  return <View style={{flex:1,alignSelf:'stretch',alignItems:'center',justifyContent:'center',
    flexDirection:side?'row':'column',gap:side?8:15}}
    onLayout={({nativeEvent:{layout:{width,height}}})=>resize({width,height})}>
    {width>0&&<>
      <View testID="instinct-board" ref={grip.ref} collapsable={false}
        style={{width,height:width*.56,borderRadius:16,overflow:'hidden',backgroundColor:ink,
          ...(Platform.OS==='web'?{touchAction:'none',userSelect:'none'} as const:{})}}
        {...grip.events}>
        <LinearGradient pointerEvents="none" colors={['#194364','#102942','#0a1f37']} style={{flex:1}}>
          <Glass {...{board,width,value,optimal,still}}/>
        </LinearGradient>
      </View>
      <View style={{width:panel,gap:side?6:11}}>
        {done?<View testID="half-proof" accessibilityLiveRegion="polite" style={{gap:5}}>
          <T title verbatim size={side?18:22} color={white}>{'◀ '+pct(left)+'    '+pct(1000-left)+' ▶'}</T>
          <T verbatim size={15} color={mint}>{c[8]+'  '+pct(Math.abs(1000-2*left))}</T>
          <View style={{...row,justifyContent:'center',gap:10}}>
            <T verbatim size={14} color={gold}>{'━ '+c[6]}</T>
            <T verbatim size={14} color={white}>{'┄ '+c[7]}</T>
          </View>
        </View>:<>
          <T title verbatim size={side?16:19} color={white}>{c[0]}</T>
          <View style={{...row,gap:6}}>
            {button('back','≪',c[3],-40)}
            {button('minus','←',c[1],-2)}
            {button('plus','→',c[2],2)}
            {button('forward','≫',c[4],40)}
          </View>
          <Tap raised verbatim testID="instinct-submit" label={c[5]} disabled={mark===undefined||grip.preview!=null}
            style={{height:side?46:52}} onPress={lock}>
            <T title verbatim size={18} color={ink}>{c[5]}</T>
          </Tap>
        </>}
      </View>
    </>}
  </View>
}
