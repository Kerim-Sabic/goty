import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Image, PixelRatio, Platform, View, type GestureResponderEvent } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { Canvas, Circle, Fill, FilterMode, ImageShader, Path, Shader, Skia, type SkImage } from '@shopify/react-native-skia'
import { clamp, rng, type Locale } from '../packages/game-core/common'
import {
  along, DEG, EARTH_KM, greatCircleKm, project, touchdownPlace, touchdownPoints, unproject, wrap,
  type TouchdownMoves as Point, type TouchdownRound,
} from '../packages/game-core/touchdown'
import {ArrowFace, CTA, IconFace, Pic, T, Tap, center, fill, gold, ink, row, spread, useScreen, white } from './ui'
import { atlasBearing, atlasLesson, atlasPlace, isAtlasRound } from '../packages/game-core/atlasEdition'
import { ghostPosition, landingChange, landingLesson, type LandingLesson } from '../packages/game-core/landingLesson'
import type { PlayProps } from './play'
import { useGlobeImages } from './globeTextures'

const pin = require('../assets/touchdown/pin.webp')
const flag = require('../assets/touchdown/flag.webp')
const SKY = '#071735', SEA = '#123C75', GROUND = '#0D203B'
const DROP_MS = 1100
const MAX_ZOOM = 6
const abs = 'absolute' as const
type Camera = Point & { zoom:number }
type Phase = 'aim' | 'air' | 'land'
const random = rng(8427)
const stars = Array.from({length:60},()=>({u:random(),v:random()*.68}))
const copy = {
  en: { practice:'Practice',memory:'FROM MEMORY',first:'First drop',closer:'closer',farther:'farther',same:'Same distance',kept:'First score stays',
    back:'Back', city:'LAND IN', steer:'Steer to land', drift:'Drag to spin or tap a spot', zoom:'Zoom',
    failed:'The globe couldn’t load', retry:'Try again', jump:'Drop', land:'Land here', next:'Continue', loading:'Preparing the globe…', mark:'DISTANCE',
    points:'pts', north:'North',south:'South',east:'East',west:'West', hint:'Drag for fine adjustments', dirs:'NSEW' },
  bs: { practice:'Vježba',memory:'PO SJEĆANJU',first:'Prvi skok',closer:'bliže',farther:'dalje',same:'Ista udaljenost',kept:'Bodovi ostaju',
    back:'Nazad', city:'SLETI U GRAD', steer:'Usmjeri padobran', drift:'Okreni ili dodirni globus', zoom:'Uvećanje',
    failed:'Globus se nije učitao', retry:'Pokušaj ponovo', jump:'Skoči', land:'Sleti ovdje', next:'Nastavi', loading:'Priprema globusa…', mark:'UDALJENOST',
    points:'bod.', north:'Sjever',south:'Jug',east:'Istok',west:'Zapad', hint:'Povuci za precizno slijetanje', dirs:'SJIZ' },
  hr: { practice:'Vježba',memory:'PO SJEĆANJU',first:'Prvi skok',closer:'bliže',farther:'dalje',same:'Ista udaljenost',kept:'Bodovi ostaju',
    back:'Natrag', city:'SLETI U GRAD', steer:'Usmjeri padobran', drift:'Okreni ili dodirni globus', zoom:'Povećanje',
    failed:'Globus se nije učitao', retry:'Pokušaj ponovno', jump:'Skoči', land:'Sleti ovdje', next:'Nastavi', loading:'Priprema globusa…', mark:'UDALJENOST',
    points:'bod.', north:'Sjever',south:'Jug',east:'Istok',west:'Zapad', hint:'Povuci za precizno slijetanje', dirs:'SJIZ' },
  sr: { practice:'Вежба',memory:'ПО СЕЋАЊУ',first:'Први скок',closer:'ближе',farther:'даље',same:'Иста удаљеност',kept:'Бодови остају',
    back:'Назад', city:'СЛЕТИ У ГРАД', steer:'Усмери падобран', drift:'Окрени или додирни глобус', zoom:'Увећање',
    failed:'Глобус се није учитао', retry:'Покушај поново', jump:'Скочи', land:'Слети овде', next:'Настави', loading:'Припрема глобуса…', mark:'УДАЉЕНОСТ',
    points:'бод.', north:'Север',south:'Југ',east:'Исток',west:'Запад', hint:'Повуци за фино померање', dirs:'СЈИЗ' },
}

