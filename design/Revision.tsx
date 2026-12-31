import React from 'react'
import {View,TextInput} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {useScreen,T,Pic,CTA,white,ink,gold,coral,well,row,spread,center,fill} from '../src/ui'
import {type Plot} from '../src/Island'
import {Compass, BattleHeader, Loadout, ArenaTop,navy} from '../src/Chrome'
export function Revision({scene,night}:{scene:string,night:boolean}){
 const {w,h}=useScreen(),small=h<745
 const tiles:Plot[]=[]
 const rows=night?[[6,7],[3,1,5],[0,2],[7,4,6],[3,5]]:[[2],[6,3],[1,7,4],[5,2],[0,3,6],[4,7],[1]]
 const side=Math.min(w*.332,(h-(small?222:326))/(night?3.14:4.22))
 for(const [r,arr] of rows.entries()) for(const [c,land] of arr.entries()){
  const id=tiles.length
  const x=w*.5+(c-(arr.length-1)/2)*side*.95
  const y=h*.5-(small?39:29)+(r-(rows.length-1)*.5)*side*.531
  tiles.push({id,x,y,land,variant:[1,0,0,0,2,1,0,0,0,2,2,2,0,1][id],score:[63,74,52,48,68,71,61,42,73,56,58,49,80,55][id],active:land===2&&r>=2,owner:land===2?undefined:id===6||id===8&&r>3?0:id===3?1:undefined,capital:id===8&&r>3})
 }
 return <View style={{flex:1,backgroundColor:navy}} testID={'gate-'+scene}>
  {scene==='map'?<Compass tiles={tiles} size={side} phase={night?'night':'noon'} score={night?61:42} land="To Scale" name={night?'SKYWARD':'Cloudbreak'} headline={night?'THE FRONTIER':'SOLO REALM'} banners={5} coins={240} scouts={3}/>
  :scene==='siege'?<>
    <BattleHeader life={[12,8]} max={20} time="0:08" night={night}/>
    <View style={{alignSelf:'center',width:w,height:Math.min(w*.9,h*.46)}}>
     <Pic name="siege/battle" size={w} style={{height:'100%'}} fit="cover"/>
     <LinearGradient colors={['#0D203B00',navy]} style={{position:'absolute',bottom:-1,width:w,height:60}}/>
    </View>
    <Loadout late night={night}/>
  </>:<>
    <ArenaTop time="0:14" step="Daily  2 / 5" points={87}/>
    <View style={{width:w,height:Math.min(w*.9,h*.46)}}>
     <Pic name="grandstand/day" size={w} style={{height:'100%'}} fit="cover"/>
     <LinearGradient colors={['#0D203B00',navy]} style={{position:'absolute',bottom:-1,width:w,height:50}}/>
    </View>
    <View style={{paddingHorizontal:18,gap:small?6:11,paddingBottom:small?12:24,flexGrow:1,justifyContent:'space-evenly'}}>
     {!small&&<T title size={15} color={night?gold:"#FF8274"} style={{letterSpacing:1.5}}>FEWER HANDS, MORE POINTS</T>}
     <T title size={small?24:31} color={white}>Name a bird that can’t fly</T>
     <View style={{...row,borderColor:'#FFAF84',backgroundColor:white,borderRadius:12,borderWidth:2,paddingHorizontal:16,minHeight:54}}>
      <TextInput value="Kiwi" readOnly style={{flex:1,minWidth:0,fontFamily:'Onest',fontSize:22,color:ink}}/>
      <T size={15} style={{minWidth:60}} color="#415777" lines={1}>4 / 32</T>
     </View>
     <CTA label="Show hands"/>
    </View>
  </>}
 </View>
}
