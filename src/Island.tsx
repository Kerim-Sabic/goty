import {IslandMark} from './ResourceMark'
import {translate} from './words'
import {wordsFor} from './bridgeCopy'
import React from 'react'
import {View,Pressable,Platform} from 'react-native'
import {Canvas,Image as Sprite,FilterMode,Group,ColorMatrix, type SkImage} from '@shopify/react-native-skia'
import {Tap,T,Pic,gold,center,fill,ink,white,useScreen} from './ui'
import {Frame,useTimeline} from './Motion'
import {MapLoading} from './MapLoading'
import {PersonalTerrain} from './PersonalTerrain'
import {acquireSheets,fullSheets,type Sheets} from './textureCache'
import type {Focus} from './Camera'

import {FlightFlag,FlightBurst} from './FirstFlight'

export function FlightOnMap({side,base,target}:{side:number,base?:Plot,target?:Plot}){
 const size=Math.min(55,side*.43)
 return <>
   {base&&!base.cloud&&<View pointerEvents="none" style={{position:'absolute',left:base.x-side*.2-size*.19,top:base.y-(base.lift??0)-side*.11-size*.94}}>
     <FlightFlag size={size}/>
   </View>}
   {target&&!target.cloud&&<View pointerEvents="none" style={{position:'absolute',left:target.x-side*.65,top:target.y-side*.73-(target.lift??0)}}>
     <FlightBurst size={side*1.3} active/>
   </View>}
 </>
}
export interface Plot { id:number; reach?:number; x:number; y:number; land:number; score?:number; owner?:number; active?:boolean; cloud?:boolean; capital?:boolean; name?:string;crew?:string;variant?:number;lift?:number;flip?:number;plain?:number;golden?:boolean;skin?:string;suggestion?:string }
export const crewColors=['#00564A','#A71936','#16519D','#532984','#7F3819','#124655']
const tint = ['#16E5AA','#F52E49','#249FFF','#B767FF','#FF9C19','#1FE4FA']
export const symbols = ['◆','●','■','▲','✦','✚']
// Map coordinates mark the center of the top face (60% down the square).
// Use the same atlas cell when a terrace or a fog bank is flown into.
export function focusFor(tile:Plot,side:number):Focus{
 const {x,y,plain,skin,land,variant,cloud,id,lift}=tile
 const point={x,y:y-(lift??0),side}
 if(cloud)return {...point,art:'realm/atlas/mist',frame:id%8}
 if(skin)return {...point,art:'celestial/'+skin}
 if(plain!=null)return {...point,art:'realm/atlas/valley-'+Math.floor(plain/8),frame:plain%8}
 return {...point,art:'realm/'+((variant??0)*8+land)}
}
const tintMatrices=tint.map(color=>{
 const value=parseInt(color.slice(1),16)
 return [0,1,2].flatMap(i=>[0,0,0,0,((value>>((2-i)*8))&255)/255]).concat([.58,.86,0,0,0])
})
const TileArt=React.memo(function TileArt({p,side,page,mask,mist}:{p:Plot,side:number,page:SkImage|null,mask?:SkImage|null,mist:number}){
 const frame=p.cloud?p.id%8:p.plain!=null?p.plain%8:p.land%8
 const x=p.x-side*.5,y=p.y-side*.60-(p.lift||0)
 const coords={x:x-(frame%4)*side,y:y-Math.floor(frame/4)*side,width:4*side,height:2*side}
 const sampling={filter:FilterMode.Linear}
 return <Group origin={{x:p.x,y:p.y}} transform={[{scaleX:p.flip??1}]}>
   <Group opacity={p.cloud&&!p.active?mist:1} clip={{x,y,width:side,height:side}}>
    <Sprite {...coords} image={page} sampling={sampling}/>
    {p.owner!==undefined&&mask&&<Sprite {...coords} image={mask} sampling={sampling}>
      <ColorMatrix matrix={tintMatrices[p.owner]}/>
    </Sprite>}
   </Group>
 </Group>
})
function Capital({skin,p,side}:{skin:string,p:Plot,side:number}){
 const {calm,reduced}=useScreen()
 const t=useTimeline(1600,!calm&&!reduced,true,12)
 const path='celestial/'+skin
 return <View style={{position:'absolute',left:p.x-side*.5,top:p.y-side*.60-(p.lift||0)}} pointerEvents="none">
  {calm||reduced?<Pic name={path} size={side}/>:<Frame name={path+'-loop'} size={side} index={Math.floor(t*16)%16} rows={4}/>}
 </View>
}

