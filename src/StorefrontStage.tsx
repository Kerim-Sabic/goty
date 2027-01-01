import {wornKeeper} from '../packages/game-core/expedition'
import React from 'react'
import {Animated,View,type ViewStyle} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {roles,type Save} from '../packages/game-core/progress'
import {heldPlans,type Product} from '../packages/game-core/catalog'
import {monthlyOutfit} from '../packages/game-core/monthly'
import {heroPic} from './Lodge'
import {art} from './art'
import {drift,realms} from './Realms'
import {Frame,useTimeline} from './Motion'
import {Pic,T,Tap,Segment,center,fill,gold,ink,row,useScreen,white} from './ui'
import {FounderFrame,FlightFlag} from './FirstFlight'
import {words} from './StorefrontCopy'

import type {ActionFeedback} from './actionFeedback'

type PressProps={
 feedback?:ActionFeedback,
 id:string,label:string,hint?:string,onPress:()=>void,children?:React.ReactNode,disabled?:boolean,
 selected?:boolean,style?:ViewStyle,kind?:'primary'|'tab'|'link'|'tile',size?:number
}
export function ShopButton({id,feedback,label,hint,onPress,children,disabled=false,selected,style,kind='tile',size=16}:PressProps){
 const primary=kind==='primary',link=kind==='link',tab=kind==='tab'
 if(tab)return <Segment testID={id} label={label} verbatim size={size} active={!!selected} disabled={disabled}
   style={{minHeight:45,...style}} onPress={onPress}/>
 return <Tap label={label} verbatim hint={hint}
   feedback={feedback??(primary?'primary':link?'secondary':'inspect')} testID={id} disabled={disabled} selected={selected} onPress={onPress}
   raised={primary} face={primary?'gold':selected?'blue':'slate'}
   style={{minHeight:primary?54:link?44:48,paddingHorizontal:primary?22:link?5:10,
     paddingVertical:primary?9:kind==='tile'?8:3,...style}}>
   {children??<T verbatim title size={size} color={primary?ink:selected?'#7DEBD4':white}
    style={{textShadowColor:primary?'#FFF0AC':'#000A22',textShadowOffset:{width:0,height:1}}}>{label}</T>}
 </Tap>
}
export function cover(p:Product,s:Save,month:number){
 if(p.id==='dominion')return heroPic(s.role,4)
 if(p.id==='starter')return heroPic(s.role,17)
 if(p.id==='season')return 'regalia/35'
 if(p.id.startsWith('plus-'))return monthlyOutfit(month).art
 return p.art
}

// A 1.2 second cheer with a still interval, or the existing seamless 16-frame
// celestial loop. Keep frame updates out of the shop and checkout controls.
function Portrait({name,size,loop}:{name:string,size:number,loop?:string}){
 const {calm,reduced}=useScreen()
 const moving=!calm&&!reduced&&!!art[loop??name+'-cheer']
 const t=useTimeline(loop?1600:4800,moving,true,10)
 if(moving&&loop)return <Frame name={loop} size={size} rows={4} index={Math.floor(t*16)%16}/>
 // Keep the sheet mounted at rest. Replacing it with a second image at
 // each pose boundary left an empty pedestal while WebKit decoded it.
 if(moving)return <Frame name={name+'-cheer'} size={size} index={Math.min(11,Math.floor(t*48))}/>
 return <Pic name={name} size={size}/>
}
function Plinth({size}:{size:number}){
 return <Pic name="icons/dais" size={size} style={{position:'absolute',height:size*.5,bottom:0}}/>
}
function Solo({name,size,loop}:{name:string,size:number,loop?:string}){
 const capital=name.startsWith('celestial/')||name.startsWith('realm/')
 return <View style={{...center,width:size,height:size}}>
  {!capital&&<Plinth size={size*.7}/>}
  <View style={{marginBottom:capital?0:size*.095}}>
   <Portrait name={name} size={size*(capital?.98:.92)} loop={loop}/>
  </View>
 </View>
}
function Squadron({save,size,w}:{save:Save,size:number,w:number}){
 const [left,near,right]=roles.filter(r=>r!==save.role)
 // The frame belongs to the selected hero alone. The rest of the party and
 // the pennant sit behind it, clear of the portrait and the frame's crest.
 const sides=[{role:left,x:.093,y:.3,s:.395},{role:near,x:.196,y:.1,s:.45},{role:right,x:.84,y:.09,s:.45}]
 const frame=Math.min(w*.51,size*.96)
 return <View style={{...center,width:w,height:size}}>
  <View style={{position:'absolute',bottom:size*.485,left:w*.727}}><FlightFlag size={Math.min(size*.537,w*.265)}/></View>
  {sides.map(({role,x,y,s})=><View key={role} style={{position:'absolute',left:w*x-size*s/2,bottom:y*size}}>
    <Solo name={heroPic(role,17)} size={size*s}/>
  </View>)}
  <View style={{...center,width:frame,height:frame}}>
   <Portrait name={heroPic(save.role,17)} size={frame*.76}/>
   <View style={{position:'absolute'}}><FounderFrame size={frame}/></View>
  </View>
 </View>
}
function Badges({size}:{size:number}){
 const hover=drift(1800,5)
 return <Animated.View style={{...row,transform:[{translateY:hover}]}}>
  <Pic name="regalia/17" size={size*.52} style={{marginRight:-size*.12,transform:[{rotate:'-12deg'}]}}/>
  <Pic name="regalia/35" size={size*.93} style={{zIndex:1}}/>
  <Pic name="regalia/39" size={size*.52} style={{marginLeft:-size*.12,transform:[{rotate:'12deg'}]}}/>
 </Animated.View>
}

