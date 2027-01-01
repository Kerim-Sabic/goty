import React from 'react'
import {View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {T,center,row,useScreen} from './ui'

// A fixed-height rail keeps the work surface still when a score gains digits.
export function PuzzleCount({children,compact,label,value,testID,spoken}:{
 children:React.ReactNode,compact:boolean,label:string,value?:string|number,testID?:string,spoken?:string
}){
 const {large}=useScreen()
 return <LinearGradient colors={['#213B5B','#10233F']} style={{...row,flex:1,maxWidth:490,height:40,
   borderRadius:14,borderTopColor:'#FFFFFF2E',borderTopWidth:1}}>
  <View style={{...center,flex:1.25}}>{children}</View>
  <View style={{width:1,height:23,backgroundColor:'#BDD1E94D'}}/>
  <View accessible accessibilityLabel={spoken??(value==null?label:label+' '+value)}
   style={{...center,flex:1,flexDirection:compact?'column':'row',gap:compact?0:6}}>
   <T verbatim lines={1} color={value==null?'#72E8D4':'#D6E7FA'}
    style={{fontSize:compact?14:large?16:15,lineHeight:compact?17:21}}>{label}</T>
   {value!=null&&<T verbatim title lines={1} color="#FFD065" testID={testID}
    style={{fontSize:compact?18:20,lineHeight:compact?20:25,letterSpacing:0}}>{value}</T>}
  </View>
 </LinearGradient>
}
