import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {AppState,Platform,TextInput,View,type GestureResponderEvent,type PointerEvent} from 'react-native'
import {Canvas,Group,Path} from '@shopify/react-native-skia'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {
  angleAt,angleCorrection,angleRound,isAngle,parseAngleEstimate,turn,type AngleKind,
} from '../packages/game-core/angleTrial'
import {T,Tap,center,fill,ink,row,useScreen} from './ui'
import {useTimeline} from './Motion'

type Props={
  kind:AngleKind,seed:number,locale:Locale,move?:unknown,
  submit:(move:unknown)=>void,calm:boolean,guided?:boolean
}
type Round=ReturnType<typeof angleRound>
const web=Platform.OS==='web'
const ivory='#FFF9EB',mist='#BDD1E9',brass='#FFD15B',sea='#72F1D5',night='#091B33'
const copy={
  en:{
    create:'Drag clockwise from white.',read:'How many degrees in the mint arc?',
    copy:'Match the mint arc from the white hand.',mirror:'Reflect the diamond across the dashed line.',
    invalid:'Invalid angle',
    lock:'Lock in',input:'Your estimate in degrees',you:'Yours',target:'Target',exact:'Exact match',
    left:'Turn left',right:'Turn right',fine:'Fine adjustment',white:'White',gold:'Gold',mint:'Mint',axis:'Mirror',
    directions:['top','upper right','right','lower right','bottom','lower left','left','upper left'],
  },
  bs:{
    create:'Povuci udesno od bijele crte.',read:'Koliko stepeni ima zeleni luk?',
    invalid:'Neispravan ugao',
    copy:'Od bijele kazaljke kopiraj zeleni luk.',mirror:'Preslikaj romb preko isprekidane linije.',
    lock:'Potvrdi',input:'Procjena u stepenima',you:'Tvoj ugao',target:'Cilj',exact:'Tačno',
    left:'Ulijevo',right:'Udesno',fine:'Fino podešavanje',white:'Bijela',gold:'Zlatna',mint:'Zelena',axis:'Ogledalo',
    directions:['gore','gore desno','desno','dolje desno','dolje','dolje lijevo','lijevo','gore lijevo'],
  },
  hr:{
    create:'Povuci udesno od bijele crte.',read:'Koliko stupnjeva ima zeleni luk?',
    invalid:'Neispravan kut',
    copy:'Od bijele kazaljke kopiraj zeleni luk.',mirror:'Preslikaj romb preko isprekidane crte.',
    lock:'Potvrdi',input:'Procjena u stupnjevima',you:'Tvoj kut',target:'Cilj',exact:'Točno',
    left:'Ulijevo',right:'Udesno',fine:'Fino podešavanje',white:'Bijela',gold:'Zlatna',mint:'Zelena',axis:'Zrcalo',
    directions:['gore','gore desno','desno','dolje desno','dolje','dolje lijevo','lijevo','gore lijevo'],
  },
  sr:{
    create:'Од беле линије удесно.',read:'Колико степени има зелени лук?',
    invalid:'Неисправан угао',
    copy:'Од беле казаљке копирај зелени лук.',mirror:'Пресликај ромб преко испрекидане линије.',
    lock:'Потврди',input:'Процена у степенима',you:'Твој угао',target:'Циљ',exact:'Тачно',
    left:'Улево',right:'Удесно',fine:'Фино подешавање',white:'Бела',gold:'Златна',mint:'Зелена',axis:'Огледало',
    directions:['горе','горе десно','десно','доле десно','доле','доле лево','лево','горе лево'],
  },
}
const degrees=(value:number,locale:Locale)=>(locale==='en'?String(value):String(value).replace('.',','))+'°'

