import React from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {Screen,useScreen,T,Pic,Sky,CTA,Tap,white,ink,coral,gold,crimson,well,row,spread,center,fill,skies,IconFace,ArrowFace} from './ui'
import {Island,MapReady,type Plot} from './Island'

export const navy='#0D203B'
export function Back({onPress,disabled,testID}:{onPress?:()=>void,disabled?:boolean,testID?:string}){
 const {connectionHint}=useScreen()
 return <Tap feedback="back" label="Back" hint={connectionHint} testID={testID} disabled={disabled} onPress={onPress} style={{...center,width:44,height:44,borderRadius:22}}>
   <ArrowFace/>
   {connectionHint&&<View pointerEvents="none" testID="connection-signal" style={{position:'absolute',bottom:0,right:0,
     width:19,height:19,borderRadius:10,backgroundColor:navy,borderWidth:1.5,borderColor:gold,...center}}>
     <View style={{flexDirection:'row',alignItems:'flex-end',gap:1.5}}>
       {[4,7,10].map(height=><View key={height} style={{height,width:2,borderRadius:1,backgroundColor:gold}}/>)}
     </View>
     <View style={{position:'absolute',width:15,height:4,backgroundColor:gold,borderColor:navy,borderWidth:1,transform:[{rotate:'45deg'}]}}/>
   </View>}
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
import {Resources} from './Resources'
import {Tabs} from './Navigation'
export {Tabs}
type CompassProps={actionIcon?:'icons/scout'|'icons/banner'|'ui/play',panel?:number,tiles:Plot[],size:number,phase:keyof typeof skies,score:number,name:string,land:string,banners:number,scouts:number,coins:number,headline?:string,details?:string,primary?:string,select?:(tile:Plot)=>void,go?:(name:string)=>void,start?:()=>void,children?:React.ReactNode,content?:React.ReactNode,sky?:React.ReactNode,heading?:React.ReactNode}
export function Compass({actionIcon,tiles,size,phase,name,headline,land,score,banners,scouts,coins,select,go,start,primary,details,children,content,sky,heading,panel}:CompassProps){
 const [painted,setPainted]=React.useState(false)
 const screen=useScreen(),{h,large}=screen,w=panel??screen.w,short=h<740,night=phase==='night'
 const compact=w<410||short||large
 // Keep the game name in the status strip, without repeating it on a second
 // line of the button over the front row of tiles.
 const target=compact&&details==='Beat '+score&&land==='Nobody Said That'?'> '+score:details
 // On short phones the second line would cover the last Lockpick badge.
 // The capture message already identifies the grove.
 const captureOnly=h<(large?690:640)&&details?.startsWith('Grove captured')
 const stacked=!captureOnly&&compact&&!!details&&details.length>20
 // The private island has staggered rows less than a finger apart. Keep
 // direct picks precise and offer a second route using the same selection.
 const current=select&&tiles.length===14?tiles.findIndex(tile=>tile.active):-1
 const cycling=current>=0
 const suggested=cycling&&!!tiles[current].suggestion
 const campaign=!!panel&&!cycling
 const shallow=!!panel&&h<318
 const fullRail=!!panel&&cycling
 const lang=screen.locale??'en'
 function cycle(forward:boolean){
   const index=(current+(forward?1:-1)+tiles.length)%tiles.length
   const label={
    en:['Previous plot','Next plot'],bs:['Prethodno polje','Sljedeće polje'],
    hr:['Prethodno polje','Sljedeće polje'],sr:['Претходно поље','Следеће поље']
   }[lang][forward?1:0]
   return <Tap quiet testID={forward?'plotNext':'plotPrevious'} label={label} verbatim
    onPress={()=>select?.(tiles[index])} style={{...center,width:46,height:46}}>
     <ArrowFace forward={forward} size={38}/>
   </Tap>
 }
 return <View style={{flex:1,overflow:'hidden'}}>
  {sky&&<LinearGradient pointerEvents="none" colors={skies[phase]} style={fill}/>}
  {sky??<Sky phase={phase}/>}
  <MapReady.Provider value={setPainted}>
  {content??<Island tiles={tiles} side={size} select={select}/>}
  </MapReady.Provider>
  <Screen.Provider value={panel?{...screen,w:panel}:screen}>
  <View style={panel?{height:fullRail?h-48:h,width:panel,alignSelf:'flex-end',backgroundColor:'#071830DE'}:{flex:1}} pointerEvents="box-none">
  <Resources banner={banners} scout={scouts} gold={coins} settings={()=>go?.('Settings')}/>
  {heading}
  {!heading&&headline&&<View pointerEvents="none" style={{alignItems:night?'flex-start':'center',marginHorizontal:16,marginTop:3}}>
   {!short&&<T title color={night?gold:ink} size={15} style={{letterSpacing:1.65}}>{headline}</T>}
   <T title color={white} size={short?30:42} style={{textShadowColor:night?'#192744':'#18579F',textShadowRadius:1,textShadowOffset:{width:0,height:3},transform:[{skewX:night?'-9deg':'0deg'}]}}>{name}</T>
  </View>}
  {children}
  {campaign?<View style={{flex:1,paddingHorizontal:6}}>
   <ScrollView bounces={false} contentContainerStyle={{...center,flexGrow:1}}>
    <View testID="map-status" accessibilityLiveRegion="polite" style={{width:'100%',paddingVertical:2}}>
     <T title size={shallow?15:19} color={white} style={shallow?{lineHeight:20}:undefined}>{land}</T>
     <T title size={shallow?15:17} color={gold} style={shallow?{lineHeight:20}:undefined}>{target}</T>
    </View>
   </ScrollView>
   <Tap raised label={primary??land} feedback={cycling?'launch':undefined} testID="attack" disabled={!painted} onPress={start} style={{minHeight:shallow?48:56}}>
    <View style={{...row,gap:4,width:'100%',paddingHorizontal:8}}>
     {actionIcon&&<Pic name={actionIcon} size={24}/>}
     <T title size={shallow?17:20} style={{flexShrink:1}}>{primary}</T>
    </View>
   </Tap>
   <View style={{height:shallow?2:6}}/>
  </View>:<View pointerEvents={cycling?'box-none':'auto'} style={{marginTop:'auto'}}>
   {shallow?<View style={{...row,height:54,paddingHorizontal:5,gap:2}}>
     {painted&&cycle(false)}
     <Tap raised label={primary??'Play'} feedback={cycling?'launch':undefined} testID="attack" disabled={!painted} onPress={start} style={{flex:1,height:52}}>
       <View testID="map-status" accessibilityLiveRegion="polite" style={{...center,paddingHorizontal:10,width:'100%'}}>
         <View style={{...row,gap:3}}>
           <Pic name="ui/play" size={22}/>
           <T title lines={1} size={16} style={{flexShrink:1,lineHeight:21}}>{primary==='Play '+land?land:primary??land}</T>
         </View>
         <T title lines={1} verbatim={suggested} testID={suggested?"map-progress":undefined} color="#52330A" size={15} style={{lineHeight:19}}>{target??('Beat '+score)}</T>
       </View>
     </Tap>
     {painted&&cycle(true)}
   </View>:<LinearGradient pointerEvents={cycling?'box-none':'auto'} colors={['#0D203B00','#0F1E37E6',navy]} style={{paddingTop:cycling&&short?1:9,paddingHorizontal:20,paddingBottom:short?5:15}}>
    <View style={cycling?{...row,alignSelf:'center',width:Math.min(w-14,460),minHeight:46,marginBottom:6,gap:4}:undefined}>
    {cycling&&painted&&cycle(false)}
    <View testID="map-status" accessibilityLiveRegion={cycling?'polite':undefined} style={{...row,flexDirection:stacked?'column':'row',alignSelf:'center',backgroundColor:cycling?'#0B1C36F2':ink,borderRadius:17,paddingHorizontal:compact?11:16,paddingVertical:6,marginBottom:cycling?0:7,gap:stacked?1:9,...(cycling?{flex:1,paddingVertical:2,minHeight:42,justifyContent:'center',flexDirection:'column',gap:0}:null)}}>
     {!captureOnly&&<T title size={compact?15:17} color={white} style={{flexShrink:1}}>{land}</T>}
     <T title verbatim={suggested} testID={suggested?"map-progress":undefined} color={suggested?"#80F7DD":gold} size={compact?15:16} style={{flexShrink:1}}>{target??('Beat '+score)}</T>
    </View>
    {cycling&&painted&&cycle(true)}
    </View>
    <CTA disabled={!painted} size={panel?18:24} style={panel?{minHeight:54}:undefined} label={compact&&primary==='Play '+land?'Play':primary??'Take the grove'} accessibilityLabel={primary} icon={cycling?'ui/play':actionIcon} onPress={start} feedback={cycling?'launch':undefined} testID="attack"/>
   </LinearGradient>}
  </View>}
  {!fullRail&&<Tabs go={go} compact={shallow}/>}
  </View>
  </Screen.Provider>
  {fullRail&&<Tabs go={go} compact/>}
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
