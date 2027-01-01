import React from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {GameId,Locale} from '../packages/game-core/common'
import {type Grove,PETALS} from '../packages/game-core/grove'
import {T,Pic,Tap,center,row,fill,white,ink,gold,useScreen} from './ui'
import {Back,navy} from './Chrome'
import {titles} from './Arcade'
import {Miniature} from './ArcadeDisplay'
import {GroveBadge} from './GroveBadge'
import {groveWords} from './groveCopy'
import {translate} from './words'
import {SkyWorld} from './Realms'
import {useTimeline} from './Motion'

function Jewel({petals,size}:{petals:number,size:number}){
 const {calm,reduced}=useScreen()
 const still=calm||reduced
 const t=useTimeline(700,!still)
 const settle=still?0:Math.exp(-6*t)*Math.cos(8*t)*(1-t)
 return <View testID="grove-jewel" pointerEvents="none" style={{
    ...center,width:size,height:size,transform:[{scale:1-settle*.22},{rotate:(settle*-15)+'deg'}]}}>
   <View style={{...fill,borderRadius:size,backgroundColor:'#07385388',borderWidth:2,borderColor:'#FFF3ACAB'}}/>
   <View style={{...fill,margin:size*.035,borderRadius:size,borderColor:'#FFEEAC90',borderWidth:1}}/>
   <GroveBadge petals={petals} size={size}/>
 </View>
}

type Props={progress:Grove,locale:Locale,close:()=>void,show:()=>void,play:(game:GameId)=>void}
export function GroveRoom({progress,locale,close,show,play}:Props){
 const {w,h}=useScreen()
 const wide=w>=550&&h<530,short=h<690
 const {paths,petals}=progress
 const done=petals===PETALS
 const text=groveWords(locale)
 const tiny=wide&&h<300
 const size=wide?Math.min(210,w*.34,h-123):Math.min(w*.62,h*(done?.35:short?.215:.26),234)
 const art=<View style={{...center,width:'100%',paddingVertical:wide?3:10,gap:wide?5:9}}>
   <Jewel size={size} petals={petals}/>
   <View style={{...row,borderRadius:18,borderWidth:1.5,borderColor:'#FFD77B',backgroundColor:'#102A47F2',
     paddingHorizontal:wide?8:14,paddingVertical:4,maxWidth:'96%'}}>
     <T title verbatim testID="grove-total" size={wide?16:short?17:20} color="#FFE498" style={{flexShrink:1}}>
       {text.petals+' '+petals+'/'+PETALS}
     </T>
   </View>
 </View>
 const header=<View style={{...row,minHeight:48,paddingHorizontal:5,backgroundColor:'#0F203AD9'}}>
   <Back onPress={close} testID="grove-back"/>
   <T title verbatim size={wide?19:24} color={white} style={{flex:1}}>{text.title}</T>
   <View style={{width:44}}/>
 </View>
 return <View testID="golden-grove" style={{flex:1,backgroundColor:navy,flexDirection:wide?'row':'column'}}>
  <SkyWorld world={1} flight={false}/>
  <LinearGradient colors={['#32184E37','#0A2848A1','#081C38']} style={fill}/>
  {wide?<View style={{width:'43%'}}>{header}<View style={{...center,flex:1}}>{art}</View></View>:header}
  <View style={{flex:1,backgroundColor:wide?'#0A1E39E6':'transparent'}}>
    <ScrollView bounces={false} contentContainerStyle={{flexGrow:1,justifyContent:done?'center':'flex-start'}}>
      {!wide&&art}
      <View style={{gap:8,paddingHorizontal:short?12:18,paddingVertical:short?9:14,
         borderTopLeftRadius:wide?0:28,borderTopRightRadius:wide?0:28,
         ...(done&&!wide?{marginHorizontal:15,borderRadius:28,paddingVertical:22,borderWidth:1,borderColor:'#5A6985'}:{}),backgroundColor:'#0B2140F2',flexGrow:done?0:1}}>
        <T title verbatim color="#90F4E2" size={short?17:20}>{done?text.complete:tiny?text.choose:text.earned}</T>
        <T verbatim color="#F0F6FF" size={short?16:18}>{done?text.full:tiny?text.short:text.how}</T>
        {!done&&!tiny&&<T title verbatim color={gold} size={short?17:20} style={{marginTop:2}}>{text.choose}</T>}
        {paths.map(({game,rounds,target},index)=>{
          const title=translate(locale,titles[game])
          const count=rounds+' / '+target
          return <Tap key={game} verbatim testID={'grove-play-'+game} feedback="launch"
            face={index===0?'blue':'slate'} label={text.start+' · '+title} hint={text.next+' · '+text.rounds+' '+count}
            style={{minHeight:short?54:64}} onPress={()=>play(game)}>
            <View style={{...row,width:'100%',gap:8,paddingVertical:6,paddingHorizontal:9}}>
              <Miniature game={game} size={short?34:42}/>
              <View style={{flex:1,gap:5}}>
                <T title verbatim size={short?16:18} color={white} style={{textAlign:'left'}}>{title}</T>
                <View style={{height:6,backgroundColor:'#09203B',borderRadius:5,overflow:'hidden'}}>
                  <View style={{height:6,width:`${100*rounds/target}%`,backgroundColor:'#91F4D2',borderRadius:5}}/>
                </View>
              </View>
              <T title verbatim color="#FFF2B9" size={short?16:18}>{count}</T>
              <Pic name="icons/back" size={18} style={{transform:[{rotate:'180deg'}]}}/>
            </View>
          </Tap>
        })}
      </View>
    </ScrollView>
    <View style={{paddingHorizontal:12,paddingVertical:wide?5:10,backgroundColor:'#0B2140'}}>
      <Tap raised label={text.show} verbatim testID="grove-show" onPress={show}
        style={{minHeight:wide?48:short?54:64}}>
        <View style={{...row,paddingHorizontal:14,paddingVertical:6,gap:9}}>
          <Pic name="icons/map" size={27}/>
          <T title verbatim size={short?18:21} color={ink} style={{flexShrink:1}}>{text.show}</T>
        </View>
      </Tap>
    </View>
  </View>
 </View>
}