// Inverse orthographic projection of the Natural Earth relief. East is +x,
// north is -y. The image sampler wraps horizontally across the date line.
const globeSource = `
uniform shader relief;
uniform shader overview;
uniform float2 farAtlas;
uniform float density;
uniform float2 center;
uniform float radius;
uniform float2 pole;
uniform float east;
uniform float2 atlas;
half4 main(float2 xy) {
  float2 q = (xy - center) / radius;
  float lens = length(q);
  float rim = (lens - 1.0) * radius;
  if (rim > 0.0) {
    float haze = .8*exp(-.20*rim)+.19*exp(-.043*rim);
    return half4(half3(.35,.84,1.0)*haze,haze);
  }
  float z = sqrt(max(0.0,1.0-dot(q,q)));
  float lat = asin(clamp(pole.x*z - pole.y*q.y,-1.0,1.0));
  float lon = east + atan(q.x,pole.y*z + pole.x*q.y);
  float2 uv = float2(.5+lon*.15915494309,.5-lat*.31830988618);
  float3 nearColor = relief.eval(uv*atlas).rgb;
  float3 farColor = overview.eval(uv*farAtlas).rgb;
  float visiblePixels = 6.2831853 * radius * density * (.29+.71*z);
  float3 paint = mix(farColor,nearColor,smoothstep(1100.,3370.,visiblePixels));
  float3 normal = float3(q.x,q.y,z);
  float3 light = normalize(float3(-.53,-.69,.87));
  float noon = dot(normal,light);
  float3 sky = float3(.13,.46,1.);
  float fresnel = pow(1.-z,3.);
  float sunset = smoothstep(-.38,.64,noon);
  float3 col = paint*mix(float3(.27,.43,.73),float3(1.035,1.015,.995),sunset);
  float sea = smoothstep(.06,.35,paint.b-paint.r);
  float glint = max(0.,dot(normal,normalize(float3(-.42,-.495,.79))));
  col += sea*pow(glint,48.)*float3(.19,.205,.18);
  col += (.23+.40*sunset)*fresnel*sky;
  col = mix(col,float3(.66,.94,1.),.8*smoothstep(-2.8,0.,rim));
  return half4(col,1.);
}`

type Lens = { x:number; y:number; r:number; camera:Camera }
function screenPoint(lens:Lens,p:Point) {
  const v = project(lens.camera,p)
  return {x:lens.x+v.x*lens.r,y:lens.y+v.y*lens.r}
}

export function Earth({map,overview,lens,route,destination,landing}:{
  map:SkImage; overview:SkImage; lens:Lens; route:number; destination:Point; landing:Point|null
}) {
  const {camera,x,y,r} = lens
  const source = useMemo(()=>Skia.RuntimeEffect.Make(globeSource),[])
  if (!source) throw new Error('Touchdown shader failed to compile')
  const angle = camera.lat*DEG
  const uniforms = { center:[x,y],radius:r,pole:[Math.sin(angle),Math.cos(angle)],
    east:camera.lon*DEG,density:Math.min(PixelRatio.get(),2),atlas:[map.width(),map.height()],
    farAtlas:[overview.width(),overview.height()] }
  const stroke = Skia.PathBuilder.Make()
  if (landing && route > 0) {
    const a = screenPoint(lens,landing)
    stroke.moveTo(a.x,a.y)
    for (let i=1; i<=48; i++) {
      const v = screenPoint(lens,along(landing,destination,route*i/48))
      stroke.lineTo(v.x,v.y)
    }
  }
  const line = stroke.detach()
  return <Canvas style={fill}>
    <Fill>
      <Shader source={source} uniforms={uniforms}>
        <ImageShader image={map} fit="none" tx="repeat" ty="clamp" sampling={{filter:FilterMode.Linear}}/>
        <ImageShader image={overview} fit="none" tx="repeat" ty="clamp" sampling={{filter:FilterMode.Linear}}/>
      </Shader>
    </Fill>
    {landing && route>0 && <>
      <Path path={line} style="stroke" strokeWidth={7} color="#35224A" strokeCap="round"/>
      <Path path={line} style="stroke" strokeWidth={4} color="#FFE848" strokeCap="round"/>
      <Path path={line} style="stroke" strokeWidth={1.4} color="#FFF9C7" strokeCap="round"/>
    </>}
    {!landing && <>
      <Circle cx={x} cy={y} r={13} color="#0A2049AA"/>
      <Circle cx={x} cy={y} r={10} style="stroke" strokeWidth={2.7} color={white}/>
      <Circle cx={x} cy={y} r={4.5} color={gold}/>
    </>}
  </Canvas>
}

