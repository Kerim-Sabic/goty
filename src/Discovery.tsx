import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {AccessibilityInfo,Image,Platform,View,type GestureResponderEvent,type PointerEvent} from 'react-native'
import {Asset} from 'expo-asset'
import {MeasureGrip} from './MeasureGrip'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {discoveryValue,generateDiscovery,reviewDiscovery,type DiscoveryItem,type DiscoveryMark} from '../packages/game-core/discovery'
import {discoveryShelf,discoveryIds} from './discoveryShelf'
import {staffText} from './StaffCopy'
import {SkyWorld} from './Realms'
import {Back,navy} from './Chrome'
import {IconFace,Pic,T,Tap,center,fill,gold,ink,row,spread,useScreen,white} from './ui'

const web=Platform.OS==='web'
const sea='#77F4D4',ice='#CDDEF4'
const text={
 en:{estimate:'Estimate',title:'Discovery',lock:'Lock size',reveal:'Reveal all',next:'Next pair',again:'New three',hint:'Drag to resize · Reveal after 3',total:'Average',error:'Error',ratio:'True ratio'},
 bs:{estimate:'Procjena',title:'Otkriće',lock:'Potvrdi',reveal:'Otkrij sve',next:'Sljedeći par',again:'Nova tri',hint:'Povuci · Otkrij nakon 3',total:'Prosjek',error:'Greška',ratio:'Pravi omjer'},
 hr:{estimate:'Procjena',title:'Otkriće',lock:'Potvrdi',reveal:'Otkrij sve',next:'Sljedeći par',again:'Nova tri',hint:'Povuci · Otkrij nakon 3',total:'Prosjek',error:'Pogreška',ratio:'Pravi omjer'},
 sr:{estimate:'Процена',title:'Откриће',lock:'Потврди',reveal:'Откриј све',next:'Следећи пар',again:'Нова три',hint:'Повуци · Откриј после 3',total:'Просек',error:'Грешка',ratio:'Прави однос'},
}
type Piece=typeof discoveryShelf[number]
const pieces=new Map(discoveryShelf.map(x=>[x.id,x]))
const number=(n:number,l:Locale)=>String(+n.toFixed(2)).replace('.',l==='en'?'.':',')
const measure=(m:number,l:Locale)=>m<1?number(m*100,l)+' cm':number(m,l)+' m'
const signed=(ratio:number,l:Locale)=>{
 const delta=(ratio-1)*100
 return (Math.abs(delta)<.005?'':delta>0?'+':'−')+number(Math.abs(delta),l)+'%'
}
const hand=web?{touchAction:'none',userSelect:'none',cursor:'pointer'} as const:{}
type Drag={id:number,x:number,y:number,before:number,rail:boolean,origin:number,axis?:'x'|'y'}

