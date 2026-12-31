import React,{useEffect,useState} from 'react'
import {AppState,View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {hasPlus} from '../packages/game-core/achievements'
import {monthlyOutfit,monthlyNames,monthNames,chooseMonthly} from '../packages/game-core/monthly'
import {Titlebar,Character,cap,type Hub} from './Lodge'
import {navy} from './Chrome'
import {fx} from './sound'
import {SkyWorld} from './Realms'
import {translate} from './words'
import {Pic,T,Tap,CTA,white,ink,gold,fill,row,center,useScreen} from './ui'
// Re-evaluate the UTC month after suspension and on a day boundary. A full
// month timeout may exceed the native timer range.
export function useUtcMonth(){
 const [month,update]=useState(()=>new Date().getUTCMonth())
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>
  const sync=()=>{
   clearTimeout(timer)
   const now=Date.now()
   update(new Date(now).getUTCMonth())
   timer=setTimeout(sync,86400000-now%86400000+100)
  }
  sync()
  const sub=AppState.addEventListener('change',state=>{if(state==='active')sync()})
  return ()=>{clearTimeout(timer);sub.remove()}
 },[])
 return month
}
const wardrobeCopy={
 en:{preview:'Only the current outfit can be worn.',only:'Wear this month only',current:'This month'},
 bs:{preview:'Možeš nositi samo odjeću ovog mjeseca.',only:'Nosi samo ovog mjeseca',current:'Ovaj mjesec'},
 hr:{preview:'Možeš nositi samo odjeću ovog mjeseca.',only:'Nosi samo ovog mjeseca',current:'Ovaj mjesec'},
 sr:{preview:'Можеш носити само одећу овог месеца.',only:'Носи само овог месеца',current:'Овај месец'}
}
export function Monthly({save,set,go}:Hub){
 const {h,w}=useScreen()
 const now=useUtcMonth(),copy=wardrobeCopy[save.locale]
 const [preview,show]=useState<number>(),[pose,celebrate]=useState(0)
 const at=preview??now,item=monthlyOutfit(at),active=hasPlus(save)
 const worn=active&&at===now&&save.skin===item.skin&&save.role===item.role
 const equip=()=>{
  if(!active){go('Shop/plus-month');return}
  const look=chooseMonthly(save,at,Date.now())
  if(look){set(look);celebrate(pose+1);fx('level-up')}
 }
 const small=h<710
 const size=Math.min(w*.78,h*(small?.23:.33))
 const label=(month:number)=>monthNames[save.locale][month]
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
    <T verbatim color={gold} title size={18}>{label(at)} · {translate(save.locale,cap(item.role))}</T>
   </View>
   <View style={{...row,flexWrap:'wrap',gap:4}}>
    {monthlyNames.map((name,i)=><Tap label={label(i)+', '+translate(save.locale,name)+(i===now?', '+copy.current:'')} testID={'month-'+i} selected={i===at} key={name} onPress={()=>show(i===now?undefined:i)}>
     <View style={{backgroundColor:i===at?'#235389':'#102C50',borderWidth:i===at?2:1,borderColor:i===at?gold:i===now?'#70FFE5':'#375576',borderRadius:14,width:Math.floor((w-44)/4),height:Math.max(44,Math.min(89,h*(small?.091:.105))),...center}}>
      <Pic name={'monthly/'+i} size={Math.min((w-60)/4,h*(small?.083:.10))}/>
      {i===now&&<Pic name="icons/crown" size={17} style={{position:'absolute',right:2,bottom:2}}/>}
     </View>
    </Tap>)}
   </View>
   <View style={{gap:8}}>
    <T size={small?15:17} color={white} verbatim>{at===now?copy.only:copy.preview}</T>
    <CTA label={!active?at===now?'Available with Plus':'View Plus':worn?'Equipped':at!==now?'Current outfit':'Equip'} testID="monthly-wear" disabled={worn} onPress={active&&at!==now?()=>show(undefined):equip}/>
   </View>
  </ScrollView>
 </View>
}
