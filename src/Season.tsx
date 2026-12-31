import React,{useState} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {tiers} from '../packages/game-core/catalog'
import {hasPass,mayWear,worn} from '../packages/game-core/achievements'
import {Titlebar,type Hub} from './Lodge'
import {T,Tap,CTA,Pic,spread,center,fill,white,gold,useScreen} from './ui'
import {fx} from './sound'
import {navy} from './Chrome'
import {SkyWorld} from './Realms'
import {pinArt} from './Pin'

export function Season({save,set,go}:Hub){
 const {w,h}=useScreen(),stash=save.keepsakes,xp=stash?.xp??0
 const tier=Math.min(40,Math.floor(xp/60))
 const available=tiers.filter(t=>mayWear(save,t.id))
 const equipped=worn(save)
 const [id,view]=useState(equipped?.id??available.at(-1)?.id??4)
 const selection=id<0?{title:'Golden hex',id,xp:0,free:true}:tiers[id-1]
 const locked=!mayWear(save,id),active=equipped?.id===id
 const action=()=>{if(!stash||locked)return;set({keepsakes:{...stash,pin:active?undefined:id}});fx('dial-locks')}
 const size=Math.min(w*.46,h*.215)
 const stamps=[...(stash?.goldDays??[])].reverse().map(day=>({id:-day,xp:0,title:'Golden hex · '+new Date(day*86400000).toISOString().slice(0,10),free:true}))
 return <View style={{flex:1,backgroundColor:navy}}>
   <SkyWorld world={save.world} flight={false}/><LinearGradient colors={['#0A203B55',navy,navy]} locations={[0,.44,1]} style={fill}/>
   <Titlebar label="Season rewards" back={()=>go('Hero')}/>
   <View style={{...center,paddingHorizontal:18,gap:1}}>
     <T title color={gold} size={16}>{tier} / 40 tiers   ·   {xp} XP</T>
     <Pic name={pinArt(id)} size={size}/>
     <T title color={white} size={25}>{selection.title}</T>
     <T color={gold} size={16}>{id<0?'Held the golden hex':!selection.free&&!hasPass(save)?'Season Pass':locked?(selection.xp-xp)+' XP to go':active?'Equipped':'In your collection'}</T>
     <View style={{alignSelf:'stretch',backgroundColor:'#446183',height:6,borderRadius:3,marginVertical:10}}>
      <View style={{width:(tier===40?100:xp%60*100/60)+'%' as `${number}%`,height:6,borderRadius:3,backgroundColor:gold}}/>
     </View>
   </View>
   <ScrollView testID="season-tiers" contentContainerStyle={{paddingHorizontal:14,paddingBottom:17}}>
    {[...stamps,...tiers].map(t=>{
      const unlocked=mayWear(save,t.id),selected=id===t.id
      return <Tap key={t.id} label={t.title} testID={'tier-'+t.id} onPress={()=>view(t.id)}>
       <View style={{...spread,borderBottomWidth:1,borderColor:'#325473',paddingHorizontal:6,paddingVertical:4,gap:9,backgroundColor:selected?'#244669':navy}}>
        <Pic name={pinArt(t.id)} size={55}/>
        <View style={{flex:1}}>
         <T title color={selected?gold:white} size={18} style={{textAlign:'left'}}>{t.title}</T>
         <T color={unlocked?gold:'#BDD5EE'} size={15} style={{textAlign:'left'}}>{t.id===equipped?.id?'Equipped':unlocked?'Ready to wear':(t.free?'Free':'Pass')+' · '+t.xp+' XP'}</T>
        </View>
        {t.id>0&&<T title color={white}>#{t.id}</T>}
       </View>
      </Tap>
    })}
   </ScrollView>
   <CTA testID="pin-reward" style={{margin:16}} onPress={locked?()=>go(selection.free||hasPass(save)?'Play':'Shop/season'):action} label={locked?selection.free||hasPass(save)?'Play a round':'Preview in shop':active?'Remove pin':'Wear pin'}/>
 </View>
}