// The seam between neighboring Blender tiles is short. Trace just the approach
// to the selected plot, below the scores, without suggesting a path through fog.
function Approach({from,to,side}:{from:Plot,to:Plot,side:number}){
 const count=Math.max(3,Math.round(Math.hypot(from.x-to.x,from.y-to.y)*.52/10))
 const diameter=Math.max(5,Math.min(8,side*.069))
 const dx=to.x-from.x,dy=to.y-from.y
 const arc=dy===0?0:Math.sign(dy)*side*.105
 return <View pointerEvents="none" style={fill} testID={'approach-'+from.id+'-'+to.id}>
  {Array.from({length:count},(_,i)=>{
    const t=.29+.42*i/(count-1),d=diameter*(.8+.4*i/(count-1)),bend=arc*Math.sin(Math.PI*t)
    return <View key={i} style={{position:'absolute',left:from.x+dx*t-Math.sign(dx)*Math.abs(bend)-d/2,
      top:from.y+dy*t+side*.095+bend-d/2-(from.lift??0)*(1-t)-(to.lift??0)*t,width:d,height:d,borderRadius:d/2,
      backgroundColor:i===count-1?'#FFFBE4':gold,borderWidth:1.2,borderColor:'#783308',
      boxShadow:'0 1px 2px #241238AA'}}/>
  })}
 </View>
}

export function MapScores({allScores,toggleScores,compact,suggested}:{
 allScores:boolean,toggleScores:(v:boolean)=>void,compact?:boolean,suggested?:boolean
}){
 const locale=useScreen().locale??'en'
 const label=wordsFor(locale)('scores')
 const hint=suggested?{
   en:'The dot marks a game that helps you unlock outfits.',
   bs:'Tačka označava igru koja pomaže u otključavanju odjeće.',
   hr:'Točka označava igru koja pomaže u otključavanju odjeće.',
   sr:'Тачка означава игру која помаже у откључавању одеће.'
 }[locale]:undefined
 return <Tap feedback="toggle" testID="map-scores" label={label} hint={hint} verbatim selected={allScores}
   onPress={()=>toggleScores(!allScores)}
   style={{...center,height:44,...(compact?{width:44}:{paddingHorizontal:10})}}>
   <View pointerEvents="none" style={center}>
    {compact?<IslandMark name="scores"/>:<T verbatim title size={15} color={allScores?'#79F3D8':'#FFF9EB'}>{label}</T>}
    {allScores&&<View style={{position:'absolute',bottom:-5,width:19,height:3,borderRadius:2,backgroundColor:'#66E4CE'}}/>}
   </View>
 </Tap>
}

// The suggested score replaces the grove’s second plaque. Keep the way
// home visible everywhere else and preserve every plot’s spoken score.
function companion(tiles:Plot[]){
 const grove=7
 if(!tiles[grove]?.active)return grove
 const next=tiles.find(p=>p.suggestion)
 if(next)return next.id
 for(let step=1;step<tiles.length;step++){
   const p=tiles[(grove-step+tiles.length)%tiles.length]
   if(p.owner==null&&p.score!=null)return p.id
 }
 return undefined
}