function DropMarker({ lens, landing, target, fall, reveal, route, sway }: {
  lens: Lens; landing:Point|null; target:Point; fall:number; reveal:number; route:number; sway:number
}) {
  const {w,h} = useScreen()
  const tiny = h < 655
  const p = landing ? screenPoint(lens,landing) : lens
  const canopy = Math.min(w*.266,h<280 ? 49 : tiny ? 71 : 106)
  const head = (1-fall)*(tiny ? 24 : 65)
  const d = (landing ? 34 : 43-9*fall)
  const anchor = p.y-head-d*.874
  const to = screenPoint(lens,target)
  const close = Math.hypot(to.x-p.x,to.y-p.y)<42
  const lean = close ? (to.x<p.x ? -.38 : .38) : 0
  const scale = clamp((route-.82)/.18,0,1)
  const pole = (tiny ? 45 : 57)*scale
  return <>
    {landing && <View style={{position:abs,left:p.x-6,top:p.y-6,width:12,height:12,borderRadius:6,
      backgroundColor:'#EC2346',borderColor:white,borderWidth:2}}/>}
    <View style={{position:abs,left:p.x-d/2,top:anchor-d*.1,width:d,height:d}}>
      <Image source={pin} fadeDuration={0} style={{width:d,height:d}}/>
    </View>
    {reveal<1 && <View style={{position:abs,left:p.x-canopy/2+sway,top:anchor-canopy*.928,
      opacity:1-reveal,transform:[{rotate:sway*.75+'deg'}]}}>
      <Pic name="games/parachute" size={canopy}/>
    </View>}
    {scale > 0 && <>
      <View style={{position:abs,left:to.x-7,top:to.y-7,width:14,height:14,borderRadius:7,
        backgroundColor:'#00AD80',borderColor:white,borderWidth:3}}/>
      <Image source={flag} fadeDuration={0} style={{width:pole,height:pole,position:abs,
        left:to.x-pole/2+Math.sin(lean)*pole*.475,top:to.y-pole*(.5+.475*Math.cos(lean)),
        transform:[{rotate:lean+'rad'},{scaleX:lean<0 || to.x>w*.83 ? -1 : 1}]}}/>
    </>}
  </>
}

const promptLabel = (locale:Locale,bearing:string) =>
  ({en:'TARGET',bs:'CILJ',hr:'CILJ',sr:'ЦИЉ'}[locale])+(bearing?'  '+bearing:'')
const format = (n:number,locale:Locale) => n.toFixed(1).replace('.',locale==='en'?'.':',')
const ease = (t:number) => 1-Math.pow(1-clamp(t,0,1),3)
type Drag = {x:number;y:number;dist:number;multi:boolean;moved:boolean;start:Camera}
function fingers(e:GestureResponderEvent) {
  const touches = e.nativeEvent.touches
  const primary = touches?.[0] ?? e.nativeEvent
  const other = touches?.[1]
  return {x:primary.pageX,y:primary.pageY,multi:!!other,dist:other ? Math.hypot(other.pageX-primary.pageX,other.pageY-primary.pageY) : 0}
}

type FlightProps = PlayProps<TouchdownRound,Point> & {archive?:boolean;visit?:boolean}
export function Touchdown(props:FlightProps) {
  return <Flight key={[props.round.seed,props.round.qid,isAtlasRound(props.round)?'atlas-1':''].join('/')} {...props}/>
}

