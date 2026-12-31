import React,{useEffect,useRef,useState} from 'react'
import {Platform,View,type PointerEvent,type GestureResponderEvent} from 'react-native'
import type {Locale} from '../packages/game-core/common'
import {RANGE,lattice,nudge,positionOf,valueAt} from '../packages/game-core/scaleTrial'
import {IconFace,Pic,T,Tap,center,gold,ink,row,white} from './ui'
import {fx} from './sound'
import {measure,staffText} from './StaffCopy'

const web=Platform.OS==='web'
const dragStyle=web?{touchAction:'none',userSelect:'none',cursor:'pointer'} as const:{}
type Drag={id:number,x:number,y:number,start:number,rail:boolean,axis?:'x'|'y'}
export function useMeasure(start:number,width:number){
 const [value,show]=useState(start),current=useRef(start)
 const [fine,toggle]=useState(false)
 const drag=useRef<Drag|null>(null),last=useRef(0)
 function change(next:number,sound=false){
   if(current.current===next)return
   current.current=next
   show(next)
   if(sound&&Date.now()-last.current>175){
     last.current=Date.now()
     fx('stretching',.8+.32*positionOf(next))
   }
 }
 function cancel(){
   const d=drag.current
   drag.current=null
   if(d)change(d.start)
 }
 function begin(id:number,x:number,y:number,rail:boolean){
   if(drag.current)return false
   drag.current={id,x,y,start:current.current,rail}
   return true
 }
 function move(id:number,x:number,y:number,up=false){
   const d=drag.current
   if(!d||d.id!==id)return
   if(up)drag.current=null
   const dx=x-d.x,dy=d.y-y
   if(!d.axis){
     if(Math.max(Math.abs(dx),d.rail?0:Math.abs(dy))<3)return
     d.axis=d.rail||Math.abs(dx)>=Math.abs(dy)?'x':'y'
   }
   const travel=d.axis==='x'?dx:dy
   if(fine){
     const steps=lattice()
     const shift=Math.sign(travel)*Math.round(Math.abs(travel)/5)
     change(steps[Math.max(0,Math.min(steps.length-1,steps.indexOf(d.start)+shift))],true)
   }else change(valueAt(positionOf(d.start)+travel/(d.rail?width-136:width*.75)),true)
 }
 function input(rail:boolean){
   if(web)return {
     onPointerDown:(e:PointerEvent)=>{
       const p=e.nativeEvent,el=e.currentTarget as unknown as HTMLElement
       if(p.button===0&&begin(p.pointerId,p.clientX,p.clientY,rail)){
         el.setPointerCapture(p.pointerId)
         if(rail)el.focus({preventScroll:true})
       }
     },
     onPointerMove:({nativeEvent:p}:PointerEvent)=>move(p.pointerId,p.clientX,p.clientY),
     onPointerUp:({nativeEvent:p}:PointerEvent)=>move(p.pointerId,p.clientX,p.clientY,true),
     onPointerCancel:({nativeEvent:p}:PointerEvent)=>{if(drag.current?.id===p.pointerId)cancel()},
   }
   return {
     onStartShouldSetResponder:()=>!drag.current,
     onResponderGrant:({nativeEvent:p}:GestureResponderEvent)=>begin(p.identifier,p.pageX,p.pageY,rail),
     onResponderMove:({nativeEvent:p}:GestureResponderEvent)=>move(p.identifier,p.pageX,p.pageY),
     onResponderRelease:({nativeEvent:p}:GestureResponderEvent)=>move(p.identifier,p.pageX,p.pageY,true),
     onResponderTerminate:cancel,
   }
 }
 function step(dir:1|-1,precise=fine){
   if(!drag.current)change(nudge(current.current,dir,precise))
 }
 function reset(){cancel();change(start)}
 function swap(){cancel();toggle(v=>!v)}
 useEffect(()=>{
   if(!web)return
   const key=(e:KeyboardEvent)=>{
     if(e.key==='Escape')cancel()
     if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing||drag.current||
        document.activeElement?.getAttribute('data-testid')!=='staff-rail')return
     switch(e.key){
       case 'ArrowLeft':case 'ArrowDown':step(-1,e.shiftKey||fine);break
       case 'ArrowRight':case 'ArrowUp':step(1,e.shiftKey||fine);break
       case 'PageDown':step(-1,false);break
       case 'PageUp':step(1,false);break
       case 'Home':change(RANGE.lo);break
       case 'End':change(RANGE.hi);break
       case 'r':case 'R':reset();break
       case 'f':case 'F':if(!e.repeat)swap();break
       default:return
     }
     e.preventDefault()
   }
   window.addEventListener('keydown',key)
   window.addEventListener('blur',cancel)
   document.addEventListener('visibilitychange',cancel)
   return ()=>{
     window.removeEventListener('keydown',key)
     window.removeEventListener('blur',cancel)
     document.removeEventListener('visibilitychange',cancel)
   }
 },[fine,start])
 return {value,current,drag,step,reset,swap,fine,input,start}
}
export function TouchStage({control,children}:{control:ReturnType<typeof useMeasure>,children:React.ReactNode}){
 return <View {...control.input(false)} testID="staff-stage" style={{flex:1,...center,...dragStyle}}>
   {children}
 </View>
}

