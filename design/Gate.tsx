import React from 'react'
import {Arena,AnswerEntry} from '../src/Arena'
import {Revision} from './Revision'
import {View,TextInput} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {useScreen,T,Pic,Sky,CTA,white,ink,coral,gold,crimson,well,row,spread,center,fill} from '../src/ui'
import {Island, type Plot} from '../src/Island'
import {art} from '../src/art'

const paper='#FFF3D7', leather='#532914', midnight='#0C152A'
const styles={
 A:{base:paper,text:leather,accent:'#8D2333',trim:'#C38937',title:'Crown Reach',kicker:'THE SKY KINGDOM',align:'center',pitch:.92},
 B:{base:well,text:ink,accent:'#105594',trim:'#FFF',title:'Cloudbreak',kicker:'SOLO REALM',align:'center',pitch:1},
 C:{base:'#372631',text:paper,accent:'#225968',trim:'#F0B241',title:'Highwind',kicker:'ROYAL CARTOGRAPHY',align:'center',pitch:.83},
 D:{base:midnight,text:white,accent:crimson,trim:gold,title:'SKYWARD',kicker:'THE FRONTIER',align:'left',pitch:1.22},
} as const
type Key=keyof typeof styles
export function Gate({query}:{query:URLSearchParams}){
 const key=(query.get('d')||'B') as Key
 const page=query.get('gate')||'map',theme=styles[key]||styles.B
 const {w,h}=useScreen()
 if(query.has('spot')&&page==='stadium'){
  const show=query.get('spot')==='reveal'
  return <View testID="gate-stadium" style={{flex:1}}>
   <Arena question="Name a bird that can’t fly" hands={show?7:undefined} round="Daily   2 / 5" points={87} clock="0:14" answer="Kiwi">
    {show?<><T title size={19} color={white}>7 matched you. You earned 93.</T><CTA label="Next prompt"/></>:<AnswerEntry text="Kiwi" onText={()=>{}} onSubmit={()=>{}}/>}
   </Arena>
  </View>
 }
 if(query.has('v2'))return <Revision scene={page} night={key==='D'}/>
 const {base,text,accent,trim,align}=theme, sport=key==='D',bright=key==='B',clock=key==='C',royal=key==='A'
 const short=h<740
 const size=Math.min(w*.324,h*.161)*theme.pitch
 const sidePanel=bright?white:base
 function bezel(label:string,icon:string){
  return <View style={{...row,minHeight:32,borderRadius:clock?5:18,borderColor:trim,borderWidth:2,backgroundColor:bright?ink:base,paddingRight:10,gap:2}}>
    <Pic name={'icons/'+icon} size={34} style={{marginLeft:-6}}/><T size={17} title color={bright?white:text}>{label}</T>
  </View>
 }
 function topline(){
  return <View style={{...spread,paddingHorizontal:16,paddingTop:short?10:21,paddingBottom:10}}>
    {bezel('5 / 5','banner')}{bezel('3','scout')}{bezel('240','gold')}<Pic name="icons/gear" size={39}/>
  </View>
 }
 if(page==='map'){
   const tiles:Plot[]=[]
   const layout=[[2,6],[1,7,3],[0,5,2,4],[4,1,6],[7,3]]
   for(const [r,arr] of layout.entries()) for(const [c,land] of arr.entries()){
     const id=tiles.length
     const x=w*.5+(c-(arr.length-1)/2)*size*.945
     const y=h*(short?.462:.472)+(r-2)*size*.513
     tiles.push({id,x,y,land,score:[63,74,52,48,68,71,61,42,73,56,58,49,80,55][id],active:id===7,owner:id===6||id===9?0:id===3?1:undefined,capital:id===9})
   }
   return <View style={{flex:1,backgroundColor:base}} testID="gate-map">
    <Sky phase={sport?'night':royal?'golden':clock?'dawn':'noon'}/>
    {topline()}
    <View style={{alignSelf:sport?'stretch':'center',marginHorizontal:19,alignItems:sport?'flex-start':'center',marginTop:short?0:8}}>
     {(royal||clock)&&<View style={{...row,backgroundColor:accent,borderColor:trim,borderWidth:2,borderRadius:clock?24:3,paddingHorizontal:17,paddingVertical:3,transform:[{rotate:royal?'-3deg':'0deg'}]}}>
      <Pic name="icons/crown" size={32}/><T title color={white} size={16} style={{letterSpacing:1}}>{theme.kicker}</T>
     </View>}
     {(sport||bright)&&<T size={15} title color={sport?gold:ink} style={{letterSpacing:2}}>{theme.kicker}</T>}
     <T title size={short?34:sport?52:46} color={sport||bright?white:base} style={{textShadowColor:clock?trim:royal?leather:accent,textShadowOffset:{width:0,height:3},textShadowRadius:1,transform:[{skewX:sport?'-10deg':'0deg'}]}}>{theme.title}</T>
    </View>
    <Island tiles={tiles} side={size}/>
    <View style={{marginTop:'auto'}}>
     <View style={{paddingHorizontal:17,paddingBottom:short?7:17,alignSelf:'center',width:'100%'}}>
      <View style={{...row,alignSelf:sport?'flex-start':'center',backgroundColor:bright?ink:base,borderRadius:sport?0:14,borderWidth:2,borderColor:trim,paddingHorizontal:14,paddingVertical:5,marginBottom:8,gap:8}}>
       <T color={bright?white:text} title size={18}>To Scale</T><T color={royal?leather:gold} size={16}>Beat 42</T>
      </View>
      <CTA label="Take the grove" icon="icons/banner"/>
     </View>
     <View style={{...spread,paddingHorizontal:15,paddingTop:8,paddingBottom:short?9:18,borderTopColor:trim,borderTopWidth:3,backgroundColor:sidePanel}}>
      {['Map','Play','Crew','Hero'].map((tab,i)=><View key={tab} style={{...center,width:'23%'}}>
       <Pic name={'icons/'+tab.toLowerCase()} size={short?32:40}/><T size={16} color={i===0?(royal||bright?accent:gold):text} title>{tab}</T>
       {i===0&&<View style={{height:4,width:32,backgroundColor:royal||bright?accent:gold,borderRadius:3,position:'absolute',bottom:-7}}/>}
      </View>)}
     </View>
    </View>
   </View>
 }
 const siege=page==='siege'
 const scene=siege?'siege/battle':'grandstand/day'
 const stageW=Math.min(w,Math.max(200,(h-(siege?363:372))/.9))
 const hd=siege?'Siege':'Nobody Said That'
 const bar=(label:string,value:number,color:string,reverse=false)=><View style={{width:'31%',gap:6}}>
  <View style={{...spread,flexDirection:reverse?'row-reverse':'row'}}>
   <T title size={16} color={text}>{label}</T><T title size={24} color={text}>{value}</T>
  </View>
  <View style={{backgroundColor:bright?'#CCDAEC':'#0000003D',height:12,borderRadius:3,alignItems:reverse?'flex-end':'flex-start',overflow:'hidden'}}>
   <View style={{width:(value*5)+'%',backgroundColor:color,height:12}}/>
  </View>
 </View>
 const labelColor=sport||clock?gold:royal?accent:'#165A95'
 return <View style={{flex:1,backgroundColor:base}} testID={'gate-'+page}>
   <View style={{...row,marginTop:short?10:22,marginHorizontal:16,paddingBottom:short?6:15}}>
    <View style={{position:'absolute',left:0}}><T title size={32} color={text}>‹</T></View>
    <T title size={siege?32:25} color={text} style={{transform:[{skewX:sport?'-10deg':'0deg'}]}}>{sport?hd.toUpperCase():hd}</T>
   </View>
   <View style={{...spread,paddingHorizontal:17,paddingBottom:short?6:12}}>
    {siege?bar('You',12,crimson):<T color={text} title size={18}>Daily   2 / 5</T>}
    <View style={{...row,backgroundColor:siege?crimson:coral,borderRadius:clock?30:sport?2:12,borderColor:clock?gold:ink,borderWidth:2,paddingHorizontal:12,paddingVertical:4}}>
     <T size={siege?30:22} title color={siege?white:ink}>{siege?'0:08':'0:14'}</T>
    </View>
    {siege?bar('Bot',8,'#1369C4',true):<T color={text} title size={18}>87 pts</T>}
   </View>
   <View style={{...center,flexGrow:1,backgroundColor:base,overflow:'hidden'}}>
    <View style={{borderColor:trim,borderTopWidth:clock||royal?4:0,borderBottomWidth:clock||royal?4:0}}>
     <Pic name={scene} size={stageW} style={{height:stageW*.9}}/>
    </View>
   </View>
   <View style={{paddingHorizontal:18,paddingTop:short?6:17,paddingBottom:short?12:24,gap:short?7:13,flexGrow:1,justifyContent:'center'}}>
    <T size={15} title color={labelColor} style={{letterSpacing:1.6,textAlign:align}}>{siege?'FINAL VOLLEY':'FEWER HANDS, MORE POINTS'}</T>
    <T size={short?25:32} color={text} title style={{textAlign:align}}>{siege?'Load your catapult':'Name a bird that can’t fly'}</T>
    {siege?<View style={{...spread,gap:9}}>
     {['Light','Heavy','Shield'].map((item,i)=><View key={item} style={{flex:1,alignItems:'center',paddingVertical:10,borderWidth:2,borderRadius:sport?3:14,borderColor:i===1?'#995200':clock?trim:'#9DB3CA',backgroundColor:i===1?gold:well,boxShadow:'0 5px 0 '+(i===1?'#D99400':'#617693')}}>
      <Pic name={'siege/'+item.toLowerCase()} size={short?43:Math.min(74,w*.155)}/>
      <T title size={19}>{item}</T><T size={15}>{['1 hit','3 hits','Block'][i]}</T>
     </View>)}
    </View>:<>
     <View style={{...row,borderColor:royal||clock?trim:'#AABFD5',backgroundColor:white,borderRadius:sport?0:13,borderWidth:2,paddingHorizontal:16,minHeight:57}}>
       <TextInput value="Kiwi" readOnly style={{flex:1,fontFamily:'Onest',fontSize:22,color:ink}}/>
       <T color="#485D78" size={15}>4 / 32</T>
     </View>
     <CTA label="Show hands"/>
    </>}
   </View>
 </View>
}
