import React,{useEffect,useState} from 'react'
import {Image,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {collections,type Family} from '../packages/game-core/realmWardrobe'
import {T,fill,row,useScreen} from './ui'
import {art} from './art'
import {useTimeline} from './Motion'
import {playEffect} from './sound'

// The verdict, personal best and score all describe the same finished round.
// Move the reflection across the enamel instead of counting up through false scores.
export function RoundScore({score,size,beside,quiet}:{score:number,size:number,beside:boolean,quiet:boolean}){
 const {calm,reduced}=useScreen()
 const active=score>0&&!quiet
 const t=useTimeline(600,active&&!calm,false,30)
 const settled=calm||reduced||t>=1
 useEffect(()=>{if(active&&settled)return playEffect('score-lands',1,1)},[active,settled])
 const radius=beside?14:17
 return <View style={{borderRadius:radius,backgroundColor:'#060F21',paddingBottom:3,marginBottom:-3}}>
   <View style={{...row,gap:beside?4:6,paddingHorizontal:beside?8:15,paddingVertical:1,
     borderRadius:radius,overflow:'hidden',borderWidth:1,borderColor:score?'#FFE09F99':'#A3C2E166'}}>
     <LinearGradient colors={['#1A3452','#0A1932']} style={fill}/>
     {active&&!settled&&<LinearGradient pointerEvents="none" start={{x:0,y:.5}} end={{x:1,y:.5}}
        colors={['#BEEDFF00','#BEEDFF21','#BEEDFF00']}
        style={{position:'absolute',width:'44%',top:-30,bottom:-30,left:`${-55+170*t}%`,transform:[{rotate:'18deg'}]}}/>}
     <T title size={size} testID="result-score" color={score?'#FFDA79':'#FDF4E6'}>{score}</T>
     <T size={beside?16:19} color="#BDD1E9">/ 100</T>
   </View>
 </View>
}

// Start decoding at mount. A pair touches down during poses 5 and 6 of the cheer.
// Only the first two join the character. All award cards remain available below.
export function NewFriends({size,awards}:{size:number,awards:Family[]}){
 const {calm,reduced}=useScreen()
 const [loaded,reveal]=useState<Family[]>([])
 const still=calm||reduced
 const elapsed=useTimeline(1060,!still)*1060
 const side=Math.max(27,size*.25)
 return <View style={fill} pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
   {awards.slice(0,2).map((world,i)=>{
     const family=collections[world]
     const age=still?500:elapsed-595-135*i
     const drop=Math.max(0,Math.min(1,age/228))
     const rebound=Math.max(0,Math.min(1,(age-228)/97))
     const press=Math.sin(Math.PI*rebound)
     const spot=size*.21-side/2
     return <View key={world} testID={'result-companion-'+i} style={{position:'absolute',bottom:'22%',
       ...(i?{right:spot}:{left:spot}),width:side,height:side,opacity:Math.max(0,Math.min(1,age/75))}}>
       {loaded.includes(world)&&<View testID={'result-shadow-'+i} style={{position:'absolute',bottom:0,left:0,
         opacity:drop,width:side,height:side}}>
         {[.84,.62,.48].map((diameter,n)=>{
           const d=diameter*side
           return <View key={n} style={{position:'absolute',left:(side-d)/2,bottom:side*.09-d/2,width:d,height:d,
             borderRadius:d/2,backgroundColor:'#3118272E',transform:[{scaleY:.23-.025*n}]}}/>
         })}
       </View>}
       <Image accessible={false} source={art[family.looks[family.mascot].pet]} fadeDuration={0} resizeMode="contain"
         onLoad={()=>reveal(prev=>prev.includes(world)?prev:[...prev,world])}
         style={{width:side,height:side,transform:[
         {translateY:side*(-.4*(1-drop*drop)+.033*press)},{scaleX:1+.055*press},{scaleY:1-.075*press}]}}/>
     </View>
   })}
 </View>
}
