import React from 'react'
import {View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'

// One small textured insert across both rulers. The surrounding track owns input.
export const MeasureGrip=React.memo(function MeasureGrip(){
 return <View pointerEvents="none" style={{width:32,height:32,borderRadius:16,backgroundColor:'#BBAE91',boxShadow:'0 2px 5px rgba(4,11,30,0.32)'}}>
   <LinearGradient colors={['#FFFCED','#EEE6CC']} style={{height:30,borderRadius:16,alignItems:'center',justifyContent:'center',gap:2}}>
     {[0,1].map(i=><View key={i} style={{flexDirection:'row',gap:3}}>
       {[0,1,2].map(j=><View key={j} style={{width:3,height:3,borderRadius:2,backgroundColor:'#30445B'}}/>)}
     </View>)}
   </LinearGradient>
 </View>
})
