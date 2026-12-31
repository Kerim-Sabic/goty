import React,{useEffect,useRef,useState} from 'react'
import {View,Animated as Native,Easing,Pressable,Platform} from 'react-native'
import Animated,{useSharedValue,useAnimatedStyle,withTiming,withSequence,withSpring} from 'react-native-reanimated'
import {GestureDetector,usePanGesture,usePinchGesture,useSimultaneousGestures} from 'react-native-gesture-handler'
import {LinearGradient} from 'expo-linear-gradient'
import {chain,clamp,scaleScore,type ScaleRound} from '../packages/game-core'
import {Pic,T,CTA,Tap,Sky,useScreen,mint,ink,white,center,spread,row,fill,gold} from './ui'
import {Back,navy} from './Chrome'
import {art} from './art'
import {fx} from './sound'

export function ScaleView({round,intro=false,exit,finish}:{round:ScaleRound,intro?:boolean,exit:()=>void,finish:(guess:number)=>void}){
 const {w,h,reduced,large}=useScreen(),item=chain[round.piece]
 const short=h<750
 const [guess,set]=useState(round.start)
 const guessRef=useRef(round.start),base=useRef(round.start),landed=useRef(false)
 const [settling,settle]=useState(false)
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
 const fall=useSharedValue(0),scale=useSharedValue(1)
 const last=useRef(0)
 const range=item.hi-item.lo
 const sizing=(n:number)=>{
   if(landed.current)return
   const value=Number(clamp(Math.round(n/item.step)*item.step,item.lo,item.hi).toFixed(2))
   if(value===guessRef.current)return
   guessRef.current=value;set(value)
   if(Date.now()-last.current>450){fx('stretching',.95+.1*(value-item.lo)/range);last.current=Date.now()}
 }
 const begin=()=>{base.current=guessRef.current}
 const pan=usePanGesture({runOnJS:true,minDistance:1,maxPointers:1,onBegin:begin,onUpdate:e=>sizing(base.current+range*(e.translationX-e.translationY)/(w*.81))})
 const pinch=usePinchGesture({runOnJS:true,onBegin:begin,onUpdate:e=>sizing(base.current*e.scale)})
 const control=useSimultaneousGestures(pan,pinch)
 const track=usePanGesture({runOnJS:true,minDistance:0,onBegin:e=>sizing(item.lo+range*(e.x-18)/(w-134)),onUpdate:e=>sizing(item.lo+range*(e.x-18)/(w-134))})
 const bounce=useAnimatedStyle(()=>({transform:[{translateY:fall.value},{scale:scale.value}]}))
 const bob=useRef(new Native.Value(0)).current
 useEffect(()=>{
   if(reduced||settling)return
   const loop=Native.loop(Native.sequence([Native.timing(bob,{toValue:-5,duration:1060,easing:Easing.inOut(Easing.sin),useNativeDriver:Platform.OS!=='web'}),Native.timing(bob,{toValue:0,duration:1060,easing:Easing.inOut(Easing.sin),useNativeDriver:Platform.OS!=='web'})]))
   loop.start()
   return ()=>{loop.stop();bob.setValue(0)}
 },[settling,reduced])
 useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[])
 function drop(){
   if(landed.current)return
   landed.current=true
   settle(true)
   if(!reduced){
    fall.value=withSequence(withTiming(-22,{duration:95}),withTiming(8,{duration:135}),withSpring(0,{damping:11,stiffness:290}))
    scale.value=withSequence(withTiming(1.04,{duration:160}),withTiming(.957,{duration:78}),withSpring(1))
   }
   timer.current=setTimeout(()=>{
    fx('object-lands')
    timer.current=setTimeout(()=>finish(guessRef.current),reduced?110:470)
   },reduced?40:230)
 }
 const [freeSpace,measure]=useState(Math.max(210,h-430))
 const sceneW=Math.min(w,(freeSpace-31)/1.061)
 const ratio=(guess-item.lo)/range
 const stage=sceneW*.96
 const cm=sceneW*.0163
 const unit=round.piece===0?cm/.711:sceneW*.74/item.truth
 const object=Math.min(sceneW*1.01,(settling?item.truth:guess)*unit)

 const foot=stage*.326
 const label=settling?item.truth:guess
 const prompt=item.axis==='height'?'How tall':item.axis==='length'?'How long':'How wide'
 const correct=scaleScore(guess,item.truth)
 return <View testID="scale" style={{flex:1}}>
   <Sky/>
   <View style={{...row,paddingTop:short?6:18,minHeight:short?48:64}}>
     {!intro&&<View style={{position:'absolute',left:9,top:short?3:15}}><Back onPress={exit}/></View>}
     <View style={{...row,gap:6,paddingHorizontal:14,paddingVertical:5,borderRadius:12,backgroundColor:navy}}>
       <Pic name="icons/scout" size={26}/><T color="#7AFFD9" title size={16} style={{letterSpacing:1.95}}>TO SCALE</T>
     </View>
   </View>
   <T title color={ink} size={Math.min(short?30:39,w*.091)} style={{marginTop:short?4:14,lineHeight:short?34:44}}>{prompt} is {item.id==='cat'?'Pip':'the '+item.name.toLowerCase()}?</T>
   <T color="#103F60" size={16} style={{paddingHorizontal:10,marginTop:4}}>{intro?'From paws to ear tips':item.axis==='height'?'Measure from the ground':'Measure from end to end'}</T>
   <View style={{...row,gap:4,marginTop:9}}><Pic name="icons/banner" size={24}/><T title size={16} color={navy}>Beat 42 to take the grove</T></View>
   <GestureDetector gesture={control} touchAction="none">
    <View testID="scale-scene" onLayout={e=>measure(Math.max(120,e.nativeEvent.layout.height))} collapsable={false} style={{flex:1,alignItems:'center',justifyContent:'flex-end',overflow:'hidden'}}>
     <View pointerEvents="none" style={{width:sceneW,height:sceneW*1.12}}>
       <Pic name="icons/dais" size={stage} style={{height:stage*.578,position:'absolute',bottom:0,left:(sceneW-stage)/2}}/>
       {round.piece===0&&<View style={{position:'absolute',bottom:foot,left:sceneW*.061,width:39,height:40*cm+21,backgroundColor:'#FFF2B9',borderColor:'#A56725',borderWidth:2,borderRadius:6,boxShadow:'2px 3px 0 #864023'}}>
        {Array.from({length:21},(_,i)=><View key={i} style={{position:'absolute',bottom:i*cm*2,right:-1,width:i%5?7:13,height:i%5?1:2,backgroundColor:'#67350F'}}>
          {i>0&&i%5===0&&<T size={15} title style={{position:'absolute',right:13,top:-9,width:24}}>{i*2}</T>}
        </View>)}
       </View>}
       <Native.View style={{...fill,transform:[{translateY:bob}]}}>
        <Animated.View style={[{position:'absolute',bottom:foot-object*.077,left:(sceneW-object)/2+sceneW*.055,width:object,height:object},bounce]}>
         <Pic name={'scale/'+item.id} size={object}/>
        </Animated.View>
       </Native.View>
       {round.piece===0&&<View style={{position:'absolute',left:sceneW*.157,right:sceneW*.175,bottom:foot+label*cm,borderTopColor:'#073641',borderTopWidth:2,borderStyle:'dashed'}}/>}
       <View style={{position:'absolute',right:6,bottom:Math.min(foot+(round.piece===0?label*cm:object*.6),sceneW*.98)-17,paddingHorizontal:10,paddingVertical:4,borderRadius:11,backgroundColor:navy}}>
         <T title color={white} size={19} testID="guess">{label} {item.unit}</T>
       </View>
     </View>
    </View>
   </GestureDetector>
   <LinearGradient colors={['#0D203B00',navy,ink]} locations={[0,.29,1]} style={{paddingHorizontal:17,paddingTop:short?14:25,paddingBottom:short?12:25,gap:short?5:12}}>
    <View style={{...center,alignSelf:'center',backgroundColor:navy,borderRadius:18,paddingHorizontal:16,minHeight:36}}>
     <T size={16} color={white}>{settling?'You chose '+guess+' '+item.unit:'Drag up or pinch to resize'}</T>
    </View>
    <View style={{...spread}}>
      <Tap label="Smaller" onPress={()=>sizing(guess-item.step)} style={{...center}}><T title size={34} color={white}>−</T></Tap>
      <GestureDetector gesture={track} touchAction="none">
       <View testID="ruler" accessible accessibilityRole="adjustable" accessibilityLabel="Size" accessibilityValue={{min:item.lo,max:item.hi,now:guess}} accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={e=>sizing(guess+(e.nativeEvent.actionName==='increment'?1:-1)*item.step)}
        style={{width:w-124,height:52,justifyContent:'center'}}>
        <View style={{marginHorizontal:16,borderRadius:7,height:12,backgroundColor:'#47617C'}}>
         <View style={{borderRadius:7,width:(ratio*100+'%') as any,height:12,backgroundColor:'#22DBB0'}}/>
         <View style={{position:'absolute',left:(ratio*100+'%') as any,top:-11,marginLeft:-17,width:34,height:34,borderRadius:17,borderColor:'#FFDA72',borderWidth:3,backgroundColor:gold,boxShadow:'0 4px 0 #B16604',...center}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:ink}}/></View>
        </View>
       </View>
      </GestureDetector>
      <Tap label="Larger" onPress={()=>sizing(guess+item.step)} style={{...center}}><T title size={34} color={white}>+</T></Tap>
    </View>
    <CTA testID="drop" label={settling?correct+' / 100':'Drop it!'} disabled={settling} onPress={drop}/>
   </LinearGradient>
 </View>
}
