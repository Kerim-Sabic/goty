import React,{useState} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {tiers} from '../packages/game-core/catalog'
import {hasPass,mayWear,worn} from '../packages/game-core/achievements'
import {Titlebar,type Hub} from './Lodge'
import {T,Tap,CTA,Pic,spread,center,fill,white,gold,useScreen} from './ui'
import {fx} from './sound'
import {translate} from './words'
import {navy} from './Chrome'
import {SkyWorld} from './Realms'
import {pinArt} from './Pin'

export function Season({save,set,go}:Hub){
 const {w,h}=useScreen(),small=h<700,stash=save.keepsakes,xp=stash?.xp??0
 const tier=Math.min(40,Math.floor(xp/60))
 const available=tiers.filter(t=>mayWear(save,t.id))
 const equipped=worn(save)
 const [id,view]=useState(equipped?.id??available.at(-1)?.id??4)
 const selection=id<0?{title:'Golden hex · '+new Date(-id*86400000).toISOString().slice(0,10),id,xp:0,free:true}:tiers[id-1]
 const locked=!mayWear(save,id),active=equipped?.id===id
 const action=()=>{if(!stash||locked)return;set({keepsakes:{...stash,pin:active?undefined:id}});fx('dial-locks')}
 const size=Math.min(w*.46,h*(small?.155:.215)),tr=(text:string)=>translate(save.locale,text)
 const passNeeded=!selection.free&&!hasPass(save)
 const remaining=Math.max(0,selection.xp-xp)
 const detail=active?tr('Equipped'):id<0?tr('Held the golden hex'):!locked?tr('In your collection'):
   [passNeeded?tr(small&&remaining?'Pass':'Season Pass'):selection.free?tr('Free'):'',remaining?tr(remaining+' XP to go'):''].filter(Boolean).join(' · ')
 const goal=tiers[tiers.length-1].xp
 const progress=Math.min(1,xp/goal)
 const stamps=[...(stash?.goldDays??[])].reverse().map(day=>({id:-day,xp:0,title:'Golden hex · '+new Date(day*86400000).toISOString().slice(0,10),free:true}))
 return <View style={{flex:1,backgroundColor:navy}}>
   <SkyWorld world={save.world} flight={false}/><LinearGradient colors={['#0A203B55',navy,navy]} locations={[0,.44,1]} style={fill}/>
   <Titlebar label="Season rewards" back={()=>go('Hero')}/>
   <View style={{...center,paddingHorizontal:18,gap:1}}>
     <T verbatim title color={gold} size={small?15:17}>{tr(tier+' / 40 tiers')}   ·   {xp} XP</T>
     <Pic name={pinArt(id)} size={size}/>
     <T title color={white} size={small?21:25}>{selection.title}</T>
     <View accessibilityLiveRegion="polite"><T verbatim color={gold} size={small?15:16}>{detail}</T></View>
     <View accessibilityRole="progressbar" accessibilityLabel={tr('Season rewards')} accessibilityValue={{min:0,now:Math.min(goal,xp),max:goal}}
       style={{alignSelf:'stretch',backgroundColor:'#446183',height:6,borderRadius:3,marginVertical:small?7:10}}>
      <View style={{width:`${progress*100}%`,height:6,borderRadius:3,backgroundColor:gold}}/>
     </View>
   </View>
   <ScrollView testID="season-tiers" contentContainerStyle={{paddingHorizontal:14,paddingBottom:17}}>
    {[...stamps,...tiers].map(t=>{
      const unlocked=mayWear(save,t.id),selected=id===t.id
      const info=t.id===equipped?.id?'Equipped':unlocked?'Ready to wear':(t.free?'Free':'Pass')+' · '+t.xp+' XP'
      return <Tap key={t.id} label={tr(t.title)+', '+tr(info)} testID={'tier-'+t.id} selected={selected} onPress={()=>view(t.id)}>
       <View style={{...spread,borderBottomWidth:1,borderColor:'#325473',paddingHorizontal:6,paddingVertical:4,gap:9,backgroundColor:selected?'#244669':navy}}>
        <Pic name={pinArt(t.id)} size={small?46:55}/>
        <View style={{flex:1}}>
         <T title color={selected?gold:white} size={18} style={{textAlign:'left'}}>{t.title}</T>
         <T color={unlocked?gold:'#BDD5EE'} size={15} style={{textAlign:'left'}}>{info}</T>
        </View>
        {t.id>0&&<T title color={white}>#{t.id}</T>}
       </View>
      </Tap>
    })}
   </ScrollView>
   <CTA testID="pin-reward" style={{margin:small?10:16}} onPress={locked?()=>go(selection.free||hasPass(save)?'Play':'Shop/season'):action} label={locked?selection.free||hasPass(save)?'Play a round':'Preview in shop':active?'Remove pin':'Wear pin'}/>
 </View>
}