type StageProps={save:Save,p:Product,compare:boolean,month:number,panel?:number}
export function Stage({save,p,compare,month,panel}:StageProps){
 const {w:screen,h}=useScreen(),{say,name}=words(save.locale),w=panel??screen
 const plus=p.id.startsWith('plus-'),capital=p.id.startsWith('capital-'),starter=p.id==='starter'
 const scale=Math.floor(Math.min(w*.54,panel?Math.max(78,h-147):h*(h<630?.193:h<700?.222:.29),260))
 const side=Math.min(scale*(h<700?.69:.78),w*.435,panel?Math.max(48,h-193):Infinity),now=cover(p,save,month)
 const badges=compare&&p.id==='season'&&panel&&h<320
 const sky=starter?'meridian':p.id==='capital-sun'?'emberfall':plus?'petalreach':'frostveil'
 // The home island's capital is the first tile on the current realm's page.
 const island='realm/'+((realms[save.world]?.page??0)*8)
 const left=capital?(save.landmark==='moon'?'celestial/moon':save.landmark==='sun'?'celestial/sun':island):(wornKeeper(save)?.art??heroPic(save.role,save.skin))
 return <View testID="shop-stage" style={{...center,minHeight:scale+10,overflow:'hidden'}}>
   <Pic name={'realm/sky/'+sky} fit="cover" size={w} style={{position:'absolute',top:starter?-Math.round(w*.113):0,height:Math.round(w*1.25)}}/>
   <LinearGradient colors={starter?['#0D203B88','#0D203B35','#0D203B44','#0D203B']:['#0D203B55','#0D203B00','#0D203B00','#0D203B']} locations={[0,.27,.62,1]} style={fill}/>
   {badges?<View style={{width:w,paddingHorizontal:7,gap:3}}>
    {[false,true].map(paid=><View key={String(paid)} style={{...row,paddingHorizontal:6,borderRadius:12,backgroundColor:'#091F3ADF',gap:8}}>
      <Pic name={paid?'regalia/35':'regalia/4'} size={43}/>
      <View style={{flex:1}}>
        <T color={white} size={15} style={{textAlign:'left'}}>{paid?'Season Pass':'Free'}</T>
        <T title verbatim color={paid?gold:'#82ECDC'} size={15} style={{textAlign:'left'}}>{paid?say('morePins'):say('freePins')}</T>
      </View>
    </View>)}
   </View>:compare?<View style={{...row,width:w,paddingHorizontal:8,gap:8,paddingVertical:panel?1:6,alignItems:'flex-start'}}>
    {[false,true].map(offered=>{
     const pin=p.id==='season',item=pin?(offered?'regalia/35':'regalia/4'):offered?now:left
     const offerLabel=plus&&heldPlans(save.owned).length?'Witlands Plus':name(p)
     const caption=pin?offered?say('morePins'):say('freePins'):offered?offerLabel:capital?say('map'):say('current')
     return <View key={item+String(offered)} style={{...center,flex:1}}>
      {pin?<Pic name={item} size={side}/>:item.startsWith('first-flight/')?<View style={{...center,width:side,height:side}}>
        <Portrait name={item} size={side*.76}/><View style={{position:'absolute'}}><FounderFrame size={side}/></View>
       </View>:<Solo name={item} size={side} loop={offered?p.id==='dominion'?item+'-loop':p.animation:undefined}/>}
      <View style={{...center,paddingHorizontal:panel?3:6,paddingVertical:panel?1:3,borderRadius:9,backgroundColor:'#091F3AE6'}}>
       <T title verbatim size={15} color={offered?gold:white}>{caption}</T>
       {pin&&<T color={white} size={15}>{offered?'Season Pass':'Free'}</T>}
      </View>
     </View>
    })}
   </View>:p.id==='dominion'?<View style={{...row,width:w,height:scale+10}}>
    <View style={{position:'absolute',left:w*.02,top:scale*.06}}><Portrait name="celestial/sun" size={Math.min(w*.355,scale)} loop="celestial/sun-loop"/></View>
    <View style={{position:'absolute',right:w*.02,top:scale*.06}}><Portrait name="celestial/moon" size={Math.min(w*.355,scale)} loop="celestial/moon-loop"/></View>
    <Portrait name={now} size={scale} loop={now+'-loop'}/>
   </View>:starter?<Squadron save={save} w={w} size={Math.min(scale,w*.49)}/>:p.id==='season'?<Badges size={scale}/>:<Solo name={now} loop={p.animation} size={scale}/>}
 </View>
}