const PlotControl=React.memo(function PlotControl({p,side,select,badges,home,showScore}:{
 p:Plot,side:number,select?:(tile:Plot)=>void,badges:boolean,home:boolean,showScore:boolean
}){
 const {locale='en',large}=useScreen()
 const {active,golden,owner,capital,cloud}=p
 const owned=owner!=null,team=owned?crewColors[owner]:ink
 const tag=golden?'✦':capital?'★':owned?symbols[owner]:''
 const title=translate(locale,cloud?'Scout':p.name??'Hex')
 const ordinal=home?({en:'Plot',bs:'Polje',hr:'Polje',sr:'Поље'}[locale]+' '+(p.id+1)):''
 const label=[title,ordinal,!cloud&&p.score!=null?String(p.score):'',golden?translate(locale,'Golden hex'):'',
   !cloud&&p.crew?translate(locale,p.crew):'',p.suggestion].filter(Boolean).join(' · ')
 const compact=side<91
 const font=(compact?active?17:15:active?19:15)*(large?1.16:1)
 const stroke=home?1:active?2:1.25
 const height=Math.ceil(font)+2+2*stroke
 const lift=p.lift??0,raised=lift>.5,flip=p.flip??1
 const marker=cloud||!badges||p.score==null
 const reach=p.reach??0
 // The physical score sits on the near lip, across the next row's rectangular
 // hit area. Put it above all rows with the same action and just one a11y stop.
 const size=badges?Math.min(side*.40,46):side*.43
 const hit={left:p.x-side*.4435,width:side*.887}
 const bottom=(badges?.158:.206)*side
 // A finger may leave a narrow row and return before release. Pressable
 // otherwise treats that swipe as a second tap, which can launch a game.
 const down=React.useRef<{x:number,y:number,cancelled:boolean}|null>(null)
 type Point={nativeEvent:{pageX:number,pageY:number}}
 function begin({nativeEvent:e}:Point){
   down.current={x:e.pageX,y:e.pageY,cancelled:false}
 }
 function move({nativeEvent:e}:Point){
   const start=down.current
   if(start&&Math.hypot(e.pageX-start.x,e.pageY-start.y)>10)start.cancelled=true
 }
 function cancel(){if(down.current)down.current.cancelled=true}
 const guard=!home?{}:Platform.OS==='web'?{
  onPointerDown:(event:import('react-native').PointerEvent)=>{
   begin(event)
   const el=event.currentTarget as unknown as HTMLElement
   el.setPointerCapture?.(event.nativeEvent.pointerId)
  },
  onPointerMove:move,onPointerUp:move,onPointerCancel:cancel
 }:{onTouchStart:begin,onTouchMove:move,onTouchCancel:cancel}
 const press=(event:import('react-native').GestureResponderEvent)=>{
  const keyboard=Platform.OS==='web'&&(event.nativeEvent as {detail?:number}).detail===0
  const skip=down.current?.cancelled&&!keyboard
  down.current=null
  if(!skip)select?.(p)
 }
 return <>
   <Pressable testID={'plot-'+p.id} accessibilityRole="button" accessibilityLabel={label}
    {...(Platform.OS==='web'?{'aria-pressed':!!active}:{accessibilityState:{selected:!!active}})}
    {...guard} disabled={!select} onPress={press}
    style={{...hit,position:'absolute',top:p.y+bottom-side*.412-reach,
      height:side*.412+reach,alignItems:'center'}}>
    {!showScore&&p.suggestion&&<View pointerEvents="none" testID="map-suggestion" style={{
      position:'absolute',bottom:1,width:13,height:13,borderRadius:7,backgroundColor:'#66E4CE',borderWidth:2.5,borderColor:'#0B203D'}}/>}
    {marker&&(active||golden?<View pointerEvents="none" style={{...center,position:'absolute',bottom:bottom-size*.5,
       width:size,height:size,borderRadius:size*.5,borderColor:active?gold:'#FFF8DD',borderWidth:badges?2:3,
       backgroundColor:active?ink:'#57370F',boxShadow:active?'0 0 10px 3px #FFE669':'0 2px 1px #2C182C'}}>
       <Pic name={golden?'icons/crown':cloud?'icons/scout':'icons/banner'} size={size*.79}/>
     </View>:!badges&&owned?<View pointerEvents="none" style={{...center,position:'absolute',bottom:bottom-size*.4,
       minWidth:size*.8,height:size*.8,borderRadius:size*.4,backgroundColor:team,borderColor:gold,borderWidth:2}}>
       <T title color={white} size={size*.48}>{tag}</T>
     </View>:null)}
   </Pressable>
   {showScore&&!marker&&<View pointerEvents="box-none" style={{...hit,position:'absolute',alignItems:'center',
       top:p.y+side*.146-height*.5-lift,zIndex:active?3:raised?2:1}}>
    <Pressable testID={'score-'+p.id} accessible={false} focusable={false} tabIndex={-1}
      aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" disabled={!select}
      {...guard} onPress={press} style={{
       minWidth:compact?26:29,paddingHorizontal:compact?3:4,height,borderWidth:stroke,
       borderColor:active||golden?'#FFF4BB':p.suggestion?'#66E4CE':owned?'#91F5E5':home?'#BDD1E966':'#C2DEFB96',borderRadius:12,
       backgroundColor:active?'#FFD45F':owned?team:home?'#101E39F7':'#0F213DF0',...center,flexDirection:'row',gap:compact?2:3,
       opacity:.14+.86*flip,transform:[{scale:.8+.2*flip}],
       boxShadow:active?'0 1px 6px 2px #21203F99':raised?'0 0 8px 3px #FFF69E':'0 2px 4px #0C213878'}}>
       {p.suggestion&&<View pointerEvents="none" testID="map-suggestion" style={{
         width:8,height:8,borderRadius:4,backgroundColor:active?ink:'#66E4CE',marginHorizontal:1}}/>}
       {!!tag&&<T title size={15} color={active?team:golden?gold:white}
          style={{fontSize:Math.round(font*.77),lineHeight:Math.ceil(font)+1}}>{tag}</T>}
       <T title={active} size={15} color={active?ink:white} style={{letterSpacing:-.3,fontSize:font,lineHeight:Math.ceil(font)+1}}>{p.score}</T>
    </Pressable>
   </View>}
 </>
})