function useRuler(span:number){
 const [p,setP]=useState(.5),current=useRef(.5),drag=useRef<Drag|null>(null)
 const railWidth=useRef(1)
 function change(next:number){
   current.current=Math.min(1,Math.max(0,next))
   setP(current.current)
 }
 function cancel(){
   if(drag.current)change(drag.current.before)
   drag.current=null
 }
 function start(id:number,x:number,y:number,rail:boolean,localX:number){
   if(drag.current)return false
   drag.current={id,x,y,before:current.current,rail,origin:localX-18}
   if(rail)change((localX-18)/railWidth.current)
   return true
 }
 function move(id:number,x:number,y:number,last=false){
   const d=drag.current
   if(!d||d.id!==id)return
   if(last)drag.current=null
   const dx=x-d.x,dy=d.y-y
   if(d.rail){change((d.origin+dx)/railWidth.current);return}
   if(!d.axis){
     if(Math.max(Math.abs(dx),Math.abs(dy))<3)return
     d.axis=Math.abs(dx)>Math.abs(dy)?'x':'y'
   }
   change(d.before+(d.axis==='x'?dx:dy)/span)
 }
 function input(rail:boolean){
   if(web)return {
     onPointerDown:(e:PointerEvent)=>{
       const t=e.currentTarget as unknown as HTMLElement,v=e.nativeEvent
       if(v.button===0&&start(v.pointerId,v.clientX,v.clientY,rail,v.clientX-t.getBoundingClientRect().left)){
         t.setPointerCapture(v.pointerId)
         if(rail)t.focus({preventScroll:true})
       }
     },
     onPointerMove:({nativeEvent:v}:PointerEvent)=>move(v.pointerId,v.clientX,v.clientY),
     onPointerUp:({nativeEvent:v}:PointerEvent)=>move(v.pointerId,v.clientX,v.clientY,true),
     onPointerCancel:cancel,
   }
   return {
     onStartShouldSetResponder:()=>!drag.current,
     onResponderGrant:({nativeEvent:v}:GestureResponderEvent)=>start(v.identifier,v.pageX,v.pageY,rail,v.locationX),
     onResponderMove:({nativeEvent:v}:GestureResponderEvent)=>move(v.identifier,v.pageX,v.pageY),
     onResponderRelease:({nativeEvent:v}:GestureResponderEvent)=>move(v.identifier,v.pageX,v.pageY,true),
     onResponderTerminate:cancel,
   }
 }
 const nudge=(n:number)=>{if(!drag.current)change(current.current+n/420)}
 useEffect(()=>{
   if(!web)return
   const key=(e:KeyboardEvent)=>{
     if(e.key==='Escape')cancel()
     if(e.ctrlKey||e.altKey||e.metaKey||drag.current||document.activeElement?.getAttribute('data-testid')!=='discovery-rail')return
     switch(e.key){
       case 'ArrowRight':case 'ArrowUp':nudge(e.shiftKey?.1:1);break
       case 'ArrowLeft':case 'ArrowDown':nudge(e.shiftKey?-.1:-1);break
       case 'PageUp':nudge(70);break
       case 'PageDown':nudge(-70);break
       case 'Home':change(0);break
       case 'End':change(1);break
       case 'r':case 'R':change(.5);break
       default:return
     }
     e.preventDefault()
   }
   window.addEventListener('keydown',key)
   window.addEventListener('blur',cancel)
   window.addEventListener('resize',cancel)
   document.addEventListener('visibilitychange',cancel)
   return ()=>{
     window.removeEventListener('keydown',key)
     window.removeEventListener('blur',cancel)
     window.removeEventListener('resize',cancel)
     document.removeEventListener('visibilitychange',cancel)
   }
 },[])
 return {p,current,drag,input,nudge,railWidth}
}

function Ruler({control,item,l}:{control:ReturnType<typeof useRuler>,item:DiscoveryItem,l:Locale}){
 const {p,nudge,input,railWidth}=control
 const [focused,focus]=useState(false)
 const v=discoveryValue(item.start,p),label=measure(v,l)
 const button=(dir:number)=><Tap verbatim testID={dir>0?'discovery-plus':'discovery-minus'}
   label={staffText(l,dir>0?'bigger':'smaller')+' · '+measure(discoveryValue(item.start,p+dir/420),l)}
   style={center} disabled={dir>0?p===1:p===0} onPress={()=>nudge(dir)}>
   <IconFace size={44}><T title verbatim color={white} size={23}>{dir>0?'+':'−'}</T></IconFace>
 </Tap>
 return <View style={{...row,gap:4}}>
   {button(-1)}
   <View accessible accessibilityRole="adjustable" testID="discovery-rail" tabIndex={0}
     accessibilityLabel={pieces.get(item.id)!.name[l]+' · '+staffText(l,'drag')}
     accessibilityValue={{min:item.start/8,max:item.start*8,now:v,text:label}}
     aria-valuemin={item.start/8} aria-valuemax={item.start*8} aria-valuenow={v} aria-valuetext={label}
     accessibilityActions={[{name:'increment'},{name:'decrement'}]}
     onAccessibilityAction={e=>nudge(e.nativeEvent.actionName==='increment'?1:-1)}
     {...input(true)} {...(web?{onFocus:()=>focus(true),onBlur:()=>focus(false)}:{})}
     onLayout={e=>{railWidth.current=Math.max(1,e.nativeEvent.layout.width-36)}}
     style={{flex:1,height:46,justifyContent:'center',borderWidth:2,borderRadius:22,borderColor:focused?gold:'transparent',...hand}}>
     <View pointerEvents="none" style={{marginHorizontal:16,height:6,borderRadius:3,backgroundColor:'#496580'}}>
       <View style={{height:6,borderRadius:3,width:`${p*100}%`,backgroundColor:sea}}/>
       {[1,2,3,4,5].map(i=><View key={i} style={{position:'absolute',left:`${i*100/6}%`,width:1,top:i===3?-3:0,height:i===3?12:6,backgroundColor:i===3?ice:ink}}/>)}
       <View style={{position:'absolute',top:-13,left:`${p*100}%`,marginLeft:-16}}>
         <MeasureGrip/>
       </View>
     </View>
   </View>
   {button(1)}
 </View>
}