type Props={control:ReturnType<typeof useMeasure>,locale:Locale,name:string}
export function StaffControls({control,locale,name}:Props){
 const {value,fine,start,input,step,reset,swap}=control
 const [focus,setFocus]=useState(false)
 const portion=positionOf(value)
 const sign=(dir:1|-1)=><Tap verbatim testID={dir===1?'staff-plus':'staff-minus'}
   label={staffText(locale,dir===1?'bigger':'smaller')+' · '+measure(nudge(value,dir,fine),locale)}
   disabled={value===(dir===1?RANGE.hi:RANGE.lo)} onPress={()=>step(dir)} style={{...center,borderRadius:24}}>
   <IconFace size={44}><T title color={white} size={24}>{dir===1?'+':'−'}</T></IconFace>
 </Tap>
 return <>
   <View style={{...row,gap:6}}>
     {sign(-1)}
     <View accessible accessibilityRole="adjustable" testID="staff-rail" tabIndex={0} {...input(true)}
       {...(web?{onFocus:()=>setFocus(true),onBlur:()=>setFocus(false)}:{})}
       accessibilityLabel={name} accessibilityHint={staffText(locale,'help')}
       accessibilityValue={{min:RANGE.lo,max:RANGE.hi,now:value,text:measure(value,locale)}}
       aria-valuemin={RANGE.lo} aria-valuemax={RANGE.hi} aria-valuenow={value} aria-valuetext={measure(value,locale)}
       accessibilityActions={[{name:'increment'},{name:'decrement'}]}
       onAccessibilityAction={e=>step(e.nativeEvent.actionName==='increment'?1:-1)}
       style={{flex:1,height:46,justifyContent:'center',borderRadius:22,borderWidth:2,borderColor:focus?gold:'transparent',...dragStyle}}>
       <View pointerEvents="none" style={{marginHorizontal:16,height:12,borderRadius:7,backgroundColor:'#4E6A86'}}>
         <View style={{height:12,borderRadius:7,backgroundColor:'#48E0C5',width:`${portion*100}%`}}/>
         {[.1,.2,.3,.4,.5,.6,.7,.8,.9].map(n=><View key={n} style={{position:'absolute',left:`${n*100}%`,top:2,height:n===.5?8:5,width:2,backgroundColor:ink}}/>)}
         <View style={{position:'absolute',left:`${portion*100}%`,top:-13,marginLeft:-19,...center,width:38,height:38}}>
           <Pic name="controls/coin-gold" size={38} style={{position:'absolute'}}/>
           <View style={{...row,gap:3,paddingBottom:3}}>{[1,2,3].map(i=><View key={i} style={{height:12,width:2,backgroundColor:'#704511'}}/>)}</View>
         </View>
       </View>
     </View>
     {sign(1)}
   </View>
   <View style={{...row,gap:8}}>
     <Tap verbatim testID="staff-fine" face={fine?'gold':'blue'} selected={fine} label={staffText(locale,'fine')} onPress={swap} style={{flex:1,minHeight:46}}>
       <T verbatim title size={17} color={fine?ink:white}>{(fine?'✓ ':'')+staffText(locale,'fine')}</T>
     </Tap>
     <Tap verbatim testID="staff-reset" face="slate" label={staffText(locale,'reset')} disabled={value===start} onPress={reset} style={{flex:1,minHeight:46}}>
       <T verbatim title size={17} color={white}>{staffText(locale,'reset')}</T>
     </Tap>
   </View>
 </>
}
