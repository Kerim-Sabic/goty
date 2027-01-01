import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {AppState,Platform,View,type GestureResponderEvent,type PointerEvent} from 'react-native'
import {Canvas,Path} from '@shopify/react-native-skia'
import {LinearGradient} from 'expo-linear-gradient'
import {T,Tap,row,ink,useScreen} from './ui'
import {clamp,type Locale} from '../packages/game-core/common'
import {
  spatialBoard,spatialStart,spatialStep,spatialTarget,spatialError,landingY,flightPoint,projectSplit,splitPoint,
  type SpatialKind,type SpatialPoint as Point,type SpatialMove,type SpatialBoard
} from '../packages/game-core/spatialTrial'

type Props={kind:SpatialKind,seed:number,locale:Locale,move?:unknown,submit:(move:unknown)=>void,calm:boolean}
const en={
  count:'How many glints?',landing:'Mark where the ball lands',center:'Mark the balance point',
  split:'from the gold end',watch:'Watch',again:'Replay',lock:'Lock in',ready:'Ready?',
  yours:'Your mark',target:'Target',miss:'Off by',width:'of width',left:'Left',right:'Right',
  up:'Up',down:'Down',less:'Decrease',more:'Increase',seen:'Watch closely',coarse:'Large steps'
}
const words:Record<Locale,typeof en>={
  en,
  bs:{count:'Koliko iskri?',landing:'Gdje će lopta pasti?',center:'Označi težište',split:'od zlatnog kraja',coarse:'Veliki koraci',
    watch:'Pogledaj',again:'Ponovi',lock:'Potvrdi',ready:'Spremni?',yours:'Tvoja tačka',target:'Cilj',
    miss:'Greška',width:'širine',left:'Lijevo',right:'Desno',up:'Gore',down:'Dolje',less:'Smanji',more:'Povećaj',seen:'Prati pažljivo'},
  hr:{count:'Koliko iskri?',landing:'Gdje će lopta pasti?',center:'Označi težište',split:'od zlatnog kraja',coarse:'Veliki koraci',
    watch:'Pogledaj',again:'Ponovi',lock:'Potvrdi',ready:'Spremni?',yours:'Tvoja točka',target:'Cilj',
    miss:'Pogreška',width:'širine',left:'Lijevo',right:'Desno',up:'Gore',down:'Dolje',less:'Smanji',more:'Povećaj',seen:'Prati pozorno'},
  sr:{count:'Колико искри?',landing:'Где ће лопта пасти?',center:'Означи тежиште',split:'од златног краја',coarse:'Велики кораци',
    watch:'Погледај',again:'Понови',lock:'Потврди',ready:'Спремни?',yours:'Твоја тачка',target:'Циљ',
    miss:'Грешка',width:'ширине',left:'Лево',right:'Десно',up:'Горе',down:'Доле',less:'Смањи',more:'Повећај',seen:'Прати пажљиво'}
}
const sun='#ffd265',ice='#65ffe0',snow='#f6fbff',dark='#091b33'
const at=(x:number,y:number)=>({x,y})
const path=(pts:Point[])=>'M '+pts.map(p=>p.x+' '+p.y).join(' L ')
const pos=(b:SpatialBoard,m:SpatialMove):Point=>{
  if('x' in m)return m
  return b.kind==='split'?splitPoint(b,m.value):at(m.value,landingY)
}
type Art={b:SpatialBoard,width:number,mark?:SpatialMove,answer?:SpatialMove,phase:number,calm:boolean}
function Instrument({b,width,mark,answer,phase,calm}:Art){
  const shapes:{d:string,color:string,w:number}[]=[]
  const add=(d:string,color:string,w=0)=>shapes.push({d,color,w})
  const line=(points:Point[],color:string,w:number)=>add(path(points),color,w)
  const circle=({x,y}:Point,r:number,color:string,w=0)=>{
    const a=' A '+r+' '+r+' 0 1 0 '
    add('M '+(x-r)+' '+y+a+(x+r)+' '+y+a+(x-r)+' '+y+' Z',color,w)
  }
  const star=({x,y}:Point,r:number,c:string)=>{
    circle(at(x,y),r+4,c+'21')
    add(path(Array.from({length:8},(_,i)=>{
      const a=i*Math.PI/4,d=i%2?r*.41:r
      return at(x+d*Math.cos(a),y+d*Math.sin(a))
    }))+' Z',c)
    circle(at(x,y),r*.22,snow)
  }
  if(b.kind==='count'){
    if(answer){
      // Retally the same number in rows of five, with any remainder on the last row.
      const rows=Math.ceil(b.stars.length/5)
      b.stars.forEach((_,i)=>star(at(244+128*(i%5),250+91*(Math.floor(i/5)-(rows-1)/2)),32,
        Math.floor(i/5)%2?ice:sun))
    }else if(phase>=0)b.stars.forEach(p=>star(p,26,sun))
  }
  if(b.kind==='center'){
    if(b.outline.length){
      const d=path(b.outline)+' Z'
      add(d,'#1e6187')
      add(d,'#9cddff',7)
    }else{
      circle(b.origin,b.radius,'#1e6187')
      circle(b.origin,b.radius,'#9cddff',7)
    }
  }
  if(b.kind==='split'){
    line([b.start,b.end],'#071a30',30)
    line([b.start,b.end],'#85d8ff',14)
    line([b.start,b.end],snow,5)
    circle(b.end,21,'#24516e')
    circle(b.end,21,snow,6)
    circle(b.start,33,'#885022')
    circle(b.start,29,sun)
    star(b.start,19,'#cf761e')
    if(answer)for(let i=1;i<b.den;i++)circle(splitPoint(b,1000*i/b.den),9,dark)
  }
  if(b.kind==='landing'){
    line([at(0,452),at(1000,452)],'#87c8ee',7)
    for(let i=0;i<=20;i++)line([at(i*50,463),at(i*50,475)],'#5288aa',4)
    const ball=(p:Point)=>{
      circle(p,24,'#b94a18')
      circle(at(p.x,p.y-3),21,sun)
      circle(at(p.x-6,p.y-10),7,snow)
    }
    if(answer){
      const arc=(from:number,to:number,col:string)=>line(Array.from({length:31},(_,i)=>
        flightPoint(b,b.time*(from+(to-from)*i/30))),col,6)
      if(mark&&'value' in mark){
        // Show the predicted flight with identical hang time and vertical motion.
        const prediction={...b,vx:(mark.value-b.start.x)/b.time}
        for(let i=1;i<18;i++)circle(flightPoint(prediction,b.time*i/18),5,sun)
      }
      arc(0,b.visible,snow)
      arc(b.visible,1,ice)
      ball(b.start)
      circle(flightPoint(b,b.visible*b.time),11,snow)
    }else if(phase>=0){
      const t=phase*b.visible*b.time
      const n=calm?7:5
      for(let i=0;i<n;i++)circle(flightPoint(b,t*(calm?i/n:.62+.38*i/n)),5+i*1.5,'#ffc356')
      ball(flightPoint(b,t))
    }else{
      circle(b.start,22,'#a2cded',5)
      circle(b.start,6,snow)
    }
  }
  if(mark&&b.kind!=='count'){
    const a=pos(b,mark)
    if(answer){
      const p=pos(b,answer)
      line([a,p],snow,4)
      circle(p,22,dark)
      circle(p,18,ice)
      circle(p,6,dark)
    }
    circle(a,32,dark,12)
    circle(a,32,sun,7)
    if(!answer)circle(a,6,snow)
    for(const [dx,dy] of [[1,0],[-1,0],[0,-1],[0,1]])
      line([at(a.x+24*dx,a.y+24*dy),at(a.x+42*dx,a.y+42*dy)],sun,6)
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

function Readout({b,guess,target,locale}:{b:SpatialBoard,guess:SpatialMove,target:SpatialMove,locale:Locale}){
  const w=words[locale]
  const pct=(x:number)=>(Math.round(x)/10+'').replace('.',locale==='en'?'.':',')+'%'
  const label=(m:SpatialMove)=>'x' in m?pct(m.x)+' × '+pct(m.y*2):b.kind==='count'?String(m.value):pct(m.value)
  const delta=spatialError(guess,target)
  const error=b.kind==='count'?String(delta):pct(delta)+(b.kind==='split'?'':' '+w.width)
  return <View testID="spatial-readout" accessibilityLiveRegion="polite" style={{gap:4}}>
    <T verbatim size={15} color={sun}>{w.yours+'  '+label(guess)}</T>
    <T verbatim size={15} color={ice}>{w.target+'  '+label(target)}</T>
    <T verbatim size={16} title color={snow}>{w.miss+'  '+error}</T>
  </View>
}

export function SpatialTrial(props:Props){
  return <Round key={props.kind+'-'+props.seed} {...props}/>
}

// Keep provisional samples separate from the committed move. A system cancel,
// second finger or relayout discards the preview without changing the last mark.
function usePlacement(width:number,board:SpatialBoard,enabled:boolean,commit:(m:SpatialMove)=>void){
  const ref=useRef<React.ComponentRef<typeof View>>(null)
  const active=useRef<number|null>(null)
  const [preview,show]=useState<SpatialMove>()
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
    const p=at(clamp(Math.round(x*1000/width),0,1000),clamp(Math.round(y*1000/width),0,500))
    const next=board.kind==='center'?p:{value:board.kind==='split'?projectSplit(board,p):p.x}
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
    sample(p.pointerId,(p.clientX-r.left)*width/r.width,(p.clientY-r.top)*width/(2*r.height),phase)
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

function Round({kind,seed,locale,move,submit,calm}:Props){
  const b=useMemo(()=>spatialBoard(kind,seed),[kind,seed])
  const w=words[locale]
  const still=useScreen().reduced||calm
  const [area,setArea]=useState({width:0,height:0})
  const [mark,setMark]=useState<SpatialMove|undefined>(kind==='count'?{value:1}:undefined)
  const [play,setPlay]=useState(0)
  const [phase,setPhase]=useState(-1)
  const sent=useRef(false)
  const done=move!==undefined
  const timed=kind==='count'||kind==='landing'
  const playing=phase>=0&&!done
  const ready=!timed||play>0
  const side=area.width>=480&&area.height<355
  const panel=side?Math.min(286,Math.max(kind==='center'?240:222,area.width*.39)):Math.min(400,area.width-16)
  const available=side?area.width-panel-24:area.width-16
  const width=Math.max(0,Math.floor(Math.min(available,2*(area.height-(side?12:done?125:192)),700)/2)*2)
  const prompt=b.kind==='split'?b.num+'/'+b.den+' '+w.split:w[kind]
  const canEdit=ready&&!playing&&!done
  const placement=usePlacement(width,b,canEdit&&kind!=='count',setMark)
  const [coarse,setCoarse]=useState(false)
  const start=useMemo(()=>spatialStart(b,seed),[b,seed])
  const guess=done?move as SpatialMove:placement.preview??mark??(kind==='split'?start:undefined)
  const target=done?spatialTarget(b):undefined

  function replay(){
    if(!timed||playing||done||placement.active.current!==null)return
    setPhase(still?1:0)
    setPlay(x=>x+1)
  }
  useEffect(()=>{
    if(!play||done)return
    if(b.kind==='count'||still){
      const id=setTimeout(()=>setPhase(-1),still?2300:1200)
      return ()=>clearTimeout(id)
    }
    if(b.kind!=='landing')return
    const duration=b.time*b.visible*1000
    let id:number,first:number|undefined
    const tick=(now:number)=>{
      first??=now
      const elapsed=now-first
      if(elapsed>duration)setPhase(-1)
      else{setPhase(elapsed/duration);id=requestAnimationFrame(tick)}
    }
    id=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[play,b,done,still])
  const count=kind==='count'
  function nudge(delta:number,vertical=false){
    if(!canEdit||placement.active.current!==null)return
    setMark(prev=>{
      const p=prev??start
      if('x' in p)return at(clamp(p.x+(vertical?0:delta),0,1000),clamp(p.y+(vertical?delta:0),0,500))
      return {value:clamp(p.value+delta,count?1:0,count?30:1000)}
    })
  }
  const position=mark&&!count?(('value' in mark?mark.value:mark.x)/10+'%'+
    ('y' in mark?' × '+mark.y/5+'%':'')).replace(/\./g,locale==='en'?'.':','):''
  const button=(id:string,sign:string,label:string,step:number,vertical=false)=>
    <Tap testID={'spatial-'+id} key={id} face="blue" verbatim label={position&&kind!=='split'?label+' '+position:label} disabled={!canEdit}
      onPress={()=>nudge(step,vertical)} style={{height:44,flex:1}}>
      <T verbatim title size={19} color={snow}>{sign}</T>
    </Tap>
  const step=spatialStep(b,seed)*(coarse?10:1)
  const answer=mark&&'value' in mark?mark.value:1
  const status=playing?w.seen:count&&ready?prompt+'  '+answer:prompt
  const lock=()=>{
    if(!mark||!canEdit||sent.current||placement.active.current!==null)return
    sent.current=true
    submit(mark)
  }
  return <View style={{flex:1,alignItems:'center',justifyContent:'center',gap:side?8:16,flexDirection:side?'row':'column'}}
    onLayout={({nativeEvent:{layout:{width,height}}})=>setArea({width,height})}>
    {width>0&&<>
      <View ref={placement.ref} collapsable={false} testID="instinct-board"
        style={{width,height:width/2,borderRadius:16,overflow:'hidden',backgroundColor:'#103353',
          ...(Platform.OS==='web'?{touchAction:'none',userSelect:'none'} as const:{})}}
        {...(!ready&&!done?{onStartShouldSetResponder:()=>true,onResponderGrant:replay}:placement.events)}>
        <LinearGradient pointerEvents="none" colors={['#184566','#102e51','#102445']} style={{flex:1}}>
          <Instrument width={width} b={b} mark={playing?undefined:guess} answer={target} phase={phase} calm={still}/>
          {timed&&!done&&!playing&&(!ready||count)&&
            <View style={{position:'absolute',top:0,left:0,width,height:width/2,alignItems:'center',justifyContent:'center'}}>
              <T verbatim title size={ready?46:23} color={ready?sun:snow}>{ready?String(answer):w.ready}</T>
            </View>}
        </LinearGradient>
      </View>
      <View style={{width:panel,gap:side?5:10}}>
        {done&&target&&guess?<Readout b={b} target={target} guess={guess} locale={locale}/>:<>
          <View testID="spatial-readout" accessibilityLiveRegion="polite">
            <T verbatim title size={side?16:19} color={snow}>{status}</T>
          </View>
          <View style={{...row,gap:5}}>
            {kind!=='center'&&button('back',count?'−5':'≪',count?w.less+' 5':w.left+' ×10',-step*(count?5:10))}
            {button('minus',count?'−':'←',count?w.less:w.left,-step)}
            {kind==='center'&&button('up','↑',w.up,-step,true)}
            {kind==='center'&&<Tap testID="spatial-step" face="blue" verbatim selected={coarse}
              label={w.coarse+' ×10'} onPress={()=>setCoarse(v=>!v)} style={{height:44,flex:1}}>
              <T verbatim title size={15} color={coarse?sun:snow}>{coarse?'×10':'×1'}</T>
            </Tap>}
            {kind==='center'&&button('down','↓',w.down,step,true)}
            {button('plus',count?'+':'→',count?w.more:w.right,step)}
            {kind!=='center'&&button('forward',count?'+5':'≫',count?w.more+' 5':w.right+' ×10',step*(count?5:10))}
          </View>
          <View style={{...row,gap:6}}>
            {timed&&<Tap testID="spatial-replay" face="blue" verbatim label={ready?w.again:w.watch}
              disabled={playing} onPress={replay} style={{flex:1,height:side?46:52}}>
              <T verbatim title size={16} color={snow}>{ready?w.again:w.watch}</T>
            </Tap>}
            <Tap testID="instinct-submit" raised verbatim label={w.lock} disabled={!canEdit||!mark||!!placement.preview}
              onPress={lock} style={{flex:1,height:side?46:52}}>
              <T verbatim title size={17} color={ink}>{w.lock}</T>
            </Tap>
          </View>
        </>}
      </View>
    </>}
  </View>
}