function Flight({ round, locale, exit, finish, target, mode, archive, visit }:FlightProps) {
  const { w:width,h,calm,reduced,large,tap } = useScreen()
  const split = width>=550 && h<530
  const short = split && h<258
  const panel = split ? clamp(Math.round(width*.46),298,410) : width
  const w = split ? width-panel : width
  const c = copy[locale], tiny = h < 655, compact = h<750
  const atlas = isAtlasRound(round) ? atlasPlace(round) : null
  const dest = atlas ?? touchdownPlace(round)
  const prompt = atlas ? {en:'FIND',bs:'PRONAĐI',hr:'PRONAĐI',sr:'ПРОНАЂИ'}[locale] : c.city
  const {map,overview,failed,retry} = useGlobeImages()
  const ready = !!map
  const [phase,setPhase] = useState<Phase>('aim')
  const [camera,setCamera] = useState<Camera>({...round.start,zoom:1})
  const live = useRef(camera)
  const [ms,setMs] = useState(0)
  const startTime = useRef(0)
  const didLand = useRef(false), sent = useRef(false), lined = useRef(false)
  const surface = useRef<React.ComponentRef<typeof View>>(null)
  const offset = useRef({x:0,y:0})
  const drag = useRef<Drag|null>(null)
  const dropping = phase==='air', done = phase==='land'
  const landing = done ? camera : null
  const [lesson,remember] = useState<LandingLesson|null>(null)
  const [practice,rehearse] = useState(false)
  const trial = practice ? lesson : null
  const offer = useMemo(()=>landing && !lesson && mode==='endless' && target===undefined && !archive && !visit
    ? (atlas ? atlasLesson(round,landing) : landingLesson(round,landing)) : null,[landing,lesson,round,mode,target,archive,visit,atlas])

  const footer = split ? clamp(Math.round(h*.54),141,196) : tiny ? 149 : compact ? 172 : 201
  const canvasH = split ? h : h-footer, titleH = split ? Math.min(h-footer,145) : tiny ? 107 : compact ? 122 : 151
  const top = split ? 0 : titleH
  const r0 = Math.min(.453*w,(canvasH-top)*.455,280)
  const x = w/2
  const km = landing ? greatCircleKm(landing,dest) : 0
  const reveal = done ? reduced ? 1 : ease(ms/560) : 0
  const route = done ? reduced ? 1 : ease((ms-475)/425) : 0
  const fall = done ? 1 : !dropping ? 0 : calm || reduced ? .3 : clamp(ms/DROP_MS,0,1)
  const framing = done ? clamp(.69/Math.max(.001,Math.sin(km/(2*EARTH_KM))),1,MAX_ZOOM) : camera.zoom
  const zoom = camera.zoom+(framing-camera.zoom)*reveal
  const view = landing ? along(landing,dest,.5*reveal) : camera
  // The far hemisphere can put a polar flag on the rim. Reserve its mast
  // above the globe as the camera pulls out, keeping both pins in frame.
  const inset = atlas ? reveal*Math.max(0,((tiny?49:61)-((canvasH-top)/2-r0))/2) : 0
  const y = (canvasH+top)/2+inset
  const lens = {camera:{...view,zoom},x,y,r:(r0-inset)*zoom}
  const winner = touchdownPoints(km)
  const visible = done && route>=.999
  const discovery = visible && atlas ? atlas.discovery[locale] : ''
  const bearing = discovery && landing && km>=.5 ? atlasBearing(landing,dest,locale) : ''
  const unit = locale==='sr'?' км':' km'
  const ghost = trial && !done ? ghostPosition(camera,trial.first) : null
  const change = trial && visible ? landingChange(trial,km) : 0
  const d = c.dirs
  const coords = format(Math.abs(camera.lat),locale)+'° '+d[camera.lat<0?1:0]+'   '+
    format(Math.abs(camera.lon),locale)+'° '+d[camera.lon<0?3:2]
  const place = dest.names[locale]
  const nameSize = Math.min(tiny ? 27 : compact ? 32 : 39,(panel-26)/Math.max(1,place.length*(large ? .76 : .64)))

  // Only Continue settles the flight. Back inside the lesson restores the
  // original reveal without replaying its sound or consuming another ticket.
  function practiceDrop() {
    if (!offer || !visible || sent.current || !didLand.current) return
    remember(offer)
    rehearse(true)
    drag.current = null
    didLand.current = lined.current = false
    live.current = {...offer.start,zoom:1}
    setCamera(live.current)
    setMs(0)
    setPhase('aim')
  }
  function back() {
    if (!trial) return exit()
    drag.current = null
    didLand.current = lined.current = true
    live.current = {...trial.first,zoom:1}
    setCamera(live.current)
    startTime.current = performance.now()-940
    setMs(940)
    setPhase('land')
    rehearse(false)
  }

  function land() {
    if (didLand.current) return
    didLand.current = true
    drag.current = null
    setCamera(live.current)
    setMs(0)
    startTime.current = performance.now()
    setPhase('land')
    tap('pin-lands')
  }
  useEffect(()=>{
    if (phase === 'aim' || (dropping && calm) || (done && reduced)) return
    let id = 0
    function frame() {
      const elapsed = Math.max(0,performance.now()-startTime.current)
      if (dropping && elapsed>=DROP_MS) return land()
      if (done && elapsed>=475 && !lined.current) {
        lined.current=true
        tap('distance-line')
      }
      setMs(elapsed)
      if (!done || elapsed<930) id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    return ()=>cancelAnimationFrame(id)
  },[phase,calm,reduced])

  function action() {
    if (!map || sent.current) return
    if (done && visible && didLand.current) {
      sent.current=true
      const committed = lesson?.first ?? live.current
      finish({lat:committed.lat,lon:committed.lon})
    } else if (dropping && calm) {
      land()
    } else if (phase==='aim') {
      tap('parachute')
      startTime.current=performance.now()
      setPhase('air')
    }
  }

  function move(next:Camera) {
    if (!map || didLand.current || (dropping && !calm && performance.now()-startTime.current>=DROP_MS)) return
    if (![next.lat,next.lon,next.zoom].every(Number.isFinite)) return
    const safe = {lat:clamp(next.lat,-90,90),lon:wrap(next.lon),zoom:clamp(next.zoom,1,MAX_ZOOM)}
    live.current=safe
    setCamera(safe)
  }
  function begin(e:GestureResponderEvent) {
    const f = fingers(e)
    drag.current={...f,moved:false,start:live.current}
    surface.current?.measureInWindow((px,py)=>{offset.current={x:px,y:py}})
  }
  function contact(e:GestureResponderEvent) {
    // Two fingers can land and lift without a single move. They are never
    // a tap, and their initial separation is the reference for pinch zoom.
    if (!drag.current || e.nativeEvent.touches.length<2) return
    drag.current={...fingers(e),moved:true,start:live.current}
  }
  function steer(e:GestureResponderEvent) {
    const g = drag.current
    if (!g) return
    const f = fingers(e)
    if (f.multi || g.multi) {
      if (!g.multi || g.dist===0) {
        drag.current={...f,moved:true,multi:true,start:live.current}
      } else if (f.dist>0) move({...g.start,zoom:g.start.zoom*f.dist/g.dist})
      return
    }
    pan(g,f.x,f.y)
  }
  function pan(g:Drag,pageX:number,pageY:number) {
    const dx = pageX-g.x, dy = pageY-g.y
    if (!g.moved && Math.hypot(dx,dy)<4) return
    g.moved = true
    // Fine nudges at high zoom, with continuous travel into a normal spin.
    const precision = atlas && g.start.zoom>=4 ? 1-Math.min(.75,12/Math.max(1,Math.hypot(dx,dy))) : 1
    const gain = precision * (dropping ? .62 : 1) / (DEG*r0*g.start.zoom)
    move({...g.start,lat:g.start.lat+dy*gain,lon:g.start.lon-dx*gain/Math.max(.24,Math.cos(g.start.lat*DEG))})
  }
  function endDrag(e:GestureResponderEvent) {
    const g = drag.current
    drag.current = null
    if (!g || g.multi) return
    // A short correction may deliver just the two endpoints on mobile.
    // Preserve the same movement threshold and steering gain as a drag.
    const lift=e.nativeEvent.changedTouches?.[0]??e.nativeEvent
    if ((atlas || !g.moved) && Number.isFinite(lift.pageX) && Number.isFinite(lift.pageY)) pan(g,lift.pageX,lift.pageY)
    if (g.moved) return
    const r = r0*g.start.zoom
    const spot = unproject(g.start,(g.x-offset.current.x-x)/r,(g.y-offset.current.y-y)/r)
    if (spot) {
      move({...spot,zoom:g.start.zoom})
      tap('dial-turn')
    }
  }
  const moveRef = useRef(move)
  moveRef.current = move
  useLayoutEffect(()=>{drag.current=null},[w,h])
  useEffect(()=>{
    if (Platform.OS !== 'web' || !ready || done) return
    const onKey = (e:KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const cur = live.current
      const delta = (e.shiftKey ? (atlas ? .1 : 1) : 6) / cur.zoom
      if (e.key === 'ArrowUp') { e.preventDefault(); moveRef.current({...cur,lat:cur.lat+delta}) }
      else if (e.key === 'ArrowDown') { e.preventDefault(); moveRef.current({...cur,lat:cur.lat-delta}) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); moveRef.current({...cur,lon:cur.lon-delta}) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); moveRef.current({...cur,lon:cur.lon+delta}) }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); moveRef.current({...cur,zoom:cur.zoom*1.6}) }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); moveRef.current({...cur,zoom:cur.zoom/1.6}) }
    }
    const interrupt = () => {drag.current=null}
    const node=surface.current as unknown as HTMLElement|null
    const hold=(e:TouchEvent)=>{if(e.cancelable)e.preventDefault()}
    node?.addEventListener('touchmove',hold,{passive:false})
    window.addEventListener('blur', interrupt)
    window.addEventListener('resize', interrupt)
    window.addEventListener('keydown', onKey)
    return () => {
      interrupt()
      node?.removeEventListener('touchmove',hold)
      window.removeEventListener('blur', interrupt)
      window.removeEventListener('resize', interrupt)
      window.removeEventListener('keydown', onKey)
    }
  },[ready,done,atlas])

  const zoomButton = (by:1|-1) => <Tap testID={by>0 ? 'zoom-in' : 'zoom-out'}
    label={c.zoom+(by>0?' +':' −')} onPress={()=>move({...live.current,zoom:live.current.zoom*Math.pow(1.6,by)})}
    disabled={done || (by===1 ? camera.zoom>=MAX_ZOOM : camera.zoom<=1)}
    style={{width:48,height:48,...center}}>
    <IconFace size={44}>
      <T title color={white} size={large ? 22 : 25} style={{lineHeight:27}}>{by>0?'+':'−'}</T>
    </IconFace>
  </Tap>
  const heading = <View pointerEvents="box-none" style={{height:titleH,paddingTop:tiny ? 1 : 6,justifyContent:'center'}}>
    <View pointerEvents="box-none" style={{...row,height:44}}>
      <Tap testID="touchdown-back" label={trial?c.back+' · '+c.first:c.back} onPress={back} style={{...center,position:abs,left:7,width:45,height:44}}>
        <ArrowFace/>
      </Tap>
      {discovery ? <T verbatim testID="atlas-bearing" title size={16} color="#77EAD6">{promptLabel(locale,bearing)}</T>
        : trial ? <T verbatim testID="landing-memory" title color="#77EAD6" size={short?15:18}>{c.memory}</T>
        : short ? <T title color={gold} size={15} style={{letterSpacing:1.3}}>{prompt}</T>
        : <T title size={tiny && large && target!==undefined ? 17 : tiny || (large && target!==undefined) ? 19 : 23} color={white} style={{transform:[{skewX:'-8deg'}]}}>{locale==='sr'?'ТАЧДАУН':'TOUCHDOWN'}</T>}
      {target!==undefined && <View style={{position:abs,right:10,...row}}>
        <Pic name="icons/medal" size={21}/><T title size={15} color={gold}>{target}</T>
      </View>}
    </View>
    <View style={{...center,flex:1,maxHeight:split ? 75 : undefined,paddingBottom:short && !discovery ? 8 : 0}} pointerEvents="none">
      {!short && !discovery && <T title color={gold} size={15} style={{letterSpacing:1.65}}>{prompt}</T>}
      <T verbatim={!!atlas} title testID="touchdown-city" size={discovery && short ? Math.min(18,nameSize) : nameSize} lines={1} color={white}
        style={{textShadowColor:'#0A2549',textShadowOffset:{width:0,height:2},textShadowRadius:3}}>{place}</T>
      {!!discovery && <View accessibilityLiveRegion="polite" style={{maxWidth:panel-8}}>
        <T verbatim testID="atlas-discovery" color={gold} lines={1} size={15}
          style={{letterSpacing:-.3}}>{discovery}</T>
      </View>}
    </View>
  </View>
  const earth = useMemo(()=>map && overview ? <Earth map={map} overview={overview} lens={lens} route={route} destination={dest} landing={landing}/> : null,
    [map,overview,camera,x,y,r0,route,reveal,done,dest])
  return <View testID="touchdown" style={{flex:1,flexDirection:split?'row':'column',backgroundColor:GROUND,overflow:'hidden'}}>
    <View style={{height:canvasH,width:w,overflow:'hidden'}}>
      <LinearGradient colors={[SKY,'#143377','#126DAB','#70D2EA','#134E80']}
        locations={[0,.32,.63,.86,1]} style={fill}/>
      <View pointerEvents="none" style={fill}>
        {stars.map(({u,v},i)=>{
          const size = i%9 === 0 ? 3 : 1.6
          return <View key={i} style={{position:abs,top:canvasH*v,
            left:w*u,width:size,height:size,borderRadius:size,
            backgroundColor:i%5 ? white : '#FFE8AC',opacity:i%4 ? .48 : .88}}/>
        })}
        {[[0,.10,.64,.43],[1,.93,.39,.37],[2,.84,.89,.63],[0,.08,.92,.66]].map(([n,u,v,d],i)=>
          <Pic key={i} name={'icons/cloud'+n} size={w*d} style={{position:abs,left:w*(u-d/2),top:v*canvasH-w*d*.25,
            height:w*d*.58,opacity:i<2?.38:.78}}/>)}
        {earth}
        {ghost && <View testID="landing-ghost" style={{...center,position:abs,width:38,height:38,
          top:y+ghost.y*lens.r-19,left:x+ghost.x*lens.r-19,borderRadius:19,
          borderColor:'#102039C9',borderWidth:5}}>
          <View style={{width:32,height:32,borderRadius:16,borderWidth:2.5,borderColor:'#FF8298'}}/>
        </View>}
        {!map && <Pic name="games/parachute" size={112} style={{position:abs,left:x-56,top:y-56}}/>}
        {map && <DropMarker lens={lens} target={dest} landing={landing} route={route} reveal={reveal} fall={fall}
          sway={dropping && !reduced && !calm ? Math.sin(fall*8)*(1-fall)*6 : 0}/>}
        {!split && <LinearGradient colors={[SKY,SKY+'E6',SKY+'00']} style={{position:abs,top:0,width:w,height:titleH+27,opacity:clamp((zoom-1)*3,0,1)}}/>}
        {split ? <LinearGradient colors={[GROUND+'00',GROUND]} start={{x:0,y:0}} end={{x:1,y:0}}
          style={{position:abs,top:0,bottom:0,right:-1,width:Math.max(12,(w-2*r0)*.55)}}/>
          : <LinearGradient colors={[GROUND+'00',GROUND]} style={{position:abs,bottom:-1,width:w,height:tiny ? 29 : 49}}/>}
      </View>
      <View ref={surface} collapsable={false} testID="globe" style={{...fill,...(Platform.OS==='web' ? {touchAction:'none'} : {})}}
        onLayout={()=>{surface.current?.measureInWindow((px,py)=>{offset.current={x:px,y:py}})}}
        accessible={ready} accessibilityState={{disabled:!ready}} accessibilityRole={ready ? 'adjustable' : undefined}
        accessibilityLabel={ready ? c.steer+' · '+place : undefined} accessibilityValue={ready ? {text:coords} : undefined}
        accessibilityActions={(['north','south','west','east'] as const).map(name=>({name,label:c[name]}))}
        onAccessibilityAction={e=>{
          const a = e.nativeEvent.actionName, cur=live.current, delta=(atlas && cur.zoom>=4 ? .6 : 6)/cur.zoom
          move({...cur,lat:cur.lat+(a==='north'?delta:a==='south'?-delta:0),
            lon:cur.lon+(a==='west'?-delta:a==='east'?delta:0)})
        }}
        onStartShouldSetResponder={()=>!!map && !done}
        onResponderGrant={begin} onResponderStart={contact} onResponderMove={steer} onResponderRelease={endDrag}
        onResponderTerminationRequest={()=>false} onResponderTerminate={()=>{drag.current=null}}/>
      {!split && heading}
    </View>
    <View style={{width:panel,flex:1,justifyContent:split?'center':'flex-start'}}>
      {split && heading}
      <View style={{height:footer,justifyContent:'space-evenly',paddingHorizontal:split ? 10 : tiny ? 13 : 19,paddingBottom:tiny ? 2 : 11}}>
        {!ready ? failed && <View testID="globe-status" style={center} accessibilityLiveRegion="polite">
          <T title color={white} size={tiny ? 17 : 20}>{c.failed}</T>
        </View> : done && trial ? <View testID="landing-comparison" style={spread} accessibilityLiveRegion="polite">
          <View style={{alignItems:'flex-start'}}>
            <T verbatim title testID="landing-delta" size={tiny||large?17:22} color={change>0?'#77EAD6':white}>
              {!visible?'…':!change?c.same:Math.abs(change)+unit+' '+(change>0?c.closer:c.farther)}
            </T>
            <View style={{...row,gap:5}}>
              <T verbatim size={15} color="#BDD1E9">{trial.km+' →'}</T>
              <T verbatim testID="distance" title size={16} color={white}>{visible?Math.round(km)+unit:'…'}</T>
            </View>
          </View>
          <View style={{alignItems:'flex-end'}}>
            <T verbatim color="#BDD1E9" size={15}>{c.first}</T>
            <T testID="touchdown-score" title size={19} color={gold}>{trial.score+' '+c.points}</T>
          </View>
        </View> : done && offer ? <View style={{...spread,paddingHorizontal:4}}>
          <View style={{alignItems:'flex-start'}} accessibilityLiveRegion="polite">
            <T testID="distance" title size={tiny||large?22:28} color={white}>{visible?offer.km+unit:'…'}</T>
            <T testID="touchdown-score" title size={tiny||large?18:21} color={gold}>{visible?offer.score+' '+c.points:' '}</T>
          </View>
          <Tap testID="landing-practice" face="slate" label={c.practice} hint={c.kept} verbatim
            disabled={!visible} feedback="confirm" onPress={practiceDrop}
            style={{...center,minHeight:46,paddingHorizontal:17}}>
            <T verbatim size={17} color={white}>{c.practice}</T>
          </Tap>
        </View> : done ? <View style={{...spread,paddingHorizontal:8}} accessibilityLiveRegion="polite">
          <View style={{alignItems:'flex-start'}}>
            <T title size={15} color="#BDDBFF">{c.mark}</T>
            <T testID="distance" title size={tiny || large ? 24 : 31} color={white}>
              {visible ? Math.round(km)+unit : '…'}
            </T>
          </View>
          <T title testID="touchdown-score" size={tiny || large ? 23 : 30} color={gold}>{visible ? winner+' '+c.points : ''}</T>
        </View> : <>
          <View style={spread}>
            {zoomButton(-1)}
            <T title testID="coordinates" color={white} size={split && large ? 15 : tiny ? 16 : 19} lines={1} style={{flexShrink:1}}>{coords}</T>
            {zoomButton(1)}
          </View>
          {trial && !dropping ? <View style={{...row,gap:6}} accessible
            accessibilityLabel={c.first+' · '+trial.km+unit+' · '+c.kept} accessibilityLiveRegion="polite">
            <View style={{width:13,height:13,borderRadius:7,borderWidth:2,borderColor:'#FF8298'}}/>
            <T verbatim testID="landing-first" size={15} color="#E3EEFF">{trial.km+unit+' · '+c.kept}</T>
          </View> : <T color="#C7E6FF" size={15} lines={1}>{dropping ? c.hint : c.drift}</T>}
        </>}
        {dropping && !calm ? <View testID="steering" style={{...center,height:64,gap:8}} accessibilityLiveRegion="polite">
          <T title size={22} color={gold}>{c.steer}</T>
          {!reduced && <View style={{width:'92%',height:7,backgroundColor:SEA,borderRadius:4}}>
            <View style={{height:7,width:(1-fall)*100+'%' as `${number}%`,backgroundColor:gold,borderRadius:4}}/>
          </View>}
        </View> : <CTA testID="touchdown-action" size={split && large ? 20 : 24} label={!map ? (failed ? c.retry : c.loading) : done ? c.next :
          dropping ? c.land : c.jump} icon={done || !ready ? undefined : 'games/parachute'}
          disabled={!map && !failed || (done && !visible)} onPress={failed ? retry : action}/>}
      </View>
    </View>
  </View>
}