// The bamboo lip sits between the two scores on the row behind the grove.
// Open the petals from the same point after the tile lands. No idle timeline.
const GroveBloom=React.memo(function GroveBloom({plot,side,open}:{plot:Plot,side:number,open:number}){
 const size=Math.max(14,Math.min(28,side*.24))
 const spread=open*open*(3-2*open)
 const scale=.32+.68*spread
 return <View testID="grove-bloom" pointerEvents="none" aria-hidden accessibilityElementsHidden
   importantForAccessibility="no-hide-descendants" style={{position:'absolute',width:size,height:size,
    left:plot.x-size/2,top:plot.y-(plot.lift??0)-side*.236-size/2,
    opacity:Math.min(1,open*5),transform:[{translateY:size*(1-scale)*.38},{scale}]}}>
   <View style={{position:'absolute',width:'86%',height:'56%',top:'45%',left:'7%',borderRadius:size,
     backgroundColor:'#084D51',transform:[{rotate:'-12deg'}]}}/>
   {[-2,2,-1,1,0].map(i=><View key={i} style={{...fill,alignItems:'center',
     transform:[{rotate:(i*(25+47*spread)-9)+'deg'}]}}>
     <View style={{width:'49%',height:'61%',borderRadius:size*.28,backgroundColor:'#B02759',
       alignItems:'center'}}>
      <View style={{width:'91%',height:'86%',borderRadius:size*.25,backgroundColor:'#FFF3D9',
        alignItems:'center',justifyContent:'flex-end'}}>
       <View style={{width:'76%',height:'68%',borderRadius:size*.2,backgroundColor:'#FF7989'}}/>
      </View>
     </View>
   </View>)}
   <View style={{...fill,...center}}>
    <View style={{...center,width:'38%',height:'38%',borderRadius:size,backgroundColor:'#A63834'}}>
     <View style={{width:'69%',height:'69%',borderRadius:size,backgroundColor:'#FFDA4E'}}/>
    </View>
   </View>
 </View>
})

type Props={tiles:Plot[],side:number,select?:(tile:Plot)=>void,badges?:boolean,allScores?:boolean,route?:number[],children?:React.ReactNode,
 grovePhase?:number,
 viewport?:(board:React.ReactNode,notice:React.ReactNode)=>React.ReactElement}
export const MapReady=React.createContext<((value:boolean)=>void)|undefined>(undefined)

function sheet(p:Plot,size:string){
 if(p.cloud)return 'mist'
 if(p.skin)return ''
 if(p.plain!=null)return 'valley-'+Math.floor(p.plain/8)
 return size+'-'+(p.variant??0)
}
function mask(p:Plot){
 return !p.cloud&&!p.skin&&p.plain==null&&p.owner!==undefined?'mask-256-'+(p.variant??0):''
}

export function Island(props:Props){
 const size=props.side<72?'128':'256'
 const manifest=[...new Set(props.tiles.flatMap(p=>[sheet(p,size),mask(p)]).filter(Boolean))].sort().join(',')
 // Keep the canvas mounted while layers change. An old completion can never
 // supply the new selection's controls, even after a rapid A → B → A switch.
 return <Surface {...props} size={size} manifest={manifest}/>
}

