import React from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {Screen,useScreen,T,Pic,Sky,CTA,Tap,white,ink,coral,gold,crimson,well,row,spread,center,fill,skies,IconFace,ArrowFace} from './ui'
import {Island,type Plot} from './Island'

export const navy='#0D203B'
export function Back({onPress,disabled,testID}:{onPress?:()=>void,disabled?:boolean,testID?:string}){
 return <Tap feedback="back" label="Back" testID={testID} disabled={disabled} onPress={onPress} style={{...center,width:44,height:44,borderRadius:22}}>
   <ArrowFace/>
 </Tap>
}
export function Plate({text,width=202}:{text:string,width?:number}){
 return <View style={{...center,width,height:width*.24,alignSelf:'center'}}>
   <Pic name="icons/plate" size={width} style={{position:'absolute',height:width*.24}}/><T title size={width*.09} color={white}>{text}</T>
 </View>
}
export function Clock({text,size=84}:{text:string,size?:number}){return <View style={{...center,width:size,height:size}}>
  <Pic name="icons/clock" size={size} style={{position:'absolute'}}/><T title size={size*.275} color={white} style={{letterSpacing:-.5}}>{text}</T>
 </View>}
export function Tabs({current='Map',go}:{current?:string,go?:(name:string)=>void}){
 const {h}=useScreen(),short=h<740
 const token=short?37:47
 return <View style={{...spread,paddingHorizontal:4,paddingTop:3,paddingBottom:short?7:13,backgroundColor:'#07192F'}}>
  <LinearGradient pointerEvents="none" colors={['#B96812','#FFEFB4','#FCA51B','#481E07','#2A5275','#102D4B','#081B32']}
   locations={[0,.012,.036,.048,.075,.42,1]} style={fill}/>
  {['Map','Play','Crew','Hero'].map((tab,i)=>{
   const active=current===tab
   return <Tap feedback="tab" label={tab} selected={active} key={tab} style={{width:'25%',borderRadius:15}} onPress={()=>go?.(tab)}>
    <View style={{...center,paddingTop:3}}>
     {i!==0&&<View style={{position:'absolute',width:2,left:0,top:12,bottom:3,backgroundColor:'#0B182F',borderRightWidth:1,borderRightColor:'#5784A9'}}/>}
     {active&&<LinearGradient colors={['#338395','#1C5271','#102D4B00']} style={{...fill,top:1,left:3,right:3}}/>}
     <View style={{...center,height:short?30:39,width:token}}>
      {active&&<Pic name="controls/coin-gold" size={token} style={{position:'absolute',top:-6}}/>}
      <Pic name={'icons/'+tab.toLowerCase()} size={active?token*.747:short?31:41}
       style={{transform:[{translateY:active?-3:-1}]}}/>
     </View>
     <T size={16} color={active?'#FFD359':white} title style={{textShadowColor:ink,textShadowOffset:{width:0,height:1.5}}}>{tab}</T>
    </View>
   </Tap>
  })}
 </View>
}
type CompassProps={panel?:number,tiles:Plot[],size:number,phase:keyof typeof skies,score:number,name:string,land:string,banners:number,scouts:number,coins:number,headline?:string,details?:string,primary?:string,select?:(tile:Plot)=>void,go?:(name:string)=>void,start?:()=>void,children?:React.ReactNode,content?:React.ReactNode,sky?:React.ReactNode,heading?:React.ReactNode}
export function Compass({tiles,size,phase,name,headline,land,score,banners,scouts,coins,select,go,start,primary,details,children,content,sky,heading,panel}:CompassProps){
 const screen=useScreen(),{h,large}=screen,w=panel??screen.w,short=h<740,night=phase==='night'
 const compact=w<410||short||large
 // Keep the game name in the status strip, without repeating it on a second
 // line of the button over the front row of tiles.
 const target=compact&&details==='Beat '+score&&land==='Nobody Said That'?'> '+score:details
 // On short phones the second line would cover the last Lockpick badge.
 // The capture message already identifies the grove.
 const captureOnly=h<(large?690:640)&&details?.startsWith('Grove captured')
 const stacked=!captureOnly&&compact&&!!details&&details.length>20
 const badge=(n:number,id:string)=><View style={{...row,backgroundColor:'#0A1D35EB',borderRadius:17,paddingRight:10,paddingLeft:2,borderColor:'#456483',borderTopColor:'#070F21',borderBottomColor:'#89A5B9',borderWidth:1.5,height:33,gap:2}}>
    <Pic name={'icons/'+id} size={36} style={{marginLeft:-8}}/><T size={17} title color={white}>{n}{id==='banner'?' / 5':''}</T>
 </View>
 return <View style={{flex:1,overflow:'hidden'}}>
  {sky??<Sky phase={phase}/>}
  {content??<Island tiles={tiles} side={size} select={select}/>}
  <Screen.Provider value={panel?{...screen,w:panel}:screen}>
  <View style={panel?{height:h,width:panel,alignSelf:'flex-end',backgroundColor:'#071830DE'}:{flex:1}} pointerEvents="box-none">
  <View style={{...spread,paddingHorizontal:w<340?9:18,paddingTop:short?4:14}}>
   {badge(banners,'banner')}{badge(scouts,'scout')}{badge(coins,'gold')}
   <Tap label="Settings" style={center} onPress={()=>go?.('Settings')}><IconFace><Pic name="icons/gear" size={30}/></IconFace></Tap>
  </View>
  {heading}
  {!heading&&headline&&<View pointerEvents="none" style={{alignItems:night?'flex-start':'center',marginHorizontal:16,marginTop:3}}>
   {!short&&<T title color={night?gold:ink} size={15} style={{letterSpacing:1.65}}>{headline}</T>}
   <T title color={white} size={short?30:42} style={{textShadowColor:night?'#192744':'#18579F',textShadowRadius:1,textShadowOffset:{width:0,height:3},transform:[{skewX:night?'-9deg':'0deg'}]}}>{name}</T>
  </View>}
  {children}
  <View style={{marginTop:'auto'}}>
   <LinearGradient colors={[night?'#0D203B00':'#0D203B00',navy]} style={{paddingTop:9,paddingHorizontal:20,paddingBottom:short?5:15}}>
    <View testID="map-status" style={{...row,flexDirection:stacked?'column':'row',alignSelf:'center',backgroundColor:ink,borderRadius:14,paddingHorizontal:compact?11:16,paddingVertical:6,marginBottom:7,gap:stacked?1:9}}>
     {!captureOnly&&<T title size={compact?15:17} color={white} style={{flexShrink:1}}>{land}</T>}
     <T title color={gold} size={compact?15:16} style={{flexShrink:1}}>{target??('Beat '+score)}</T>
    </View>
    <CTA label={compact&&primary==='Play '+land?'Play':primary??'Take the grove'} accessibilityLabel={primary} icon="icons/banner" onPress={start} testID="attack"/>
   </LinearGradient>
   <Tabs go={go}/>
  </View>
  </View>
  </Screen.Provider>
 </View>
}

