import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {AppState,Platform,View,type GestureResponderEvent,type PointerEvent} from 'react-native'
import {Canvas,Path} from '@shopify/react-native-skia'
import {LinearGradient} from 'expo-linear-gradient'
import {clamp,type Locale} from '../packages/game-core/common'
import {circleRound,circleMove,circleMetrics,type CircleMove,type CirclePoint as Point} from '../packages/game-core/circleTrial'
import {T,Tap,row,useScreen} from './ui'
import {useTimeline} from './Motion'

type Props={seed:number,locale:Locale,move?:unknown,submit:(move:unknown)=>void,calm:boolean}
const copy={
  en:{
    draw:'Circle the dot through the gold diamond.',
    taps:'Use 16+ points through gold. Close the loop.',
    keys:'Arrows move · Shift for big steps · Enter places a point',
    points:'Points',pen:'Freehand',place:'Place',undo:'Undo',reset:'Reset',lock:'Lock in',
    shape:'Shape',loop:'Loop',size:'Size',center:'Center',gold:'Diamond',cursor:'Cursor',
    left:'Left',right:'Right',up:'Up',down:'Down',goal:'Target',yours:'Your line',
  },
  bs:{
    draw:'Nacrtaj krug oko tačke kroz zlatni romb.',
    taps:'Zatvori krug kroz romb sa 16 ili više tačaka.',
    keys:'Strelice pomjeraju · Shift za veći korak · Enter dodaje tačku',
    points:'Tačke',pen:'Rukom',place:'Dodaj',undo:'Poništi',reset:'Obriši',lock:'Potvrdi',
    shape:'Oblik',loop:'Spoj',size:'Veličina',center:'Centar',gold:'Romb',cursor:'Pokazivač',
    left:'Lijevo',right:'Desno',up:'Gore',down:'Dolje',goal:'Cilj',yours:'Tvoja linija',
  },
  hr:{
    draw:'Nacrtaj krug oko točke kroz zlatni romb.',
    taps:'Zatvori krug kroz romb sa 16 ili više točaka.',
    keys:'Strelice pomiču · Shift za veći korak · Enter dodaje točku',
    points:'Točke',pen:'Rukom',place:'Dodaj',undo:'Poništi',reset:'Obriši',lock:'Potvrdi',
    shape:'Oblik',loop:'Spoj',size:'Veličina',center:'Središte',gold:'Romb',cursor:'Pokazivač',
    left:'Lijevo',right:'Desno',up:'Gore',down:'Dolje',goal:'Cilj',yours:'Tvoja crta',
  },
  sr:{
    draw:'Нацртај круг око тачке кроз златни ромб.',
    taps:'Затвори круг кроз ромб са 16 или више тачака.',
    keys:'Стрелице померају · Шифт за већи корак · Ентер додаје тачку',
    points:'Тачке',pen:'Руком',place:'Додај',undo:'Поништи',reset:'Обриши',lock:'Потврди',
    shape:'Облик',loop:'Спој',size:'Величина',center:'Центар',gold:'Ромб',cursor:'Показивач',
    left:'Лево',right:'Десно',up:'Горе',down:'Доле',goal:'Циљ',yours:'Твоја линија',
  },
}
const advice={
  en:{match:'Right on target!',round:'Keep the curve even.',close:'Join the two ends.',loop:'Go around the dot once.',
    center:'Keep the dot in the middle.',grow:'Draw a larger circle.',shrink:'Draw a smaller circle.',smooth:'Trace one smooth line.'},
  bs:{match:'Tačno u metu!',round:'Ujednači lukove.',close:'Spoji krajeve.',loop:'Obiđi tačku jednom.',
    center:'Neka tačka bude u sredini.',grow:'Nacrtaj veći krug.',shrink:'Nacrtaj manji krug.',smooth:'Povuci jedan gladak potez.'},
  hr:{match:'Točno u metu!',round:'Ujednači lukove.',close:'Spoji krajeve.',loop:'Obiđi točku jednom.',
    center:'Neka točka bude u sredini.',grow:'Nacrtaj veći krug.',shrink:'Nacrtaj manji krug.',smooth:'Povuci jedan gladak potez.'},
  sr:{match:'Тачно у мету!',round:'Уједначи лукове.',close:'Споји крајеве.',loop:'Обиђи тачку једном.',
    center:'Нека тачка буде у средини.',grow:'Нацртај већи круг.',shrink:'Нацртај мањи круг.',smooth:'Повуци један гладак потез.'},
}
const web=Platform.OS==='web'
const ink='#06172f',ivory='#fff8dc',aqua='#77ffe5',gold='#ffd158'
const xy=(p:Point)=>p.x+' '+p.y
const disc=({x,y}:Point,r:number)=>{
  const arc='a'+r+' '+r+' 0 1 0 '
  return 'M'+(x-r)+' '+y+arc+2*r+' 0'+arc+(-2*r)+' 0Z'
}
const diamond=({x,y}:Point,r:number)=>'M'+x+' '+(y-r)+'l'+r+' '+r+' -'+r+' '+r+' -'+r+' -'+r+'Z'
type Board=ReturnType<typeof circleRound>
type Art={board:Board,width:number,path:Point[],points:boolean,cursor?:Point,done:boolean,still:boolean}
function Drawing({board,width,path,points,cursor,done,still}:Art){
  const {center,radius,marker}=board
  const t=useTimeline(300,done&&!still,false,30)
  const paths:{d:string,color:string,w:number}[]=[]
  const add=(d:string,color:string,w=0)=>paths.push({d,color,w})
  // Keep line weight legible when the action bar reduces the square.
  const u=Math.max(1,230/width)
  add('M38 90V38H90 M910 38H962V90 M38 910V962H90 M910 962H962V910','#51839c',5)
  if(path.length>1){
    const d='M'+path.map(xy).join('L')
    add(d,ink,23*u)
    add(d,ivory,12*u)
  }
  if(done){
    const count=36
    const end=still?count:Math.ceil(count*(1-(1-t)**3))
    const at=(i:number)=>{
      const a=2*Math.PI*i/count+Math.atan2(marker.y-center.y,marker.x-center.x)
      return xy({x:center.x+radius*Math.cos(a),y:center.y+radius*Math.sin(a)})
    }
    let d=''
    for(let i=0;i<end;i++)d+='M'+at(i)+'A'+radius+' '+radius+' 0 0 1 '+at(i+.56)
    if(d){add(d,ink,16*u);add(d,aqua,8*u)}
  }
  if(points&&!done&&path.length){
    add(path.map(p=>disc(p,9*u)).join(''),'#99fcff')
    add(disc(path[0],15*u),aqua,6*u)
  }
  if(path.length&&!done)add(disc(path[path.length-1],10*u),ivory)
  add(disc(center,26*u),ink)
  add(disc(center,16*u),aqua)
  add(disc(center,7*u),ivory)
  add(diamond(marker,29*u),ink)
  add(diamond(marker,22*u),gold)
  add(diamond(marker,10*u),'#a2500f')
  if(cursor){
    const {x,y}=cursor,r=32*u
    const d='M'+(x-r)+' '+y+'h'+2*r+'M'+x+' '+(y-r)+'v'+2*r
    add(d,ink,14*u)
    add(d,ivory,6*u)
  }
  return web?
    <svg width={width} height={width} viewBox="0 0 1000 1000" aria-hidden="true" focusable="false">
      {paths.map(({d,w,color},i)=><path key={i} d={d} stroke={w?color:'none'} strokeWidth={w}
        fill={w?'none':color} strokeLinejoin="round" strokeLinecap="round"/>)}
    </svg>:
    <Canvas style={{width,height:width}} pointerEvents="none">
      {paths.map(({d,w,color},i)=><Path key={i} path={d} transform={[{scale:width/1000}]} color={color}
        style={w?'stroke':'fill'} strokeWidth={w} strokeCap="round" strokeJoin="round"/>)}
    </Canvas>
}