function shape(x:Piece){
 const span=x.axis==='height'?x.height:x.width
 return {w:x.width/span,h:x.height/span,side:768/span}
}

function Figure({piece,side,at,floor,id,load,fail}:{
 piece:Piece,side:number,at:number,floor:number,id:string,load:()=>void,fail:()=>void
}){
 const uri=useMemo(()=>web?Asset.fromModule(piece.source).uri:'',[piece.source])
 return <View testID={id} style={{position:'absolute',width:side,height:side,left:at-side/2,bottom:floor-side*46/768}}>
   {web?<img alt="" draggable={false} src={uri} onLoad={load} onError={fail}
     style={{display:'block',width:'100%',height:'100%',pointerEvents:'none'}}/>:
     <Image source={piece.source} accessible={false} resizeMode="contain" fadeDuration={0} onLoad={load} onError={fail} style={{width:side,height:side}}/>}
 </View>
}

function Stage({item,l,value,control,review,loaded,fail}:{
 item:DiscoveryItem,l:Locale,value:number,control:ReturnType<typeof useRuler>,review:boolean,loaded:(bit:number)=>void,fail:()=>void
}){
 const [box,setBox]=useState({w:300,h:200})
 const a=pieces.get(item.referenceId)!,b=pieces.get(item.id)!
 const left=shape(a),right=shape(b)
 const {w,h}=box,floor=Math.min(w*.18,h*.22),room=h-floor-6
 const ratio=value/item.referenceMeters
 // One scale for both visible spans. The artwork has a transparent 46px foot.
 const unit=Math.min(room/left.h,room/(right.h*ratio),w*.409/left.w,w*.409/(right.w*ratio))
 const caption=(x:Piece,color:string)=><View style={{flex:1,...center}}>
   <T testID={x===a?'discovery-reference-name':'discovery-subject-name'} title verbatim color={color} size={16} lines={2}>{x.name[l]}</T>
   <T verbatim color={ice} size={15}>{staffText(l,x.axis as 'height'|'diameter'|'length')}</T>
 </View>
 return <View style={{flex:1}}>
   <View style={{...row,backgroundColor:'#0D203BE8',paddingHorizontal:5,paddingVertical:4,gap:6}}>
     {caption(a,sea)}{caption(b,review?white:gold)}
   </View>
   <View testID="discovery-stage" {...(review?{}:control.input(false))}
     style={{flex:1,overflow:'hidden',...(review?{}:hand)}} onLayout={e=>{
       const {width,height}=e.nativeEvent.layout
       if(width>0&&height>0)setBox({w:width,h:height})
     }}>
     <View pointerEvents="none" style={fill}>
       <Pic name="icons/dais" size={w*1.06} style={{position:'absolute',height:w*.56,left:-w*.03,bottom:floor-w*.29}}/>
       <LinearGradient colors={['#0D203B00',navy]} style={{position:'absolute',width:w,bottom:0,height:floor*.58}}/>
       <Figure piece={a} side={unit*left.side} at={w*.272} floor={floor} id="discovery-reference" load={()=>loaded(1)} fail={fail}/>
       <Figure piece={b} side={unit*ratio*right.side} at={w*.728} floor={floor} id="discovery-subject" load={()=>loaded(2)} fail={fail}/>
     </View>
   </View>
 </View>
}

