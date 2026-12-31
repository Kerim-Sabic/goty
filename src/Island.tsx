import React from 'react'
import {View,Pressable} from 'react-native'
import {Canvas,Image as Sprite,useImage,FilterMode,Group,ColorMatrix, type SkImage} from '@shopify/react-native-skia'
import {T,Pic,gold,center,fill,ink,white} from './ui'
import {art} from './art'

export interface Plot { id:number; x:number; y:number; land:number; score?:number; owner?:number; active?:boolean; cloud?:boolean; capital?:boolean; name?:string;variant?:number;lift?:number;flip?:number;golden?:boolean }
export const crewColors=['#00564A','#A71936','#16519D','#532984','#7F3819','#124655']
const tint = ['#16E5AA','#F52E49','#249FFF','#B767FF','#FF9C19','#1FE4FA']
export const symbols = ['◆','●','■','▲','✦','✚']
function tintMatrix(team:number){
 const value=parseInt(tint[team].slice(1),16)
 return [0,1,2].flatMap(i=>[0,0,0,0,((value>>((2-i)*8))&255)/255]).concat([.58,.86,0,0,0])
}
function TileArt({p,side,pages,masks}:{p:Plot,side:number,pages:(SkImage|null)[],masks:(SkImage|null)[]}){
 const index=(p.variant??0)%3,frame=p.land%8
 const x=p.x-side*.5,y=p.y-side*.60-(p.active?side*.076:0)-(p.lift||0)
 const coords={x:x-(frame%4)*side,y:y-Math.floor(frame/4)*side,width:4*side,height:2*side}
 const sampling={filter:FilterMode.Linear}
 return <Group origin={{x:p.x,y:p.y}} transform={[{scaleX:p.flip??1}]}>
   <Group clip={{x,y,width:side,height:side}}>
    <Sprite {...coords} image={pages[index]} sampling={sampling}/>
    {p.owner!==undefined&&masks[index]&&<Sprite {...coords} image={masks[index]} sampling={sampling}>
      <ColorMatrix matrix={tintMatrix(p.owner)}/>
    </Sprite>}
   </Group>
 </Group>
}
export function Island({tiles,side,select,badges=true}:{tiles:Plot[],side:number,select?:(tile:Plot)=>void,badges?:boolean}){
 const s=side<72?'128':'256'
 const pages=[useImage(art['realm/atlas/'+s+'-0']),useImage(art['realm/atlas/'+s+'-1']),useImage(art['realm/atlas/'+s+'-2'])]
 const masks=[useImage(art['realm/atlas/mask-256-0']??null),useImage(art['realm/atlas/mask-256-1']??null),useImage(art['realm/atlas/mask-256-2']??null)]
 const layers=[...tiles].sort((a,b)=>a.y-b.y)
 return <View style={fill} pointerEvents="box-none">
   <Canvas style={fill} pointerEvents="none">
    {layers.map(p=>p.cloud?null:<TileArt key={p.id} p={p} side={side} pages={pages} masks={masks}/>)}
   </Canvas>
   {layers.map(p=><Pressable key={p.id} testID={'plot-'+p.id} accessibilityRole="button" accessibilityLabel={p.cloud?'Scout':(p.name??'Hex')+' '+(p.score??'')} disabled={!select} onPress={()=>select?.(p)} style={{position:'absolute',left:p.x-side*.44,top:p.y-side*.37,width:side*.88,height:side*.62,...center}}>
     {p.cloud?<Pic name={'icons/cloud'+p.id%3} size={side*1.16}/>:badges&&<View style={{position:'absolute',top:side*(p.active?.325:.432)-(p.lift||0),minWidth:34,paddingHorizontal:5,borderWidth:1.8,borderColor:p.active||p.golden?'#FFF9BC':p.owner!=null?gold:'#EDF3FF',paddingVertical:1,borderRadius:9,backgroundColor:p.active?gold:p.owner!=null?crewColors[p.owner]:ink,...center,boxShadow:p.active?'0 0 14px 5px #FFD72F':'0 2px 0 #192542'}}>
       <T size={p.active?21:16} title color={p.active?ink:white}>{p.capital?'★ ':p.owner!==undefined?symbols[p.owner]+' ':''}{p.score??''}</T>
     </View>}
   </Pressable>)}
 </View>
}