type Key=Partial<Pick<KeyboardEvent,'key'|'altKey'|'ctrlKey'|'metaKey'|'shiftKey'|'isComposing'|'repeat'>> &
  {preventDefault:()=>void,stopPropagation:()=>void}

// A stroke is provisional until release. Cancellation never mutates the saved ink.
function useInk(width:number,enabled:boolean,points:boolean,commit:(stroke:Point[])=>void){
  const ref=useRef<React.ComponentRef<typeof View>>(null)
  const active=useRef<number|null>(null)
  const [preview,show]=useState<Point[]>()
  function cancel(){
    active.current=null
    show(undefined)
  }
  useLayoutEffect(cancel,[width,enabled,points])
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

  const raw=useRef<Point[]>([])
  function sample(id:number,x:number,y:number,phase:'start'|'move'|'end'|'batch'){
    if(phase==='start'){
      if(active.current!==null){cancel();return}
      active.current=id
      raw.current=[]
    }
    if(active.current!==id)return
    if(!enabled||!width||!Number.isFinite(x+y)){cancel();return}
    const p={x:clamp(x*1000/width,0,1000),y:clamp(y*1000/width,0,1000)}
    if(points)raw.current=[p]
    else{
      const a=raw.current,last=a[a.length-1]
      if(!last||last.x!==p.x||last.y!==p.y)a.push(p)
      // Bound exceptionally long gestures without dropping the release.
      if(a.length>=1025)raw.current=a.filter((_,i)=>i%2===0)
    }
    if(phase==='end'){
      cancel()
      commit(raw.current)
    }else if(phase!=='batch')show(raw.current.slice())
  }
  function pointer(e:PointerEvent,phase:'start'|'move'|'end'){
    const p=e.nativeEvent
    if(phase==='start'&&p.button!==0)return
    if(phase!=='start'&&active.current!==p.pointerId)return
    const el=e.currentTarget as unknown as HTMLElement
    const r=el.getBoundingClientRect()
    if(!r.width||!r.height){cancel();return}
    if(phase==='start'){
      if(active.current!==null||p.isPrimary===false){cancel();return}
      el.setPointerCapture?.(p.pointerId)
    }
    if(phase==='move'&&!points){
      const native=p as unknown as globalThis.PointerEvent
      for(const q of native.getCoalescedEvents?.()??[])
        sample(p.pointerId,(q.clientX-r.left)*width/r.width,(q.clientY-r.top)*width/r.height,'batch')
    }
    sample(p.pointerId,(p.clientX-r.left)*width/r.width,(p.clientY-r.top)*width/r.height,phase)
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
  return {ref,events,preview,active,cancel}
}


export function CircleTrial(props:Props){
  return <Round key={props.seed} {...props}/>
}
function Round({seed,locale,move,submit,calm}:Props){
  const board=useMemo(()=>circleRound(seed),[seed])
  const metrics=useMemo(()=>circleMetrics(seed,move),[seed,move])
  const [area,resize]=useState({width:0,height:0})
  const [points,setPoints]=useState(false)
  const [keyboard,setKeyboard]=useState(false)
  const [cursor,setCursor]=useState({x:500,y:500})
  const [pen,setPen]=useState<Point[]>([])
  const [dots,setDots]=useState<Point[]>([])
  const saved=points?dots:pen
  const candidate=useMemo(()=>circleMove(saved),[saved])
  const sent=useRef(false)
  const done=move!==undefined
  const still=useScreen().reduced||calm
  const side=area.width>=480&&area.height<410
  const panel=side?Math.min(350,Math.max(270,area.width*.56)):Math.min(420,area.width-16)
  const width=Math.floor(Math.min(640,area.width-(side?panel+24:16),
    area.height-(side?8:done?128:184)))
  const c=copy[locale]
  const grip=useInk(width,!done,points,stroke=>{
    if(sent.current)return
    setKeyboard(false)
    if(points){
      setCursor(stroke[0])
      append(stroke[0])
    }else{
      const valid=circleMove(stroke)
      if(valid)setPen(valid.path)
    }
  })
  useEffect(()=>{
    if(web&&points&&!done)(grip.ref.current as unknown as HTMLElement)?.focus?.()
  },[points,done])
  const busy=grip.preview!==undefined
  const path=done?(metrics?(move as CircleMove).path:[]):grip.preview?
    (points?[...dots,...grip.preview]:grip.preview):saved
  function append(p:Point){
    setDots(prev=>{
      const last=prev[prev.length-1]
      return prev.length>=128||(last&&Math.round(last.x)===Math.round(p.x)&&Math.round(last.y)===Math.round(p.y))
        ?prev:[...prev,p]
    })
  }
  function act(key:string,step=10){
    if(sent.current||done||!points||grip.active.current!==null)return
    if(key==='place')append(cursor)
    else if(key==='undo')setDots(prev=>prev.slice(0,-1))
    else{
      setKeyboard(true)
      setCursor(p=>({
        x:clamp(p.x+(key==='right'?step:key==='left'?-step:0),0,1000),
        y:clamp(p.y+(key==='down'?step:key==='up'?-step:0),0,1000),
      }))
    }
  }
  function keydown(e:Key){
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    const keys:Record<string,string>={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',
      Enter:'place',' ':'place',Backspace:'undo',Escape:'cancel'}
    const action=keys[e.key??'']
    if(!action)return
    e.preventDefault()
    e.stopPropagation()
    if(action==='cancel')grip.cancel()
    else if(!e.repeat||action!=='place')act(action,e.shiftKey?50:10)
  }
  function lock(){
    if(sent.current||done||!candidate||grip.active.current!==null)return
    sent.current=true
    submit(candidate)
  }
  const pos=(p:Point)=>Math.round(p.x)+', '+Math.round(p.y)
  const accessible=points&&!done?{
    accessible:true,
    accessibilityLabel:c.center+' '+pos(board.center)+'. '+c.gold+' '+pos(board.marker)+'. '+c.cursor+' '+pos(cursor),
    ...(web?{tabIndex:0 as const,onKeyDownCapture:keydown,
      onFocus:()=>setKeyboard(!!(grip.ref.current as unknown as HTMLElement)?.matches?.(':focus-visible')),
      onBlur:()=>setKeyboard(false),accessibilityHint:c.keys}:{
      accessibilityActions:(['left','right','up','down','place','undo'] as const).map(name=>({name,label:c[name]})),
      onAccessibilityAction:({nativeEvent}:{nativeEvent:{actionName:string}})=>act(nativeEvent.actionName,25),
    }),
  }:{}
  const button=(id:string,label:string,onPress:()=>void,disabled=false)=>
    <Tap testID={'circle-'+id} verbatim label={label} face="blue" style={{height:44,flex:1}}
      disabled={busy||disabled} onPress={onPress}>
      <T title verbatim size={15} color={ivory}>{label}</T>
    </Tap>
  const stat=(label:string,value:number)=>
    <View style={{flex:1,alignItems:'center'}}>
      <T title verbatim size={panel<355?17:19} color={ivory}>{(locale==='en'?String(value):String(value).replace('.',','))+'%'}</T>
      <T verbatim size={13} color={aqua}>{label}</T>
    </View>
  return <View style={{flex:1,alignSelf:'stretch',alignItems:'center',justifyContent:'center',
    flexDirection:side?'row':'column',gap:side?8:12}}
    onLayout={({nativeEvent:{layout:{width,height}}})=>{
      if(width!==area.width||height!==area.height){grip.cancel();resize({width,height})}
    }}>
    {width>0&&<>
      <View testID="instinct-board" ref={grip.ref} collapsable={false}
        style={{width,height:width,overflow:'hidden',backgroundColor:ink,
          ...(web?{touchAction:'none',userSelect:'none'} as const:{})}}
        {...accessible} {...grip.events}>
        <LinearGradient pointerEvents="none" colors={['#194364','#102942','#0a1f37']} style={{flex:1}}>
          <Drawing {...{board,width,path,points,done,still}} cursor={points&&!done&&!busy?cursor:undefined}/>
        </LinearGradient>
      </View>
      <View style={{width:panel,gap:side?6:10}}>
        {done?metrics&&<View testID="circle-proof" accessibilityLiveRegion="polite" style={{gap:8}}>
          <View style={{...row,justifyContent:'center',gap:16}}>
            <T verbatim size={15} color={ivory}>{'━ '+c.yours}</T>
            <T verbatim size={15} color={aqua}>{'┄ '+c.goal}</T>
          </View>
          <View style={row}>
            {stat(c.shape,metrics.grades.shape)}
            {stat(c.center,metrics.grades.center)}
            {stat(c.size,metrics.grades.size)}
            {stat(c.loop,metrics.grades.loop)}
          </View>
          <T testID="circle-tip" verbatim color={gold} size={15} style={{textAlign:'center'}}>{advice[locale][metrics.tip]}</T>
        </View>:<>
          <T title verbatim size={points?15:17} color={ivory}>{points?(web&&keyboard?c.keys:c.taps):c.draw}</T>
          <View style={{...row,gap:6}}>
            {button('mode',points?c.pen:c.points,()=>{
              setPoints(!points)
              setKeyboard(false)
            })}
            {points&&button('undo',c.undo,()=>act('undo'),!dots.length)}
            {points&&button('place',c.place,()=>act('place'),dots.length>=128)}
          </View>
          <View style={{...row,gap:6}}>
            {button('reset',c.reset,()=>points?setDots([]):setPen([]),!saved.length)}
            <Tap raised verbatim testID="instinct-submit" label={c.lock} disabled={!candidate||busy}
              style={{height:46,flex:1.4}} onPress={lock}>
              <T title verbatim size={18} color={ink}>{c.lock}</T>
            </Tap>
          </View>
        </>}
      </View>
    </>}
  </View>
}