function Action({id,label,run,disabled=false,small=false}:{id:string,label:string,run:()=>void,disabled?:boolean,small?:boolean}){
 return <Tap raised verbatim testID={'discovery-'+id} label={label} disabled={disabled} onPress={run}
   style={{minHeight:small?48:58,paddingHorizontal:6,flexGrow:1,flexBasis:0}}>
   <T verbatim title size={small?17:20} lines={2}>{label}</T>
 </Tap>
}

type PanelProps={l:Locale,item:DiscoveryItem,index:number,mark?:DiscoveryMark,score?:number,exit:()=>void,
 lock:(value:number)=>void,next:()=>void,again:()=>void,keyboard:React.MutableRefObject<boolean>}

function Panel({l,item,index,mark,score,exit,lock,next,again,keyboard}:PanelProps){
 const {w,h}=useScreen(),c=text[l],side=w>=520&&h<530
 const compact=side||h<620,dock=side?Math.min(310,Math.round(w*.44)):w
 const control=useRuler(Math.max(120,Math.min(360,(side?w-dock:w)*.78)))
 const value=mark?.meters??discoveryValue(item.start,control.p)
 const [ready,load]=useState(0),[failed,fail]=useState(false),[attempt,retry]=useState(0)
 const committed=useRef(false)
 // A second touch on the old lock should not submit an unseen comparison.
 // A deliberate adjustment always makes the new lock available immediately.
 const [guard,hold]=useState(index>0&&!mark)
 useEffect(()=>{
   if(!guard)return
   if(control.p!==.5){hold(false);return}
   const timer=setTimeout(()=>hold(false),245)
   return ()=>clearTimeout(timer)
 },[guard,control.p])
 useEffect(()=>{
   if(ready===3||failed)return
   const timeout=setTimeout(()=>fail(true),8000)
   return ()=>clearTimeout(timeout)
 },[attempt,ready,failed])
 const focusId=mark?'discovery-next':'discovery-rail'
 const label=pieces.get(item.id)!.name[l]
 useLayoutEffect(()=>{
   if(web&&keyboard.current)document.querySelector<HTMLElement>('[data-testid="'+focusId+'"]')?.focus({preventScroll:true})
 },[focusId,keyboard])
 useEffect(()=>{
   if(Platform.OS==='ios')AccessibilityInfo.announceForAccessibility(label+', '+(index+1)+'/3'+
     (mark?', '+staffText(l,'actual')+' '+measure(mark.meters,l)+', '+c.error+' '+signed(mark.ratio,l):''))
 },[index,mark,label,l,c])
 function commit(){
   if(guard||ready!==3||failed||control.drag.current||committed.current)return
   committed.current=true
   lock(discoveryValue(item.start,control.current.current))
 }
 const head=<View style={{...spread,paddingHorizontal:6,minHeight:compact?44:56,backgroundColor:navy}}>
   <Back testID="discovery-exit" onPress={exit}/>
   {mark?<View accessible accessibilityLabel={c.total+' '+score+'/100'} style={{...row,gap:5}}>
     <Pic name="icons/medal" size={21}/><T testID="discovery-score" title verbatim color={gold} size={18}>{score}/100</T>
   </View>:<T verbatim title color={gold} size={side?17:21}>{c.title}</T>}
   <View style={{...row,minWidth:44}}><T verbatim title color={white} testID="discovery-step" size={16}>{index+1}/3</T></View>
 </View>
 const column=(title:string,id:string,s:string,color:string)=><View style={{flex:1,...center}}>
   <T verbatim color={ice} size={15} lines={1}>{title}</T>
   <T verbatim title color={color} size={side?16:compact?19:23} lines={1} testID={id}>{s}</T>
 </View>
 const ratio=mark?Math.max(value/item.start,item.start/value):1
 const relation=value>=item.start?'1   :   '+number(ratio,l):number(ratio,l)+'   :   1'
 return <View testID={mark?'discovery-review':'discovery-estimate'} style={{flex:1,flexDirection:side?'row':'column'}}>
   {!side&&head}
   <Stage key={attempt} item={item} value={value} l={l} control={control} review={!!mark}
     loaded={bit=>load(mask=>mask|bit)} fail={()=>fail(true)}/>
   <View style={{width:dock,justifyContent:'center',backgroundColor:navy,paddingBottom:side?3:compact?8:16}}>
     {side&&head}
     <View style={{gap:side?3:compact?7:12,paddingHorizontal:side?6:12}}>
       <View style={{...row,paddingVertical:side?1:4}}>
         {column(staffText(l,'ruler'),'discovery-known',measure(item.start,l),sea)}
         <View style={{width:1,height:34,backgroundColor:'#4A6482'}}/>
         {column(mark?staffText(l,'actual'):c.estimate,mark?'discovery-truth':'discovery-size',measure(value,l),mark?white:gold)}
       </View>
       {failed?<View style={row}>
         <Action id="retry" label={staffText(l,'retry')} small run={()=>{load(0);fail(false);retry(n=>n+1)}}/>
       </View>:mark?<View style={{gap:side?3:8}}>
         <View style={{...row,backgroundColor:'#1C3957',paddingVertical:side?1:4,borderRadius:12}}>
           {column(c.estimate,'discovery-guess',measure(mark.guess,l),gold)}
           <View style={{width:1,height:34,backgroundColor:'#4A6482'}}/>
           {column(c.error,'discovery-error',signed(mark.ratio,l),white)}
         </View>
         <View style={{...row,gap:8}} accessible accessibilityLabel={c.ratio+' '+relation}>
           <T verbatim size={15} color={ice}>{c.ratio}</T>
           <T verbatim title size={16} color={sea} testID="discovery-ratio">{relation}</T>
         </View>
         <View style={{...row,gap:6}}>
           <Tap verbatim face="blue" testID="discovery-next" label={c.next} onPress={next} style={{flex:1,minHeight:side?48:58}}>
             <T title verbatim color={white} size={15} lines={2}>{c.next}</T>
           </Tap>
           <Action id="again" label={c.again} run={again} small={compact}/>
         </View>
       </View>:<>
         <Ruler control={control} item={item} l={l}/>
         <View style={row}>
           <Action id="lock" label={ready!==3?staffText(l,'wait'):index===2?c.reveal:c.lock} small={compact} disabled={guard||ready!==3} run={commit}/>
         </View>
         <T verbatim color={ice} size={15} lines={1}>{c.hint}</T>
       </>}
     </View>
   </View>
 </View>
}

