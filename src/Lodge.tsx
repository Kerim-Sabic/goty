import React,{useEffect,useRef,useState} from 'react'
import {View,ScrollView,Switch,TextInput,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ids,type Locale} from '../packages/game-core/common'
import {gameRank,heroLevel,roles,outfits,nextPrize,collect,type Role,type Save,type Card} from '../packages/game-core/progress'
import {T,Tap,CTA,Pic,row,center,spread,white,ink,gold,fill,useScreen} from './ui'
import {Back,navy,Tabs} from './Chrome'
import {Frame,useTimeline} from './Motion'
import {SkyWorld} from './Realms'
import {translate} from './words'
import {outfitAsset,activeMonthly,monthlyNames} from '../packages/game-core/monthly'
import {Pin} from './Pin'
import {fx} from './sound'
import {titles} from './Arcade'

export type Hub={save:Save,set:(p:Partial<Save>)=>void,go:(v:string)=>void}
export const cap=(s:string)=>s.slice(0,1).toUpperCase()+s.slice(1)
export const heroPic=outfitAsset
export function Character({role,skin,width,cheer=false}:{role:Role,skin:number,width:number,cheer?:boolean}){
 const {reduced,calm}=useScreen()
 const t=useTimeline(skin===4?1600:1670,cheer||skin===4,skin===4,skin===4?10:24)
 const name=heroPic(role,skin)
 if(!reduced&&!calm&&skin===4)return <Frame name={name+'-loop'} size={width} rows={4} index={Math.min(15,Math.floor(t*16))}/>
 if(!reduced&&!calm&&cheer&&t<1)return <Frame name={name+'-cheer'} size={width} index={Math.min(11,Math.floor(t*12))}/>
 return <Pic name={name} size={width}/>
}
export function Titlebar({label,back,tail}:{label:string,back:()=>void,tail?:React.ReactNode}){
 const {h}=useScreen()
 return <View style={{...spread,paddingHorizontal:10,paddingTop:h<730?3:12,paddingBottom:7}}>
   <Back onPress={back}/><T title color={white} size={26} style={{flexShrink:1,textShadowColor:ink,textShadowRadius:6}}>{label}</T>
   {tail??<View style={{width:44}}/>}
 </View>
}
export function Option({label,action,note,icon,tid}:{label:string,action:()=>void,note?:string,icon?:string,tid?:string}){
 return <Tap label={label} testID={tid} onPress={action}>
   <View style={{...spread,paddingVertical:12,gap:11,borderTopWidth:1,borderColor:'#33506F'}}>
    {icon&&<Pic name={icon} size={43}/>}
    <View style={{flex:1,gap:2}}>
      <T size={19} title color={white} style={{textAlign:'left'}}>{label}</T>
      {note&&<T size={15} color="#B3D2E6" style={{textAlign:'left'}}>{note}</T>}
    </View>
    <Pic name="icons/back" size={22} style={{transform:[{rotate:'180deg'}]}}/>
   </View>
 </Tap>
}
export function Hero({save,set,go,picking=false}:Hub&{picking?:boolean}){
 const {w,h,large}=useScreen()
 const [role,choose]=useState(save.role),[skin,wear]=useState(save.skin),[pose,cheer]=useState(0)
 const size=Math.min(w*.69,h*(picking?.35:.274))
 const special=activeMonthly(save,role),looks=special?[0,1,2,3,4,special.skin]:[0,1,2,3,4]
 const step=(by:number)=>wear(looks[(looks.indexOf(skin)+looks.length+by)%looks.length])
 const unlock=skin>=5?special?.skin===skin:save.heroSkins.includes(role+'-'+skin)
 const owned=skin===4?save.owned.includes('divine-'+role):unlock
 const equipped=role===save.role&&save.skin===skin
 function act(){
   if(!owned){if(skin===4)go('Shop/divine-'+role);return}
   set({role,skin,chosen:true});fx('level-up');cheer(pose+1)
   if(picking)go('War')
 }
 const levels=heroLevel(save.xp)
 return <View style={{flex:1,backgroundColor:navy}}>
   <SkyWorld world={skin===4?4:save.world} flight={false}/>
   <LinearGradient colors={['#0A192144','#0D203B00',navy,navy]} locations={[0,.21,.59,1]} style={fill}/>
   <Titlebar label={picking?'Pick your hero':'Hero'} back={()=>go('Map')} tail={<Tap label="Settings" onPress={()=>go('Settings')}><Pic name="icons/gear" size={40}/></Tap>}/>
   <ScrollView contentContainerStyle={{paddingHorizontal:17,paddingBottom:14,flexGrow:1}}>
    <View style={{...center,gap:1}}>
     <T color={gold} title size={17} style={{textShadowColor:ink,textShadowRadius:3}}>LEVEL {levels}   ·   {save.xp%250} / 250 XP</T>
     <Tap label="Celebrate" onPress={()=>{cheer(pose+1);fx('good-hit')}}>
      <Character key={role+skin+pose} role={role} skin={skin} cheer={pose>0} width={size}/><Pin save={save} size={size*.32}/>
     </Tap>
     <T color={white} title size={large?24:31} style={{textShadowColor:ink,textShadowOffset:{width:0,height:2},textShadowRadius:5}}>{cap(role)}</T>
     <View style={{...row,gap:9,marginVertical:6}}>
      {roles.map(r=><Tap key={r} label={cap(r)} onPress={()=>{choose(r);wear(0);cheer(pose+1)}}>
        <View style={{...center,width:w*.177,height:w*.177,borderWidth:2,borderRadius:w*.09,backgroundColor:role===r?'#FECE55':navy,borderColor:role===r?'#FFF6BB':'#749ABC'}}>
          <Pic name={heroPic(r,0)} size={w*.161}/>
        </View>
      </Tap>)}
     </View>
    </View>
    {!picking&&<View style={{...spread,marginVertical:7}}>
     <Tap label="Previous outfit" style={center} onPress={()=>step(-1)}><Pic name="icons/back" size={30}/></Tap>
     <View style={{flex:1}}><T color={white} title size={24}>{outfits[skin]??monthlyNames[skin-5]}</T>
      <T color={gold} size={15}>{equipped?'Equipped':owned?'In wardrobe':skin===4?'Shop exclusive · €9.99':'Earned in the free chest'}</T></View>
     <Tap label="Next outfit" style={center} onPress={()=>step(1)}><Pic name="icons/back" size={30} style={{transform:[{rotate:'180deg'}]}}/></Tap>
    </View>}
    {(picking||!equipped)&&<CTA label={picking?'Choose '+cap(role):owned?'Equip':skin===4?'Preview in shop':'Outfit locked'} disabled={!owned&&skin!==4} onPress={act} testID="choose-hero"/>}
    {!picking&&<>
      <Option icon="treasure/closed" label="Outfit chest" tid="chest" note={nextPrize(save)?'Ready to open':save.opened===12?'Collection complete':'Next outfit in '+(3-save.rounds%3)+(save.rounds%3===2?' round':' rounds')} action={()=>go('Treasure')}/>
      <Option icon="icons/map" label="The Atlas" note={save.atlas.length+(save.atlas.length===1?' discovery':' discoveries')} action={()=>go('Atlas')}/>
      <Option icon="icons/medal" label="My ranks" note={save.rounds+(save.rounds===1?' round played':' rounds played')} action={()=>go('Ranks')}/>
      <Option icon="icons/crown" label="Season rewards" action={()=>go('Pass')}/>
      <Option icon="icons/medal" label="Witlands Plus" tid="plus" action={()=>go('Plus')}/>
      <Option icon="icons/hero" label="Shop" note="Outfits, islands and gifts" action={()=>go('Shop')}/>
    </>}
   </ScrollView>
   {!picking&&<Tabs current="Hero" go={go}/>}
 </View>
}
export function Treasure({save,set,go}:Hub){
 const {w,h,reduced,calm}=useScreen()
 const [prize]=useState(()=>nextPrize(save))
 const [playing,begin]=useState(false)
 const once=useRef(false)
 const t=useTimeline(1125,playing,false,60)
 const width=Math.min(w*.97,350,h*.456)
 const n=playing&&(reduced||calm)?26:Math.min(26,Math.floor(t*27))
 const p=calm||reduced?1:Math.min(1,Math.max(0,(t*27-12)/9))
 const ease=1-(1-p)**3
 const item=(36+198*ease)*width/650
 useEffect(()=>{
   if(!playing)return
   if(reduced||calm){fx('level-up');return}
   const timers=[setTimeout(()=>fx('dial-turn'),250),setTimeout(()=>fx('dial-locks'),416),setTimeout(()=>fx('good-hit'),666)]
   return ()=>timers.forEach(clearTimeout)
 },[playing])
 return <View style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={4} flight={false}/><LinearGradient colors={['#0D203B44','#0D203B25',navy]} style={fill}/>
  <Titlebar label="Outfit chest" back={()=>go('Hero')}/>
  <View style={{...center,flex:1}}>
    <T color={gold} title size={18}>{playing?'YOURS TO KEEP':'FREE REWARD'}</T>
    <T color={white} title size={30}>{prize?outfits[prize.skin]+' '+cap(prize.role):save.opened<12?'Win a new outfit':'Collection complete'}</T>
    <View style={{width,height:width}}>
      {!playing||n===26?<Pic name={playing?'treasure/open':'treasure/closed'} size={width}/>:null}
      {!calm&&!reduced&&[0,1,2].map(page=><Frame key={page} name={'treasure/reveal-'+page} size={width} columns={3} rows={3} index={n%9} style={{position:'absolute',opacity:playing&&n<26&&Math.floor(n/9)===page?1:0}}/>)}
      {prize&&n>=12&&<Pic name={heroPic(prize.role,prize.skin)} size={item} style={{position:'absolute',left:(318+22*ease)*width/650-item/2,top:(361-159*ease-19*Math.sin(Math.PI*p))*width/650-item/2}}/>}
    </View>
    <T color={white} size={18}>{playing?'Added to your wardrobe':prize?'This exact outfit is inside.':save.opened<12?'Play '+(3-save.rounds%3)+' more to unlock it.':'All twelve earned outfits are yours.'}</T>
  </View>
  <CTA style={{margin:20}} label={playing?'Wear it':prize?'Open chest':'Play a round'} disabled={playing&&n<26} onPress={()=>{
    if(!prize){go('Play');return}
    if(playing){set({role:prize.role,skin:prize.skin,chosen:true});go('Hero');return}
    if(once.current)return
    once.current=true;set(collect(save));begin(true)
  }}/>
 </View>
}
export function Collections({save,go,ranks=false}:Hub&{ranks?:boolean}){
 const [filter,search]=useState('')
 const found=save.atlas.filter(c=>c.name.toLowerCase().includes(filter.toLowerCase()))
 return <View style={{flex:1,backgroundColor:navy}}>
  <Titlebar label={ranks?'My ranks':'The Atlas'} back={()=>go('Hero')}/>
  {!ranks&&<View style={{paddingHorizontal:19,gap:8}}>
    <T size={17} color={gold}>{save.atlas.length}{save.atlas.length===1?' permanent discovery':' permanent discoveries'}</T>
    <TextInput placeholder={translate(save.locale,'Find a discovery')} value={filter} onChangeText={search} placeholderTextColor="#456076" style={{color:navy,backgroundColor:white,padding:12,fontSize:18,borderRadius:10,fontFamily:'Onest'}}/>
  </View>}
  <ScrollView contentContainerStyle={{padding:19}}>
   {ranks?ids.map(id=>{
     const s=save.stats[id]
     return <View key={id} style={{...spread,paddingVertical:13,gap:12,borderBottomColor:'#41637D',borderBottomWidth:1}}>
       <Pic name={'realm/'+ids.indexOf(id)} size={57}/>
       <View style={{flex:1}}><T color={white} title style={{textAlign:'left'}}>{titles[id]}</T><T size={15} color={gold} style={{textAlign:'left'}}>{gameRank(s?.xp??0)} · {s?.count??0} played</T></View>
       <T size={23} color={white} title>{s?.best??'–'}</T>
     </View>
   }):found.map(c=><View key={c.id} style={{...row,padding:10,gap:11,borderBottomColor:'#41637D',borderBottomWidth:1}}>
     <Pic name={c.art??'icons/seal'} size={72}/>
     <View style={{flex:1}}><T verbatim title size={21} color={white} style={{textAlign:'left'}}>{c.name}</T><T verbatim color={gold} style={{textAlign:'left'}}>{c.description}</T></View>
    </View>)}
   {!ranks&&!found.length&&<T color={white}>{filter?'No match':'Finish a round to record your first discovery.'}</T>}
  </ScrollView>
  <CTA label="Play" onPress={()=>go('Play')} style={{margin:16}}/>
 </View>
}
