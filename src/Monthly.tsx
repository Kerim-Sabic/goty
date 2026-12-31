import React,{useState} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {hasPlus} from '../packages/game-core/achievements'
import {monthlyOutfit,monthlyNames,chooseMonthly} from '../packages/game-core/monthly'
import {Titlebar,Character,cap,type Hub} from './Lodge'
import {navy} from './Chrome'
import {fx} from './sound'
import {SkyWorld} from './Realms'
import {translate} from './words'
import {Pic,T,Tap,CTA,white,ink,gold,fill,row,center,useScreen} from './ui'
export function Monthly({save,set,go}:Hub){
 const {h,w}=useScreen()
 const [at,show]=useState(new Date().getUTCMonth()),[pose,celebrate]=useState(0)
 const now=new Date().getUTCMonth(),item=monthlyOutfit(at),active=hasPlus(save)
 const worn=active&&at===now&&save.skin===item.skin
 const equip=()=>{
  if(!active){go('Shop/plus-month');return}
  const look=chooseMonthly(save,at,Date.now())
  if(look){set(look);celebrate(pose+1);fx('level-up')}
 }
 const small=h<680
 const size=Math.min(w*.78,h*(small?.24:.34))
 const label=(month:number)=>new Intl.DateTimeFormat(save.locale,{timeZone:'UTC',month:'long'}).format(new Date(Date.UTC(2027,month,15)))
 return <View style={{flex:1,backgroundColor:navy}} testID="monthly">
  <SkyWorld world={[4,1,0,5,1,0,5,3,2,3,1,4][at]} flight={false}/>
  <LinearGradient style={fill} colors={['#0E253E55','#10234413',navy,navy]} locations={[0,.24,.59,1]}/>
  <Titlebar label="Plus collection" back={()=>go('Plus')}/>
  <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-around',paddingHorizontal:15,gap:small?5:12,paddingBottom:small?7:20}}>
   <View style={center}>
    <Tap label="Celebrate" onPress={()=>celebrate(pose+1)}>
     <Character key={at+'-'+pose} role={item.role} skin={item.skin} width={size} cheer/>
    </Tap>
    <T title color={white} size={small?23:30} style={{textShadowColor:ink,textShadowRadius:6}}>{item.title}</T>
    <T verbatim color={gold} title size={18}>{cap(label(at))} · {translate(save.locale,cap(item.role))}</T>
   </View>
   <View style={{...row,flexWrap:'wrap',gap:4}}>
    {monthlyNames.map((name,i)=><Tap label={name} testID={'month-'+i} key={name} onPress={()=>show(i)}>
     <View style={{backgroundColor:i===at?'#235389':'#102C50',borderWidth:i===at?2:1,borderColor:i===at?gold:i===now?'#70FFE5':'#375576',borderRadius:14,width:(w-44)/4,height:Math.min(89,h*(small?.091:.105)),...center}}>
      <Pic name={'monthly/'+i} size={Math.min((w-60)/4,h*(small?.083:.10))}/>
     </View>
    </Tap>)}
   </View>
   <View style={{gap:8}}>
    <T size={16} color={white} verbatim>{translate(save.locale,'Current month')} · {translate(save.locale,monthlyNames[now])}</T>
    <CTA label={!active?'Available with Plus':worn?'Equipped':at!==now?'Current outfit':'Equip'} testID="monthly-wear" disabled={worn} onPress={active&&at!==now?()=>show(now):equip}/>
   </View>
  </ScrollView>
 </View>
}
