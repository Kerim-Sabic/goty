import React,{useEffect,useRef,useState} from 'react'
import {Platform,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {chain} from '../packages/game-core/scale'
import {generateStaffTrial,scaleTrial,size,trialScores,type StaffItem,type StaffRound} from '../packages/game-core/scaleTrial'
import {CTA,Pic,T,center,fill,gold,ink,row,spread,useScreen,white} from './ui'
import {Back,navy} from './Chrome'
import {SkyWorld} from './Realms'
import {ScaleImage} from './ScaleArt'
import {fx} from './sound'
import {translate} from './words'
import {measure,staffText} from './StaffCopy'
import {StaffControls,TouchStage,useMeasure} from './StaffControls'

type Props={locale:Locale,back:()=>void}
const sea='#7AF5D3',mist='#D4E8FF'
const world=1
type Extent={pxWidth:number,pxHeight:number}
const benchmarks:{id:string,width:number,height:number}[]=require('../art/benchmarks/sizes.json')
const bounds:Record<string,Extent>={
 ...Object.fromEntries(benchmarks.map(b=>[b.id,{pxWidth:b.width,pxHeight:b.height}])),
 ...require('../art/scale/anchors.json'),fridge:{pxWidth:338,pxHeight:687}
}
const axis=(item:StaffItem)=>chain[item.piece].axis as 'length'|'height'|'diameter'
const nameOf=(item:StaffItem,l:Locale)=>translate(l,chain[item.piece].name)
const shadow={textShadowColor:'#081327',textShadowRadius:5,textShadowOffset:{width:0,height:2}}

// The image plane is orthographic. Align the requested visible span with the
// guess and preserve the aspect ratio, including the 46px transparent foot.
function silhouette(item:StaffItem){
 const {pxWidth,pxHeight}=bounds[item.id]
 const span=axis(item)==='length'?pxWidth:pxHeight
 return {w:pxWidth/span,h:pxHeight/span,side:768/span}
}

function Rod({height}:{height:number}){
 const w=24
 return <View style={{width:w,height:200,transform:[{scale:height/200}]}}>
   <LinearGradient colors={['#552B1A','#D3802D','#FFF1A1','#AE571A','#402014']} start={{x:0,y:0}} end={{x:1,y:0}} style={{...fill,borderRadius:5}}/>
   <LinearGradient colors={['#F8D092','#FFFAE2','#FFF5C8','#E79A45']} start={{x:0,y:0}} end={{x:1,y:0}} style={{...fill,left:3,right:3,top:3,bottom:3}}/>
   {Array.from({length:19},(_,j)=>{
     const i=j+1
     return <View key={i} style={{position:'absolute',right:3,top:i*10-1,width:i===10?18:i%2?6:12,height:i===10?4:2,backgroundColor:i===10?'#AC2D0F':ink}}/>
   })}
   {[0,1].map(n=><LinearGradient key={n} colors={['#69310D','#F09512','#FFF8B2','#FCAD19','#7A3F1D']}
     start={{x:0,y:0}} end={{x:1,y:0}} style={{position:'absolute',top:n*191,left:-3,width:30,height:9,borderWidth:1,borderColor:'#744226',borderRadius:3,...center}}>
      <View style={{width:4,height:4,borderRadius:2,backgroundColor:'#77391C'}}/>
   </LinearGradient>)}
 </View>
}

function Scene({item,value,width,height,ready,loaded,failed}:{
 item:StaffItem,value:number,width:number,height:number,ready:boolean,loaded:()=>void,failed:()=>void
}){
 const shape=silhouette(item)
 const floor=Math.min(width*.19,height*.24),room=Math.max(1,Math.min(height-floor-12,width*.79))
 const left=width*.17,right=width*.61
 const px=Math.min(room,room/(shape.h*value),width*.62/(shape.w*value))
 const side=shape.side*value*px
 const zoomRod=px<=34
 const edge=zoomRod?px:side
 const zoom=edge<=34?Math.floor(68/edge):0
 return <View pointerEvents="none" style={{width,height,overflow:'hidden'}}>
   <Pic name="icons/dais" size={width*1.05} style={{position:'absolute',left:-width*.025,bottom:floor-width*.292,height:width*.56}}/>
   <LinearGradient colors={['#0D203B00',navy]} style={{position:'absolute',bottom:0,width,height:floor*.58}}/>
   <View testID="staff-stick" style={{position:'absolute',left:left-12,bottom:floor+px/2-100,width:24,height:200,...center}}>
     <Rod height={px}/>
   </View>
   <View testID="staff-object" style={{position:'absolute',left:right-side/2,bottom:floor-side*46/768,width:side,height:side}}>
     <ScaleImage name={'scale/'+item.id} size={side} loaded={loaded} problem={failed}/>
   </View>
   {ready&&px<21&&<View testID="staff-locator" style={{position:'absolute',left:left-8,bottom:floor+px+5,...center}}>
     <View style={{height:16,width:16,backgroundColor:ink,borderRadius:8,borderWidth:2,borderColor:gold,...center}}>
       <View style={{height:6,width:6,backgroundColor:gold,borderRadius:3}}/>
     </View>
     <View style={{width:0,height:0,borderTopWidth:7,borderTopColor:gold,borderLeftWidth:5,borderRightWidth:5,borderLeftColor:'transparent',borderRightColor:'transparent',marginTop:-1}}/>
   </View>}
   {ready&&zoom>=2&&<View testID="staff-detail" style={{position:'absolute',top:3,...(zoomRod?{left:5}:{right:5}),...center,
      width:74,paddingTop:2,paddingBottom:3,borderRadius:16,backgroundColor:navy,borderWidth:1.5,borderColor:gold}}>
     <LinearGradient colors={['#FFF9DB','#FFCE83']} style={{width:67,height:68,...center,borderRadius:13}}>
       {zoomRod?<Rod height={zoom*px}/>:<ScaleImage name={'scale/'+item.id} size={side*zoom}/>}
     </LinearGradient>
     <T title verbatim size={15} color={gold}>×{zoom}</T>
   </View>}
 </View>
}

function Piece({locale:l,back,item,index,commit}:{item:StaffItem,index:number,commit:(v:number)=>void}&Props){
 const {w,h,large}=useScreen()
 const width=Math.min(w,520),compact=h<680
 const control=useMeasure(item.start,width)
 const [space,setSpace]=useState(0)
 const [state,set]=useState<'loading'|'ready'|'error'>('loading')
 const [attempt,retry]=useState(0)
 const request=useRef(0),sent=useRef(false)
 const ready=state==='ready'
 // A quick second press on the previous lock must not submit the new start.
 // Any adjustment arms the fresh control immediately.
 const [guard,setGuard]=useState(index>0)
 useEffect(()=>{
   if(!guard)return
   if(control.value!==item.start){setGuard(false);return}
   const timer=setTimeout(()=>setGuard(false),245)
   return ()=>clearTimeout(timer)
 },[guard,control.value,item.start])
 const title=nameOf(item,l),subject=staffText(l,axis(item))
 const desc=subject+' · '+title
 function again(){
   request.current++
   retry(request.current)
   set('loading')
 }
 useEffect(()=>{
   if(state==='loading'&&space){
     const timer=setTimeout(()=>{if(request.current===attempt)set(s=>s==='loading'?'error':s)},8000)
     return ()=>clearTimeout(timer)
   }
   if(state==='error'&&Platform.OS==='web'){
     window.addEventListener('online',again)
     return ()=>window.removeEventListener('online',again)
   }
 },[state,attempt,space])
 function lock(){
   if(!ready||guard||sent.current||control.drag.current)return
   sent.current=true
   commit(control.current.current)
 }
 const line=measure(control.value,l)
 return <View testID="staff-piece" style={{flex:1,width,alignSelf:'center',paddingBottom:compact?6:14}}>
   <View style={{...spread,paddingHorizontal:10,paddingTop:compact?3:10}}>
     <Back testID="staff-back" onPress={back}/>
     <T verbatim title size={compact?16:20} color={gold} style={shadow}>{staffText(l,'title')}</T>
     <T verbatim title testID="staff-index" size={18} color={white} style={{width:44,...shadow}}>{index+1}/5</T>
   </View>
   <View style={{...row,gap:5,marginTop:3,marginBottom:compact?6:14}}>
     {[0,1,2,3,4].map(i=><View key={i} style={{height:6,width:width*.105,borderRadius:4,backgroundColor:i<index?sea:i===index?gold:'#49617B'}}/>)}
   </View>
   <View accessible accessibilityRole="header" accessibilityLabel={(index+1)+'/5 · '+desc} accessibilityLiveRegion="polite" style={{paddingHorizontal:12,...center}}>
     <T verbatim testID="staff-name" title color={white} size={compact&&title.length>16?19:compact?22:29} style={shadow}>{title}</T>
     <T verbatim color={white} title size={compact&&large?15:17} style={shadow}>{subject+' · '+staffText(l,'drag')}</T>
   </View>
   <View onLayout={e=>setSpace(Math.floor(e.nativeEvent.layout.height))} style={{flex:1}}>
    {state==='error'?<View testID="staff-error" accessibilityRole="alert" style={{...center,flex:1,margin:12,backgroundColor:navy,borderRadius:18,padding:12,gap:8}}>
      <T verbatim color={white} title>{staffText(l,'failed')}</T>
      <CTA testID="staff-retry" label={staffText(l,'retry')} onPress={again} size={17} style={{width:'100%',minHeight:50}}/>
    </View>:space>0&&<TouchStage control={control}>
      <Scene key={attempt} item={item} value={control.value} width={width} height={space} ready={ready}
        loaded={()=>{if(attempt===request.current)set('ready')}} failed={()=>{if(attempt===request.current)set('error')}}/>
    </TouchStage>}
   </View>
   <View style={{gap:compact?3:8,paddingHorizontal:13}}>
     <View style={{...row,paddingVertical:4}}>
       <View style={{width:'43%'}}>
         <T verbatim size={15} color={mist}>{staffText(l,'ruler')}</T>
         <T verbatim title size={compact?22:28} color={sea}>1 m</T>
       </View>
       <View style={{width:1,height:'80%',backgroundColor:'#6481A0'}}/>
       <View style={{flex:1}}>
         <T verbatim size={15} color={mist}>{staffText(l,'estimate')}</T>
         <T verbatim title testID="staff-reading" size={compact?22:28} color={gold}>{line}</T>
       </View>
     </View>
     <StaffControls control={control} locale={l} name={desc}/>
     <CTA testID="staff-lock" label={staffText(l,state!=='loading'?index===4?'finish':'submit':'wait')} onPress={lock} disabled={!ready||guard}
       size={compact||large?18:22} style={{minHeight:compact?53:62}}/>
     <T verbatim color={mist} size={15}>{staffText(l,'after')}</T>
   </View>
 </View>
}

function Review({board,guesses,locale:l,back,again}:{board:StaffRound,guesses:number[],again:()=>void}&Props){
 const {w,h,large}=useScreen()
 const scores=trialScores(board,guesses)
 const score=scaleTrial.score({round:board,moves:{guesses},elapsedMs:0})
 const width=Math.min(w,520),short=h<680
 return <View testID="staff-results" style={{flex:1,width,alignSelf:'center',padding:10,gap:6}}>
   <View style={spread}>
     <Back testID="staff-back" onPress={back}/>
     <T title verbatim color={gold} size={18}>{staffText(l,'mode')}</T>
     <View style={{width:44}}/>
   </View>
   <ScrollView testID="staff-scroll" tabIndex={0} contentContainerStyle={{gap:8,paddingBottom:8}}>
     <View style={{gap:6,...center}}>
       <T title verbatim testID="staff-score" color={white} size={short?24:30}>{staffText(l,'median')} · {score}/100</T>
       <View style={{...row,gap:5}}>
         {[...scores].sort((a,b)=>a-b).map((p,i)=><View key={i} style={{...center,width:(width-54)/5,height:36,borderRadius:10,backgroundColor:i===2?gold:'#213E5D'}}>
           <T title verbatim color={i===2?ink:white}>{p}</T>
         </View>)}
       </View>
       <T verbatim size={15} color={mist}>{staffText(l,'how')}</T>
     </View>
     {board.items.map((item,i)=>{
       const truth=size(item.piece),v=guesses[i]
       const max=Math.min((width-36)*.4,short?85:111)
       const fit=max/Math.max(truth,v)
       return <View testID={'staff-card-'+i} key={item.id} style={{borderRadius:16,backgroundColor:'#183654',padding:9,gap:4}}>
         <View style={{...spread,gap:6}}>
           <T verbatim title size={large?16:18} color={white} style={{flexShrink:1,textAlign:'left'}}>{nameOf(item,l)}</T>
           <T verbatim title testID={'staff-points-'+i} color={gold} size={17}>{scores[i]}/100</T>
         </View>
         <View style={row}>
           {[v,truth].map((n,j)=><View key={j} style={{flex:1,...center}}>
             <View style={{...center,width:'92%',height:max,justifyContent:'flex-end',paddingBottom:(max-fit*n)*.06}}>
               <View style={{position:'absolute',bottom:max*.06-1,width:'94%',height:1,backgroundColor:'#486682'}}/>
               <ScaleImage name={'scale/'+item.id} size={n*fit}/>
             </View>
             <T verbatim size={15} color={mist}>{staffText(l,j?'actual':'estimate')}</T>
             <T verbatim title testID={'staff-'+(j?'truth-':'guess-')+i} color={j?sea:gold} size={19}>{measure(n,l)}</T>
           </View>)}
         </View>
       </View>
     })}
     <T verbatim size={15} color={white}>{staffText(l,'rule')}</T>
   </ScrollView>
   <CTA label={staffText(l,'again')} testID="staff-again" onPress={again} style={{minHeight:54}} size={20}/>
 </View>
}

export function StaffTrial({locale,back}:Props){
 const [board,deal]=useState(()=>generateStaffTrial(Date.now()>>>0))
 const [guesses,saveAnswers]=useState<number[]>([])
 const index=guesses.length
 const keyboard=useRef(false)
 useEffect(()=>{
   if(Platform.OS!=='web')return
   const keys=(e:KeyboardEvent)=>{if(e.key==='Tab'||e.key==='Enter'||e.key===' ')keyboard.current=true}
   const pointer=()=>{keyboard.current=false}
   window.addEventListener('keydown',keys,true)
   window.addEventListener('pointerdown',pointer,true)
   return ()=>{window.removeEventListener('keydown',keys,true);window.removeEventListener('pointerdown',pointer,true)}
 },[])
 useEffect(()=>{
   if(!keyboard.current)return
   const target=index===board.items.length?'staff-scroll':'staff-rail'
   document.querySelector<HTMLElement>('[data-testid="'+target+'"]')?.focus({preventScroll:true})
 },[board,index])
 function commit(value:number){
   fx('object-lands',.94+.04*index)
   saveAnswers(old=>old.length===index?[...old,value]:old)
 }
 function again(){
   deal(prev=>generateStaffTrial((prev.seed+1)>>>0))
   saveAnswers([])
 }
 return <View testID="staff-trial" style={{flex:1,backgroundColor:navy}}>
   {index<board.items.length?<React.Fragment>
     <SkyWorld world={world} flight={false}/>
     <LinearGradient pointerEvents="none" colors={[navy,'#091E3C99','transparent','transparent',navy,navy]}
        locations={[0,.14,.3,.42,.62,1]} style={fill}/>
     <Piece key={board.seed+'-'+index} locale={locale} back={back} item={board.items[index]} index={index} commit={commit}/>
   </React.Fragment>:<Review locale={locale} back={back} board={board} guesses={guesses} again={again}/>}
 </View>
}