export function Discovery({seed,onExit}:{seed:number,onExit:()=>void}){
 return <Session key={seed} seed={seed} onExit={onExit}/>
}
function Session({seed,onExit}:{seed:number,onExit:()=>void}){
 const {locale,navigationLocale}=useScreen(),l=locale??navigationLocale??'en'
 const [deal,setDeal]=useState(seed),[answers,setAnswers]=useState<number[]>([]),[page,setPage]=useState(0)
 const keyboard=useRef(false)
 const round=useMemo(()=>generateDiscovery(deal,discoveryShelf,discoveryIds),[deal])
 const review=useMemo(()=>answers.length===3?reviewDiscovery(round,discoveryShelf,answers):null,[round,answers])
 const index=review?page:answers.length
 useEffect(()=>{
   if(!web)return
   const down=(e:KeyboardEvent)=>{
     keyboard.current=true
     if(e.repeat&&(e.key==='Enter'||e.key===' '))e.preventDefault()
   }
   const touch=()=>{keyboard.current=false}
   window.addEventListener('keydown',down,true)
   window.addEventListener('pointerdown',touch,true)
   return ()=>{
     window.removeEventListener('keydown',down,true)
     window.removeEventListener('pointerdown',touch,true)
   }
 },[])
 return <View testID="discovery" {...(web?{dataSet:{discoverySeed:String(deal)}}:{})} style={{flex:1,backgroundColor:navy}}>
   <View pointerEvents="none" style={[fill,{overflow:'hidden'}]}><SkyWorld world={1} flight={false}/></View>
   <Panel key={deal+'-'+(review?'review':'turn')+index} item={round.items[index]} l={l} index={index}
     mark={review?.marks[index]} score={review?.score} keyboard={keyboard} exit={onExit}
     lock={v=>setAnswers([...answers,v])} next={()=>setPage((page+1)%3)}
     again={()=>{setAnswers([]);setPage(0);setDeal((deal+1)>>>0)}}/>
 </View>
}