// A shared 300-unit drawing for the inline web dial and the native Skia canvas.
// Clockwise sweeps over 180° need the long arc, including just before zero.
function point(bearing:number,r:number,tangent=0){
  const a=bearing*Math.PI/180,s=Math.sin(a),c=Math.cos(a)
  return (150+r*s+tangent*c).toFixed(3)+' '+(150-r*c+tangent*s).toFixed(3)
}
function arc(start:number,span:number,r:number){
  return 'A'+r+' '+r+' 0 '+(Math.abs(span)>180?1:0)+' '+(span>0?1:0)+' '+point(start+span,r)
}
function disc(bearing:number,r:number,radius:number){
  const a='a'+radius+' '+radius+' 0 1 0 '
  return 'M'+point(bearing,r)+'m-'+radius+' 0'+a+2*radius+' 0'+a+(-2*radius)+' 0Z'
}
function diamond(bearing:number,r:number,n:number){
  return 'M'+point(bearing,r+n)+'L'+point(bearing,r,n)+'L'+point(bearing,r-n)+'L'+point(bearing,r,-n)+'Z'
}
type Paint={d:string,color:string,width?:number}
type FaceProps={
  size:number,base:number,value:number,reference?:boolean,mirror?:Round,
  answer?:number,progress?:number,held?:boolean
}
const Face=React.memo(function Face({size,base,value,reference,mirror,answer,progress=1,held}:FaceProps){
  const parts:Paint[]=[]
  const draw=(d:string,color:string,width?:number)=>parts.push({d,color,width})
  const ray=(a:number,r:number,color:string,width:number)=>draw('M150 150L'+point(a,r),color,width)
  const hand=base+value
  const end=base+(answer??value)
  const span=reference?(answer??value):value
  const showHand=!reference||answer!=null
  const small=size<170
  const weight=small?1.35:1
  draw(disc(0,0,143),'#9FCDE266',1.6)
  draw(disc(0,0,136),'#081932',4)
  draw(disc(0,0,133),'#98CBE743',1.6)
  draw(disc(0,0,94),'#96CAFF28',1.5)
  for(const a of [0,90,180,270])draw(diamond(a,123,a===0?5:3),'#8BA9CB')
  if(mirror){
    const {source,axis}=mirror
    let line=''
    for(let r=-125;r<125;r+=16)line+='M'+point(axis,r)+'L'+point(axis,r+7)
    draw(line,ivory,3*weight)
    ray(source,129,'#609AAE',3*weight)
    if(answer!=null)draw('M'+point(source,129)+'L'+point(end,129),'#83E7D58A',2*weight)
    draw(diamond(source,129,13*weight),night)
    draw(diamond(source,129,10*weight),sea,4*weight)
  }else{
    if(span){
      const middle=base+span*.54
      draw('M150 150L'+point(base,89)+arc(base,span,89)+'Z',reference?'#5AF4CE30':'#FFC2422B')
      draw('M'+point(base,87)+arc(base,span,87),reference?sea:brass,4*weight)
      if(span>24)draw('M'+point(middle,87,8*weight)+'L'+point(middle,94,-4*weight)+'L'+point(middle,80,-4*weight)+'Z',reference?sea:brass)
    }
    ray(base,128,night,10*weight)
    ray(base,128,ivory,5*weight)
    draw(diamond(base,130,7*weight),ivory)
  }
  if(showHand){
    ray(hand,105,'#492F19',11*weight)
    ray(hand,105,brass,7*weight)
  }
  if(reference||answer!=null){
    const delta=angleCorrection(value,answer??value)*progress
    if(delta)draw('M'+point(hand,129)+arc(hand,delta,129),sea,5*weight)
    ray(end,128,night,7*weight)
    ray(end,128,sea,3.5*weight)
  }
  if(showHand){
    if(held)draw(disc(hand,105,28*weight),'#FFDF7D44')
    draw(disc(hand,105,17*weight),night)
    draw(disc(hand,105,14*weight),held?ivory:brass)
    draw(disc(hand,105,8*weight),'#A55E1E')
    draw(disc(hand,105,5*weight),'#FFF1B2')
  }
  if(reference||answer!=null){
    const r=(9+3*Math.sin(progress*Math.PI))*weight
    draw(diamond(end,129,r+2),night)
    draw(diamond(end,129,r),sea)
  }
  draw(disc(0,0,15*weight),night)
  draw(disc(0,0,11*weight),ivory)
  draw(disc(0,0,6*weight),'#456384')
  return <View pointerEvents="none" style={{width:size,height:size}}>
    <LinearGradient colors={['#253F60','#102947','#0D233F']} style={{...fill,borderRadius:size/2}}/>
    {web?<svg width={size} height={size} viewBox="0 0 300 300" aria-hidden style={{display:'block',position:'relative'}}>
      {parts.map(({d,color,width},i)=><path key={i} d={d} fill={width?'none':color} stroke={width?color:'none'}
        strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"/>)}
    </svg>:<Canvas style={fill}>
      <Group transform={[{scale:size/300}]}>
        {parts.map(({d,color,width},i)=><Path key={i} path={d} color={color} style={width?'stroke':'fill'}
          strokeWidth={width} strokeJoin="round" strokeCap="round"/>)}
      </Group>
    </Canvas>}
  </View>
})

type Grip={id:number,start:number,offset:number,x:number,y:number,dragged:boolean}
type Key=Partial<Pick<KeyboardEvent,'key'|'altKey'|'ctrlKey'|'metaKey'|'shiftKey'|'isComposing'>> & {
  preventDefault:()=>void,stopPropagation:()=>void
}
function useDial(size:number,base:number,enabled:boolean,initial:number){
  const [choice,show]=useState(initial),current=useRef(initial)
  const [held,hold]=useState(false)
  const grip=useRef<Grip|null>(null)
  const ref=useRef<React.ComponentRef<typeof View>>(null)
  const change=(value:number)=>{current.current=value;show(value)}
  function cancel(){
    const last=grip.current
    if(!last)return
    grip.current=null
    hold(false)
    change(last.start)
  }
  useLayoutEffect(()=>{
    cancel()
    if(!enabled)change(initial)
  },[size,enabled,initial])
  useEffect(()=>{
    if(!enabled)return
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
  },[enabled])
  function start(id:number,x:number,y:number){
    if(!enabled||grip.current)return
    const start=current.current
    const a=angleAt(x,y,size,base)
    // Taking hold of the knob just off its centre must not kick the hand.
    const rad=(base+start)*Math.PI/180
    const dx=x-size*(.5+.35*Math.sin(rad)),dy=y-size*(.5-.35*Math.cos(rad))
    const offset=a!=null&&Math.hypot(dx,dy)<Math.max(16,size*.055)?angleCorrection(a,start):0
    grip.current={id,start,offset,x,y,dragged:false}
    hold(true)
    if(a!=null)change(turn(a+offset))
  }
  function move(id:number,x:number,y:number,end=false){
    const last=grip.current
    if(!last||id!==last.id)return
    const a=angleAt(x,y,size,base)
    // A deliberate tap near the knob means that exact bearing. Preserve
    // the finger offset only when carrying the hand through a drag.
    if(Math.hypot(x-last.x,y-last.y)>3)last.dragged=true
    if(a!=null)change(turn(a+(end&&!last.dragged?0:last.offset)))
    if(end){grip.current=null;hold(false)}
  }
  function step(amount:number){
    if(enabled&&!grip.current)change(turn(current.current+amount))
  }
  function pointer(e:PointerEvent,phase:'start'|'move'|'end'){
    const p=e.nativeEvent
    if(phase==='start'){
      if(grip.current||p.button!==0)return
    }else if(p.pointerId!==grip.current?.id)return
    const el=e.currentTarget as unknown as HTMLElement
    const r=el.getBoundingClientRect()
    if(!r.width||!r.height){cancel();return}
    const x=(p.clientX-r.left)*size/r.width,y=(p.clientY-r.top)*size/r.height
    if(phase==='start'){
      el.setPointerCapture?.(p.pointerId)
      el.focus({preventScroll:true})
      start(p.pointerId,x,y)
    }else move(p.pointerId,x,y,phase==='end')
  }
  const events=!enabled?{}:web?{
    tabIndex:0 as const,
    onPointerDown:(e:PointerEvent)=>pointer(e,'start'),
    onPointerMove:(e:PointerEvent)=>pointer(e,'move'),
    onPointerUp:(e:PointerEvent)=>pointer(e,'end'),
    onPointerCancel:(e:PointerEvent)=>{if(e.nativeEvent.pointerId===grip.current?.id)cancel()},
    onKeyDownCapture:(e:Key)=>{
      if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return
      if(e.key==='Escape'&&grip.current){e.preventDefault();e.stopPropagation();cancel();return}
      const dir=e.key==='ArrowRight'||e.key==='ArrowUp'?1:e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:0
      const delta=e.key==='PageUp'?10:e.key==='PageDown'?-10:dir*(e.shiftKey ? .1 : 1)
      if(delta){e.preventDefault();e.stopPropagation();step(delta)}
    },
  }:{
    onStartShouldSetResponder:()=>!grip.current,
    onResponderGrant:({nativeEvent:p}:GestureResponderEvent)=>start(p.identifier,p.locationX,p.locationY),
    onResponderMove:({nativeEvent:p}:GestureResponderEvent)=>{
      if(p.touches.length>1)cancel()
      else move(p.identifier,p.locationX,p.locationY)
    },
    onResponderRelease:({nativeEvent:p}:GestureResponderEvent)=>{
      if(p.identifier===grip.current?.id)move(p.identifier,p.locationX,p.locationY,true)
      else cancel()
    },
    onResponderTerminate:cancel,
  }
  return {choice,step,events,ref,held,answer:()=>grip.current?null:current.current}
}

function Adjustments({locale,step,disabled}:{locale:Locale,step:(amount:number)=>void,disabled:boolean}){
  const c=copy[locale]
  return <View style={{...row,gap:6}}>
    {[-1,-.1,.1,1].map(n=>{
      const fine=Math.abs(n)<1,left=n<0
      return <Tap key={n} testID={'angle-'+(left?'left':'right')+(fine?'-fine':'')} verbatim
        label={(left?c.left:c.right)+(fine?' · '+c.fine:'')} face={fine?'slate':'blue'}
        disabled={disabled} onPress={()=>step(n)} style={{flex:1,height:46}}>
        <View pointerEvents="none" style={{...row,transform:[{translateX:left?2:-2}]}}>
          {(fine?[0]:[0,1]).map(i=><View key={i} style={{
            width:11,height:11,marginLeft:i===1?-1:0,borderTopWidth:3,borderRightWidth:3,
            borderColor:fine?mist:ivory,borderRadius:1,transform:[{rotate:left?'-135deg':'45deg'}],
          }}/>)}
        </View>
      </Tap>
    })}
  </View>
}

function Result({choice,target,locale}:{choice:number,target:number,locale:Locale}){
  const c=copy[locale],delta=angleCorrection(choice,target)
  const message=delta===0?c.exact:(delta<0?c.left:c.right)+' '+degrees(Math.abs(delta),locale)
  return <View testID="angle-result" accessibilityLiveRegion="polite" style={{gap:8}}>
    <View style={{...row,borderRadius:18,backgroundColor:'#132D4C',paddingVertical:7}}>
      {([false,true] as const).map(truth=><View key={String(truth)} style={{flex:1,...center}}>
        <View style={{...row,gap:7}}>
          <View style={truth?{width:10,height:10,transform:[{rotate:'45deg'}],backgroundColor:sea}
            :{width:12,height:12,borderRadius:6,borderWidth:3,borderColor:brass}}/>
          <T verbatim color={mist} size={15}>{truth?c.target:c.you}</T>
        </View>
        <T verbatim title testID={truth?'angle-target':'angle-choice'} color={truth?sea:brass} size={24}>
          {degrees(truth?target:choice,locale)}
        </T>
      </View>)}
    </View>
    <T title verbatim testID="angle-error" color={delta===0?sea:ivory} size={18}>{message}</T>
  </View>
}

function Trial({kind,seed,locale,move,submit,calm,w,h,guided}:Props&{w:number,h:number}){
  const {large,reduced,calm:quiet}=useScreen()
  const c=copy[locale],read=kind==='read',mirror=kind==='mirror'
  const round=useMemo(()=>angleRound(kind,seed),[kind,seed])
  const {base,target,reference,axis,source}=round
  const done=move!==undefined
  const still=reduced||quiet||calm
  const time=useTimeline(420,done&&!still,false,30)
  const progress=still?1:1-(1-time)**3
  const [estimate,setEstimate]=useState('')
  // A final input event and a confirmation may arrive before the next render.
  const draft=useRef('')
  const [attempts,remember]=useState<number[]>([])
  const coach=read&&guided
  const hint=attempts.at(-1)
  const words={
    en:['Higher','Lower'],bs:['Više','Niže'],hr:['Više','Niže'],sr:['Више','Ниже'],
  }[locale]
  const sent=useRef(false)
  useLayoutEffect(()=>{
    sent.current=done
    if(done){draft.current='';setEstimate('')}
  },[done])
  const parsed=parseAngleEstimate(estimate)
  const side=w>=440&&w>h&&h<420
  const gap=side?6:10
  const twin=kind==='copy'&&!done
  const refSize=twin?Math.floor(side?Math.min(144,h*.62,(w-238)*.34):Math.min(150,h*.22,w*.38)):0
  const prompt=done?0:twin&&!side?refSize:side?64:kind==='create'?84:56
  const size=Math.max(1,Math.floor(side?Math.min(h-10,w-248-(twin?refSize+10:0),380)
    :Math.min(w-20,h-16-prompt-(done?114:108)-gap*(done?1:2),400)))
  const panel=side?Math.min(370,w-26-size-(twin?refSize+10:0)):Math.min(410,w-20)
  const dial=useDial(size,base,!done&&!read,round.start)
  const choice=isAngle(move)?move:read?target:dial.choice
  const invalid=read&&parsed===null
  function lock(){
    if(sent.current||done)return
    const value=read?parseAngleEstimate(draft.current):dial.answer()
    if(value===null)return
    if(coach&&attempts.length<2&&Math.abs(value-target)>1){
      draft.current=''
      setEstimate('')
      remember(a=>[...a,value])
      return
    }
    sent.current=true
    submit(value)
  }

  // Spoken landmarks give the same spatial reference as the picture. No
  // live degree value, target bearing or proximity is exposed to controls.
  const direction=(a:number)=>c.directions[Math.round(turn(a)/45)%8]
  const location=(name:string,a:number)=>name+' · '+direction(a)
  const adjustable=!done&&!read
  const label=mirror?location(c.axis,axis)+', '+location(c.mint,source)
    :location(c.white,base)+(read?', '+location(c.mint,base+target):'')
  const placed=location(c.gold,base+choice)
  const board=<View ref={dial.ref} testID="instinct-board" collapsable={false}
    accessible={!done} accessibilityRole={adjustable?'adjustable':'image'} accessibilityLabel={label}
    accessibilityValue={adjustable?{text:placed}:undefined}
    aria-valuetext={adjustable?placed:undefined}
    accessibilityActions={adjustable?[{name:'increment'},{name:'decrement'}]:undefined}
    onAccessibilityAction={e=>{
      if(e.nativeEvent.actionName==='increment')dial.step(1)
      if(e.nativeEvent.actionName==='decrement')dial.step(-1)
    }}
    {...dial.events}
    style={{width:size,height:size,borderRadius:size/2,
      ...(web&&adjustable?{touchAction:'none',userSelect:'none',cursor:'pointer'} as const:{})}}>
    <Face size={size} base={base} value={choice} reference={read} mirror={mirror?round:undefined} held={dial.held}
      answer={done?target:undefined} progress={progress}/>
  </View>
  const sample=twin?<View testID="angle-reference" accessible accessibilityRole="image"
    accessibilityLabel={location(c.white,reference)+', '+location(c.mint,reference+target)}>
    <Face size={refSize} base={reference} value={target} reference/>
  </View>:null
  const intro=!done&&<View style={{...row,width:panel,height:prompt,gap:10}}>
    {!side&&sample}
    <View style={{flex:1,...center}}>
      {kind==='create'&&<T title verbatim testID="angle-request" color={brass} size={side?26:38}>{degrees(target,locale)}</T>}
      {coach&&hint!==undefined?
        <View accessibilityLiveRegion="polite"><T title verbatim color={sea} size={18} testID="angle-hint">
         {degrees(hint,locale)} · {words[hint<target?0:1]} {hint<target?'↑':'↓'}
        </T></View>:<T verbatim color={ivory} size={side||twin?16:18}>{c[kind]}</T>}
    </View>
  </View>
  const controls=done?<Result locale={locale} choice={choice} target={target}/>:<>
    {read?<View style={{...row,height:48,borderRadius:14,borderWidth:1.5,backgroundColor:'#112D4B',
      borderColor:invalid&&estimate?'#FF9B8F':'#88ABCE',paddingHorizontal:12,gap:6}}>
      <TextInput testID="angle-input" accessibilityLabel={c.input+' · 0–'+degrees(359.9,locale)}
        aria-invalid={invalid&&estimate.length>0} keyboardType="decimal-pad" inputMode="decimal"
        autoCorrect={false} returnKeyType="done" value={estimate}
        onChangeText={text=>{draft.current=text;setEstimate(text)}} onSubmitEditing={lock}
        placeholder={'0–'+degrees(359.9,locale).slice(0,-1)} placeholderTextColor={mist}
        style={{flex:1,height:44,paddingVertical:0,textAlign:'center',fontFamily:'Onest',fontSize:large?24:21,color:ivory}}/>
      <T verbatim title color={invalid&&estimate?'#FFB7A8':ivory} size={21}>
        {invalid&&estimate?'0–'+degrees(359.9,locale):'°'}
      </T>
    </View>:<Adjustments locale={locale} step={dial.step} disabled={dial.held}/>}
    <Tap verbatim raised testID="instinct-submit" label={coach?c.lock+' · '+(attempts.length+1)+'/3':c.lock} onPress={lock}
      disabled={invalid||dial.held} style={{height:side?46:52}}>
      <T verbatim title color={ink} size={20}>{coach?c.lock+' · '+(attempts.length+1)+'/3':c.lock}</T>
    </Tap>
  </>
  return <View style={{...center,flexDirection:side?'row':'column',gap:10}}>
    {side?sample:intro}
    {board}
    <View style={{width:panel,gap}}>
      {side&&intro}
      {controls}
    </View>
  </View>
}

export function AngleTrial(props:Props){
  const [area,measure]=useState({w:0,h:0})
  if(props.move!==undefined&&!isAngle(props.move))return <T verbatim color={ivory}>{copy[props.locale].invalid}</T>
  return <View style={{flex:1,alignSelf:'stretch',...center}} onLayout={({nativeEvent:{layout}})=>{
    const w=Math.floor(layout.width),h=Math.floor(layout.height)
    measure(prev=>prev.w===w&&prev.h===h?prev:{w,h})
  }}>
    {area.w>0&&area.h>0&&<Trial key={props.kind+'-'+props.seed}
      {...props} {...area}/>}
  </View>
}
