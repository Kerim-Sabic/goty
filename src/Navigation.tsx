import React,{useLayoutEffect,useMemo,useRef,useState} from 'react'
import {View,Animated,Easing,Image,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {Asset} from 'expo-asset'
import {Mark} from './Mark'
import {useScreen,T,Tap,center} from './ui'

export type TabsProps={compact?:boolean,current?:string,reselect?:boolean,go?:(page:string)=>void}
const sections=['Map','Play','Crew','Hero'] as const
const web=Platform.OS==='web'
const source=require('../assets/interface/compass.webp')
const url=web?Asset.fromModule(source).uri:''
const DURATION=320
const timings=[0,...Array.from({length:8},(_,n)=>[n+1-.00001,n+1]).flat()]
const poses=[1,...Array.from({length:8},(_,n)=>[n+1,n+2]).flat()]
// The four screens each mount a new rail. Share one tiny atlas for the
// lifetime of the web document, even if the transport disables HTTP caching.
let cached:string|undefined,pending:Promise<string>|undefined
let retryAfter=0
function getSheet(){
 if(cached)return Promise.resolve(cached)
 if(performance.now()<retryAfter)return Promise.resolve(undefined)
 if(!pending){
   pending=fetch(url).then(async r=>{
    if(!r.ok)throw Error('Navigation sheet unavailable')
    const blob=await r.blob()
    if(!blob.size||blob.size>131072)throw Error('Unexpected navigation sheet')
    return cached=URL.createObjectURL(blob)
   }).catch((error:unknown)=>{
     retryAfter=performance.now()+15000
     throw error
   }).finally(()=>{pending=undefined})
 }
 return pending
}

// All movement lives inside one cell. The sheet travels in whole steps to
// avoid blending two drawings. A failed decode keeps the local line drawing.
function Icon({name,index,active,size,still,sheet}:{sheet?:string,name:typeof sections[number],index:number,active:boolean,size:number,still:boolean}){
 const [ready,loaded]=useState(false)
 const [frame]=useState(()=>new Animated.Value(active&&!still?0:8))
 const node=useRef<HTMLImageElement>(null)
 const dx=useMemo(()=>frame.interpolate({inputRange:timings,outputRange:poses.map(p=>-p*size)}),[frame,size])
 useLayoutEffect(()=>{
   if(!active||still||!ready){frame.setValue(8);return}
   if(web){
     const sequence=node.current?.animate?.([
       {transform:'translateX('+(-size)+'px)'},
       {transform:'translateX('+(-9*size)+'px)'}
     ],{duration:DURATION,easing:'steps(8, end)'})
     return ()=>sequence?.cancel()
   }
   frame.setValue(0)
   const run=Animated.timing(frame,{toValue:8,duration:DURATION,easing:Easing.linear,useNativeDriver:true})
   run.start()
   return ()=>run.stop()
 },[active,still,ready,size,frame])
 const ok=()=>loaded(true),fail=()=>loaded(false)
 return <View pointerEvents="none" testID={'tab-icon-'+name} style={{width:size,height:size,overflow:'hidden',...center}}>
   {!ready&&<Mark name={active?`${name}On`:name} size={size-1}/>}
   {web?sheet&&<img ref={node} src={sheet} alt="" draggable={false} onLoad={ok} onError={fail}
    style={{position:'absolute',width:size*10,height:size*4,top:-size*index,left:0,pointerEvents:'none',
      transform:'translateX('+(active?-9*size:0)+'px)',visibility:ready?'visible':'hidden'}}/>:
    <Animated.View style={{position:'absolute',top:-index*size,left:0,width:10*size,height:4*size,opacity:ready?1:0,
      transform:[{translateX:active?dx:0}]}}>
     <Image source={source} accessible={false} resizeMode="stretch" fadeDuration={0}
       onLoad={ok} onError={fail} style={{width:10*size,height:4*size}}/>
    </Animated.View>}
 </View>
}

export function Tabs({current='Map',go,reselect=false,compact=false}:TabsProps){
 const {h,w,large,tap,dockPosition,reduced,calm}=useScreen(),short=h<740,small=w<355
 const still=reduced||calm
 const [sheet,show]=useState(cached)
 useLayoutEffect(()=>{
   if(!web||sheet)return
   let alive=true
   void getSheet().then(s=>{if(alive)show(s)}).catch(()=>{})
   return ()=>{alive=false}
 },[sheet])
 const iconArea=compact?23:short?32:41
 const line=compact?20:large?24:20
 const bottom=compact?2:short?5:8
 const height=compact?48:iconArea+line+bottom+(short?7:8)
 const inset=compact?2:4
 const corners={borderTopLeftRadius:compact?10:14,borderTopRightRadius:compact?10:14,
   borderBottomLeftRadius:compact?0:14,borderBottomRightRadius:compact?0:14}
 const index=Math.max(0,sections.findIndex(t=>t===current))
 // This value is owned by Game. A replacement page inherits the moving
 // indicator's current position, even halfway through an interrupted jump.
 const [local]=useState(()=>new Animated.Value(index))
 const cursor=dockPosition??local
 const x=useMemo(()=>Animated.multiply(cursor,w/4),[cursor,w])
 useLayoutEffect(()=>{
   if(still){cursor.setValue(index);return}
   const run=Animated.timing(cursor,{toValue:index,duration:215,easing:Easing.bezier(.2,.78,.23,1),useNativeDriver:!web})
   run.start()
   return ()=>run.stop()
 },[index,cursor,still])
 return <View testID="navigation" style={{height,width:'100%',flexDirection:'row',backgroundColor:'#0B192F'}}>
  <LinearGradient pointerEvents="none" colors={['#284463','#1B324F','#112741']} locations={[0,.42,1]} style={{position:'absolute',width:'100%',height}}/>
  <View pointerEvents="none" style={{position:'absolute',top:0,width:'100%',height:1,backgroundColor:'#D5F0FF4A'}}/>
  {!compact&&<View pointerEvents="none" style={{position:'absolute',bottom:0,width:'100%',height:2,backgroundColor:'#07182D77'}}/>}
  {[1,2,3].map(i=><LinearGradient key={i} pointerEvents="none" colors={['#BBDEF300','#BBDEF34D','#BBDEF300']}
    style={{position:'absolute',left:i*w/4-1,top:height*.23,height:height*.54,width:1}}/>)}
  <Animated.View pointerEvents="none" testID="nav-beacon" style={{position:'absolute',left:0,top:0,height,width:w/4,
    alignItems:'center',transform:[{translateX:still?index*w/4:x}]}}>
    {!compact&&<View style={{position:'absolute',left:4,right:4,top:inset+1,bottom:2,...corners,backgroundColor:'#04152A99'}}/>}
    <LinearGradient colors={['#276664','#164853','#103945']} locations={[0,.49,1]}
      style={{position:'absolute',left:compact?5:4,right:compact?5:4,top:inset,bottom:compact?0:4,...corners,
       borderColor:'#68E9D33A',borderWidth:compact?0:1,borderTopWidth:1,borderTopColor:'#B2FFF59E',
       borderBottomWidth:compact?0:2,borderBottomColor:'#072738'}}/>
    <View style={{position:'absolute',top:inset,height:2,width:'35%',maxWidth:60,backgroundColor:'#79F4D6',borderRadius:2}}/>
  </Animated.View>
  {sections.map((tab,i)=>{
    const active=current===tab
    return <Tap key={tab} feedback="tab" quiet testID={'tab-'+tab} label={tab} selected={active}
     style={{width:'25%',height,borderRadius:14}} onPress={()=>{if(go&&(!active||reselect)){tap('nav-'+tab.toLowerCase());go(tab)}}}>
     <View pointerEvents="none" style={{...center,height,paddingBottom:bottom,justifyContent:'flex-end'}}>
       <View style={{...center,width:w/4,height:iconArea}}>
        <Icon name={tab} index={i} sheet={sheet} active={active} size={compact?23:short?30:36} still={still}/>
       </View>
       <T size={small?15:16} color={active?'#89F7DD':'#C7D9EB'} style={{lineHeight:line}}>{tab}</T>
     </View>
    </Tap>
  })}
 </View>
}
