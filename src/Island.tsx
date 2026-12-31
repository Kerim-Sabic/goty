import {translate} from './words'
import React from 'react'
import {View,Pressable} from 'react-native'
import {Canvas,Image as Sprite,useImage,FilterMode,Group,ColorMatrix, type SkImage} from '@shopify/react-native-skia'
import {T,Pic,gold,center,fill,ink,white} from './ui'
import {Frame,useTimeline} from './Motion'
import {useScreen} from './ui'
import {art} from './art'

export interface Plot { id:number; reach?:number; x:number; y:number; land:number; score?:number; owner?:number; active?:boolean; cloud?:boolean; capital?:boolean; name?:string;variant?:number;lift?:number;flip?:number;plain?:number;golden?:boolean;skin?:string }
export const crewColors=['#00564A','#A71936','#16519D','#532984','#7F3819','#124655']
const tint = ['#16E5AA','#F52E49','#249FFF','#B767FF','#FF9C19','#1FE4FA']
export const symbols = ['◆','●','■','▲','✦','✚']
function tintMatrix(team:number){
 const value=parseInt(tint[team].slice(1),16)
 return [0,1,2].flatMap(i=>[0,0,0,0,((value>>((2-i)*8))&255)/255]).concat([.58,.86,0,0,0])
}
function TileArt({p,side,pages,masks}:{p:Plot,side:number,pages:(SkImage|null)[],masks:(SkImage|null)[]}){
 const index=p.cloud?9:p.plain!=null?8:p.variant??0,frame=p.cloud?p.id%8:p.plain!=null?p.plain%8:p.land%8
 const x=p.x-side*.5,y=p.y-side*.60-(p.lift||0)
 const coords={x:x-(frame%4)*side,y:y-Math.floor(frame/4)*side,width:4*side,height:2*side}
 const sampling={filter:FilterMode.Linear}
 return <Group origin={{x:p.x,y:p.y}} transform={[{scaleX:p.flip??1}]}>
   <Group opacity={p.cloud&&!p.active?.81:1} clip={{x,y,width:side,height:side}}>
    <Sprite {...coords} image={pages[index]} sampling={sampling}/>
    {p.owner!==undefined&&masks[index]&&<Sprite {...coords} image={masks[index]} sampling={sampling}>
      <ColorMatrix matrix={tintMatrix(p.owner)}/>
    </Sprite>}
   </Group>
 </Group>
}
function Capital({skin,p,side}:{skin:string,p:Plot,side:number}){
 const {calm,reduced}=useScreen()
 const t=useTimeline(1600,!calm&&!reduced,true,12)
 const path='celestial/'+skin
 return <View style={{position:'absolute',left:p.x-side*.5,top:p.y-side*.60-(p.lift||0)}} pointerEvents="none">
  {calm||reduced?<Pic name={path} size={side}/>:<Frame name={path+'-loop'} size={side} index={Math.floor(t*16)%16} rows={4}/>}
 </View>
}
export function Island({tiles,side,select,badges=true,children}:{tiles:Plot[],side:number,select?:(tile:Plot)=>void,badges?:boolean,children?:React.ReactNode}){
 const {locale}=useScreen()
 const s=side<72?'128':'256'
 const base='realm/atlas/'
 const season=tiles.find(p=>(p.variant??0)>2)?.variant
 const pages:(SkImage|null)[]=[useImage(art[base+s+'-0']),useImage(art[base+s+'-1']),useImage(art[base+s+'-2'])]
 const masks:(SkImage|null)[]=[useImage(art[base+'mask-256-0']),useImage(art[base+'mask-256-1']),useImage(art[base+'mask-256-2'])]
 const themed=useImage(season?art[base+s+'-'+season]:null)
 const colored=useImage(season?art[base+'mask-256-'+season]:null)
 const valley=tiles.find(p=>p.plain!=null)?.plain
 pages[8]=useImage(valley==null?null:art[base+'valley-'+Math.floor(valley/8)])
 pages[9]=useImage(art[base+'mist'])
 if(season){pages[season]=themed;masks[season]=colored}
 const layers=[...tiles].sort((a,b)=>a.y-b.y)
 return <View style={fill} pointerEvents="box-none">
   <Canvas style={fill} pointerEvents="none">
    {layers.map(p=>!p.cloud&&p.skin?null:<TileArt key={p.id} p={p} side={side} pages={pages} masks={masks}/>)}
   </Canvas>
   {layers.filter(p=>p.skin&&!p.cloud).map(p=><Capital p={p} key={p.id} skin={p.skin!} side={side}/>)}
   {children}
   {layers.map(p=><Pressable key={p.id} testID={'plot-'+p.id} accessibilityRole="button" accessibilityLabel={translate(locale??'en',p.cloud?'Scout':p.name??'Hex')+(p.cloud?'':' '+(p.score??''))} disabled={!select} hitSlop={p.reach?{top:p.reach}:undefined} onPress={()=>select?.(p)} style={{position:'absolute',left:p.x-side*.44,top:p.y-side*.203,width:side*.884,height:side*.421,...center}}>
     {p.cloud?(p.active||p.golden?<Pic name={p.golden?'icons/crown':'icons/scout'} size={side*.38}/>:null):badges&&<View style={{position:'absolute',top:side*.222-(p.lift||0),minWidth:29,paddingHorizontal:4,borderWidth:p.active?2:1.3,borderColor:p.active||p.golden?'#FFF9BC':p.owner!=null?gold:'#EDF3FF',paddingVertical:0,borderRadius:8,backgroundColor:p.active?gold:p.owner!=null?crewColors[p.owner]:ink,...center,boxShadow:p.active?'0 0 14px 5px #FFD72F':'0 2px 0 #192542'}}>
       <T size={p.active?19:15} title color={p.active?ink:white}>{p.golden?'✦ ':p.capital?'★ ':p.owner!==undefined?symbols[p.owner]+' ':''}{p.score??''}</T>
     </View>}
   </Pressable>)}
 </View>
}
