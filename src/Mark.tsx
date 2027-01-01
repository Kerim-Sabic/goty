import React from 'react'
import {View,Image,Platform,type ViewStyle} from 'react-native'
import {columns,markKeys,markURI,type MarkName} from './marks'

const rows=Math.ceil(markKeys.length/columns)
const urls=new Map<MarkName,string>()
export function Mark({name,size,style}:{name:MarkName,size:number,style?:ViewStyle}){
 const i=markKeys.indexOf(name)
 const frame={width:size,height:size,overflow:'hidden' as const,...style}
 if(Platform.OS==='web'){
   if(!urls.has(name))urls.set(name,markURI(name))
   return <View pointerEvents="none" style={frame}><img alt="" draggable={false} src={urls.get(name)}
     style={{width:'100%',height:'100%',pointerEvents:'none'}}/></View>
 }
 return <View pointerEvents="none" style={frame}>
  <Image accessible={false} fadeDuration={0} resizeMode="stretch" source={require('../assets/interface/marks.webp')}
   style={{position:'absolute',width:columns*size,height:rows*size,left:-(i%columns)*size,top:-Math.floor(i/columns)*size}}/>
 </View>
}
