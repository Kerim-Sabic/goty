import React from 'react'
import {View} from 'react-native'

// The 512px masters leave extra space below the long packs and gliders.
// Use the neutral foot position for every pose so a jump retains its arc.
const baseline:Record<string,number>={
 'cloudbreak-wear/0':469,'cloudbreak-wear/2':451,'cloudbreak-wear/6':440,
}

export function CostumePose({art,size,children}:{art:string,size:number,children:React.ReactNode}){
 const foot=baseline[art]
 if(!foot)return <>{children}</>
 return <View pointerEvents="none" style={{width:size,height:size,transform:[{translateY:size*(480-foot)/512}]}}>
   {children}
 </View>
}