// This effect belongs to Skia's reconciler. Getting image bytes in React
// alone doesn't mean the picture containing those images has been committed.
function Recorded({notify}:{notify:()=>void}){
 React.useEffect(()=>{
   // Skia schedules its picture flush in a microtask after committing the
   // reconciler tree. Publish hit targets on that picture's frame boundary.
   const frame=requestAnimationFrame(notify)
   return ()=>cancelAnimationFrame(frame)
 },[notify])
 return null
}
function Surface({tiles,side,select,badges=true,allScores=true,route,children,size,manifest,viewport,grovePhase}:Props&{size:string,manifest:string}){
 const report=React.useContext(MapReady)
 const home=!!report&&tiles.length===14
 // Keep unchanged badges out of the capture animation, but always dispatch
 // input to the latest committed selection, even after a rapid plot change.
 const onSelect=React.useRef(select)
 React.useLayoutEffect(()=>{onSelect.current=select},[select])
 const choose=React.useCallback((plot:Plot)=>onSelect.current?.(plot),[])
 const [useSkia,preferSkia]=React.useReducer(()=>true,false)
 const personal=Platform.OS==='web'&&home&&!useSkia&&size==='256'&&manifest.split(',').length<=3&&
   typeof createImageBitmap==='function'&&typeof ResizeObserver==='function'&&!tiles.some(p=>p.skin||p.cloud)
 const [attempt,retry]=React.useReducer(n=>n+1,0)
 const [data,update]=React.useState<{key:string,images?:Sheets}>()
 const [drawn,mark]=React.useState<Sheets>()
 const [slow,showLoading]=React.useState(false)
 React.useLayoutEffect(()=>{
   report?.(false)
   showLoading(false)
   update(undefined)
   const delay=setTimeout(()=>showLoading(true),500)
   const release=acquireSheets(manifest?manifest.split(','):[],size==='128',
     images=>{clearTimeout(delay);update({key:manifest,images})},
     ()=>{clearTimeout(delay);update({key:manifest})},personal?'personal':false)
   return ()=>{clearTimeout(delay);release()}
 },[manifest,size,attempt,report,personal])
 const images=data?.key===manifest?data.images:undefined
 const useBitmap=React.useMemo(()=>personal&&(!images||fullSheets(images)),[personal,images])
 const visible=!!images&&drawn===images
 const notify=React.useCallback(()=>mark(images),[images])
 React.useLayoutEffect(()=>{if(visible)report?.(true)},[visible,report])
 const {locale,calm,reduced}=useScreen()
 // Keep recovery tied to this exact sheet request, even when the camera moves.
 let notice:React.ReactNode=null
 const failed=data?.key===manifest&&!images
 if(failed){
   const label={en:'Reload island',bs:'Učitaj otok ponovo',hr:'Ponovno učitaj otok',sr:'Учитај острво поново'}[locale??'en']
   notice=<Tap testID="island-retry" verbatim face="blue" label={label} onPress={retry}
     style={{...center,maxWidth:'100%',paddingHorizontal:14,paddingVertical:8,minHeight:52}}>
     <T title verbatim color="#FFF9EB">{label}</T>
   </Tap>
 }else if(slow&&!images){
   notice=<View pointerEvents="none" testID="island-loading" accessibilityLiveRegion="polite"
     style={{backgroundColor:'#101E39F5',borderRadius:16,paddingVertical:12,paddingHorizontal:16,maxWidth:'100%'}}>
     <T verbatim color="#FFF9EB">
       {{en:'Loading island…',bs:'Učitavanje otoka…',hr:'Učitavanje otoka…',sr:'Учитавање острва…'}[locale??'en']}
     </T>
   </View>
 }
 const grove=home&&grovePhase!=null&&tiles[7].owner!=null&&!tiles[7].cloud?tiles[7]:undefined
 const open=calm||reduced?1:Math.min(1,((grovePhase??0)-650)/350)
 const contextual=home&&!allScores
 const other=contextual?companion(tiles):undefined
 const layers=[...tiles].sort((a,b)=>a.y-b.y)
 const board=failed?null:<View style={fill} pointerEvents="box-none">
   {Platform.OS==='web'&&home&&!visible&&!(useBitmap&&images)&&!layers.some(p=>p.cloud||p.skin)&&
     <MapLoading key={manifest} layers={layers} side={side} source={p=>sheet(p,size)}/>}
   {useBitmap?images&&<PersonalTerrain layers={layers} side={side} images={images} source={p=>sheet(p,size)}
      mask={mask} matrices={tintMatrices} ready={notify} fallback={preferSkia}/>:<Canvas style={fill} pointerEvents="none">
    {images&&layers.map(p=>!p.cloud&&p.skin?null:<TileArt key={p.id} p={p} side={side}
      page={images.get(sheet(p,size))!} mask={images.get(mask(p))} mist={badges?.64:.86}/>)}
    {images&&<Recorded notify={notify}/>}
   </Canvas>}
   {visible&&<>
   {grove&&open>0&&<GroveBloom plot={grove} side={side} open={open}/>}
   {layers.filter(p=>p.skin&&!p.cloud).map(p=><Capital p={p} key={p.id} skin={p.skin!} side={side}/>)}
   {children}
   {badges&&route?.slice(1).map((id,i)=><Approach key={id} from={tiles[route[i]]} to={tiles[id]} side={side}/>)}
   {(select||badges)&&layers.map(p=><PlotControl home={home} key={p.id} p={p} side={side}
      showScore={!contextual||!!p.active||p.id===other} badges={badges} select={select?choose:undefined}/>)}
   </>}
 </View>
 if(viewport)return viewport(board,notice)
 return <>{board}{notice&&<View pointerEvents="box-none" style={{...fill,...center}}>{notice}</View>}</>
}