export function BattleHeader({life,max,time,exit,other='Bot',night=false}:{life:number[],max:number,time:string,exit?:()=>void,other?:string,night?:boolean}){
 const {h}=useScreen(),small=h<745
 const wall=(i:number)=><View style={{width:'34%',gap:4}}>
  <View style={{...spread,flexDirection:i?'row-reverse':'row'}}>
    <T title size={17} color={white}>{i?other:'You'}</T>
    <T title size={small?23:29} color={white}>{life[i]}</T>
  </View>
  <View style={{backgroundColor:ink,height:15,borderRadius:5,borderWidth:2,borderColor:ink,alignItems:i?'flex-end':'flex-start',overflow:'hidden'}}>
   <LinearGradient colors={i?['#5DE6FF','#1369C4']:['#FF8060',crimson]} style={{width:life[i]/max*100+'%' as any,height:11,borderColor:i?'#5ED3FF':'#FF664C',borderWidth:1,borderRadius:3}}/>
  </View>
 </View>
 return <LinearGradient colors={[navy,night?'#15396B':'#184F8F','#237FD1']} style={{paddingTop:small?0:8,paddingBottom:small?0:7}}>
  <View style={{...row,paddingHorizontal:16}}>
   <View style={{position:'absolute',left:10}}><Back onPress={exit}/></View>
   <View style={{...row,gap:5}}><Pic name="icons/crew" size={31}/><T color={white} title size={small?26:31} style={{transform:[{skewX:'-8deg'}]}}>SIEGE</T></View>
  </View>
  <View style={{...spread,paddingHorizontal:17,marginTop:small?-4:0}}>{wall(0)}<Clock text={time} size={small?60:79}/>{wall(1)}</View>
 </LinearGradient>
}
export function Loadout({late,choose,night=false}:{late:boolean,choose?:(i:number)=>void,night?:boolean}){
 const {h,w}=useScreen(),small=h<750
 return <View style={{paddingHorizontal:14,paddingTop:small?2:13,paddingBottom:small?12:Math.max(18,h*.035),flexGrow:1,justifyContent:'space-evenly',gap:small?6:10}}>
  {!small&&<T color={gold} size={15} title style={{letterSpacing:2,textAlign:night?'left':'center'}}>{late?'FINAL VOLLEY':'CHOOSE YOUR SHOT'}</T>}
  <T color={white} title size={small?24:32} style={{textAlign:night?'left':'center'}}>{small&&late?'Final volley':'Load your catapult'}</T>
  <View style={{...spread,gap:6}}>
   {['Light','Heavy','Shield'].map((name,i)=><Tap key={name} label={name} style={{flex:1}} onPress={()=>choose?.(i)}>
    <LinearGradient colors={night?['#264A74','#102543']:['#FFF4D8','#D1AA70']} style={{alignItems:'center',borderTopWidth:2,borderBottomWidth:5,borderLeftWidth:1,borderRightWidth:1,borderColor:night?'#547AA8':'#735037',borderTopColor:night?'#92BEED':'#FFF6C4',borderBottomColor:night?'#060F1A':'#8D591A',borderRadius:night?6:16,paddingVertical:small?6:11}}>
     <Pic name={'siege/'+name.toLowerCase()} size={small?39:Math.min(78,w*.185)}/>
     <T size={small?18:21} title color={night?white:ink}>{name}</T>
     <T size={15} color={night?gold:ink}>{['1 damage','3 damage','Block'][i]}</T>
     {!small&&<T size={15} color={night?'#BEDDFF':'#502610'}>{['Easy','Hard','Medium'][i]}</T>}
    </LinearGradient>
   </Tap>)}
  </View>
 </View>
}
export function ArenaTop({time,step,points,onExit}:{time:string,step:string,points:number,onExit?:()=>void}){
 const {h}=useScreen(),small=h<730
 return <LinearGradient colors={['#701825','#B62725','#F54230']} style={{paddingTop:small?0:12,paddingHorizontal:12,paddingBottom:small?4:11}}>
  <View style={{...spread}}>
   <Back onPress={onExit}/><T title color={white} size={small?21:24} style={{textShadowOffset:{width:0,height:2},textShadowColor:'#661412'}}>Nobody Said That</T><View style={{width:44}}/>
  </View>
  <View style={{...spread,paddingHorizontal:7}}>
   <T color={white} title size={17}>{step}</T>
   <View style={{...row,borderRadius:9,borderWidth:2,borderColor:'#FFD390',backgroundColor:ink,paddingVertical:2,paddingHorizontal:13}}><T title size={23} color={white}>{time}</T></View>
   <View style={{...row,gap:4}}><Pic name="icons/medal" size={32}/><T title color={white} size={18}>{points} pts</T></View>
  </View>
 </LinearGradient>
}
