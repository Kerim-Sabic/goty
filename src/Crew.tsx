import React,{useEffect,useState} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ids,type GameId} from '../packages/game-core/common'
import {build,buildings,costs,phrases,quickChat,siegePairs,income,type World,type Building} from '../packages/game-core/world'
import {local,crewNames,current} from './campaign'
import {Emblem} from './Plus'
import {translate} from './words'
import {Pin} from './Pin'
import {titles} from './Arcade'
import {Pic,Tap,T,CTA,useScreen,spread,center,fill,row,ink,gold,white} from './ui'
import {SkyWorld,realms} from './Realms'
import {navy,Tabs} from './Chrome'
import {Titlebar,Option,cap,type Hub} from './Lodge'
import {useTimeline,Frame} from './Motion'
import {fx} from './sound'
import type {Capture} from '../server/contract'
import {fallbackLook,lookOf,type PublicLook} from '../packages/game-core/publicLook'
import {Face,lookText,useLookSheet} from './PublicLook'
import {FlightFlag} from './FirstFlight'
const reactions=['bravo','oops','wow','respect']
const copy=['Attack','Defend','Scout','Build','Thanks','Good game']
const benefits=['Preview nearby targets','Reach across two friendly hexes','Add 3 defense in a land','Earn 20% more gold','Cross water','Lose 4 defense daily at borders']
const marks=[1,13,0,9,3,6]
export function Reaction({id,large=false}:{id:number,large?:boolean}){
 const {calm}=useScreen(),t=useTimeline(1000,!calm,large,14)
 return <Frame name={'divine/'+reactions[id]} index={Math.min(11,Math.floor(12*t))} size={large?100:58}/>
}
type CrewProps=Hub&{online?:{localTest:boolean,active:boolean,joined:boolean,enter:(n:number)=>void,exit:()=>void,construct:(b:Building,g:GameId)=>void,chat:(p:typeof phrases[number])=>void},state:World,update:(next:World)=>void,join:(id:number|null,small?:boolean)=>void,capital?:boolean,
 /** From the shared realm: what each name on the map wears, and the last captures with what their captors wore. */
 looks?:Record<string,PublicLook>,captures?:readonly Capture[]}
const two=(n:number)=>String(n).padStart(2,'0')
/** A capture's time on this device's clock, with the day when it was not today. */
function when(at:number){
 const d=new Date(at),day=d.toDateString()===new Date().toDateString()?'':d.getDate()+'.'+(d.getMonth()+1)+'. '
 return day+two(d.getHours())+':'+two(d.getMinutes())
}
export function Crew({save,go,state:w,online,update,join,capital=false,looks,captures}:CrewProps){
 const {w:width,h}=useScreen()
 const {sheet,inspect}=useLookSheet(save.locale,go)
 const me=w.players[local],team=w.crews[me.crew],live=!!online?.active,solo=!live&&save.crew==null
 const [picked,pick]=useState(0),[preview,setPreview]=useState<Building>('watchtower')
 const [small,changeSize]=useState(true)
 const [region,chooseRegion]=useState<GameId>('scale')
 const [emote,show]=useState<number|null>(null),[nonce,send]=useState(0)
 useEffect(()=>{if(emote==null)return;const t=setTimeout(()=>show(null),2150);return ()=>clearTimeout(t)},[nonce])
 const text=capital?'Capital':solo?'Your crew':crewNames[me.crew]
 const number=buildings.indexOf(preview)
 const owned=team.buildings.includes(preview)
 const full=team.buildings.length>=3
 const war=siegePairs(w).find(pair=>pair.includes(me.crew))
 function construct(){
  if(live){online!.construct(preview,region);return}
  const v=current(w)
  update(build(v,team.id,preview,region,v.now))
  fx('hex-flips')
 }
 function phrase(index:number){
  if(live)online!.chat(phrases[index]);else{
    const v=current(w)
    update(quickChat(v,local,phrases[index],null,v.now))
  }
  send(n=>n+1);show(index>=6?index-6:null)
 }
 return <View style={{backgroundColor:navy,flex:1}}>
  <SkyWorld world={save.world} flight={false}/>
  <LinearGradient style={fill} colors={['#0A1B3342','#0D203B22',navy,navy]} locations={[0,.12,.38,1]}/>
  <Titlebar label={text} back={()=>go(capital?'Crew':'Map')}/>
  <ScrollView contentContainerStyle={{paddingHorizontal:18,paddingBottom:15,gap:10}} testID="crew-content">
   <View style={center}>
    <View><Pic name={capital?'realm/'+marks[number]:'realm/'+realms[save.world].page*8} size={Math.min(h*.265,width*.58)}/>{!capital&&<View style={{position:'absolute',bottom:0,left:0}}><Emblem save={save} size={61}/></View>}<Pin save={save}/></View>
    <T title color={white} size={29}>{capital?cap(preview):solo?'Pick a banner':w.landmark}</T>
    <T color={gold} size={17}>{capital?team.gold+' gold · +'+income(w,team.id).toFixed(1).replace('.0','')+' / hour':solo?'Local crew practice · solo map kept':team.members.length+' / '+w.limit+(live?' members':' members · local practice')}</T>
   </View>
   {live&&!capital&&<View testID="crew-members" style={{...row,flexWrap:'wrap',gap:6}}>
    {team.members.map((name,i)=>{
     const own=name===local,look=looks?.[name]??(own?lookOf(save):fallbackLook(i))
     const who=own?translate(save.locale,'You'):lookText(save.locale,'mate')
     return <Face key={name} look={look} size={50} who={who} locale={save.locale} id={'crew-face-'+i} active={own} press={()=>inspect(look,who,!own)}/>
    })}
   </View>}
   {capital?<><View style={{...row,justifyContent:'space-around',flexWrap:'wrap'}}>
     {buildings.map((k,i)=><Tap key={k} testID={'building-'+k} label={k} onPress={()=>setPreview(k)} style={{...center,width:'32%',paddingVertical:6,borderBottomWidth:2,borderColor:k===preview?gold:'#375973'}}>
       <Pic name={'realm/'+marks[i]} size={62} style={{alignSelf:'center'}}/>
       <T title size={15} color={k===preview?gold:white}>{cap(k)}</T>
     </Tap>)}
    </View>
    <T size={18} color={white}>{benefits[number]}</T>
    {preview==='wall'&&<Tap label="Select region" onPress={()=>chooseRegion(ids[(ids.indexOf(region)+1)%ids.length])} style={center}><T color={gold} title>{titles[team.wall??region]} · Next</T></Tap>}
    <T size={16} color={gold}>{team.buildings.length} / 3 built   {team.buildings.map(cap).join(' · ')}</T>
    <CTA label={owned?'Built':full?'All slots full':(costs[preview]>team.gold?'Costs ':'Build · ')+costs[preview]+' gold'} disabled={owned||full||costs[preview]>team.gold} onPress={construct}/>
   </>:<>
    {online&&!live&&small&&<Option tid="crew-live" label={online.joined?'Return to shared realm':'Join a shared realm'} note={online.localTest?'Local multiplayer':'Online'} icon="icons/crew" action={()=>online.enter(picked)}/>}
    {live&&<Option tid="crew-offline" label="Solo campaign" note="Keep both maps" action={online!.exit}/>}
    {solo&&<>
    <View style={{...row,gap:4,backgroundColor:'#132E51',borderRadius:14,padding:3}}>
     {[true,false].map(s=><Tap key={String(s)} testID={'board-'+(s?91:169)} label={(s?'91':'169')+' hexes'} style={{...center,flex:1,backgroundColor:small===s?'#285381':'transparent',borderRadius:11}} onPress={()=>{pick(0);changeSize(s)}}>
      <T color={small===s?gold:white} title size={17}>{s?'91 hexes':'169 hexes'}</T></Tap>)}
    </View>
    <View style={{...spread,flexWrap:'wrap'}}>
     {crewNames.slice(0,small?4:6).map((name,i)=><Tap label={name} style={{...center,width:'49%',borderBottomWidth:2,borderColor:picked===i?gold:'#33537B'}} key={name} onPress={()=>pick(i)}>
      <T color={picked===i?gold:white} title size={18}>{name}</T>
     </Tap>)}
    </View><CTA testID="join" label={'Join '+crewNames[picked]} onPress={()=>join(picked,small)}/></>}
    <Option label={solo?'Solo campaign':'Crew territory'} icon="icons/map" tid="campaign" note={w.tiles.length+' hexes · '+team.visible.length+' explored'} action={()=>go('War')}/>
    <Option label="Build at the capital" tid="capital" icon="realm/0" note={team.gold+' gold · '+team.buildings.length+' / 3 slots'} action={()=>go('Capital')}/>
    <Option label="Siege" icon="siege/heavy" note={war?'Saturday flag battle':'Catapult practice · 1v1 or 5v5'} action={()=>go('Siege')}/>
    <Option label="Golden hex" icon="icons/crown" note={'#'+w.golden+' · held '+Math.floor(w.hold[team.id]/60000)+' minutes today'} action={()=>go('Golden')}/>
    <T title color={white} size={22}>Crew signals</T>
    <T size={15} color={gold}>{live?'Quick messages':solo?'Try a reaction':'Quick messages on this device'}</T>
    <View style={spread}>
     {reactions.map((id,i)=><Tap key={id} label={id} testID={'emote-'+id} onPress={()=>phrase(i+6)}><Reaction id={i}/></Tap>)}
    </View>
    {emote!=null&&<View style={center}><Reaction key={nonce} id={emote} large/></View>}
    <View style={{...row,flexWrap:'wrap'}}>{copy.map((v,i)=><Tap key={v} label={v} style={{...center,width:'33%'}} onPress={()=>phrase(i)}><T color={white} title size={16}>{v}</T></Tap>)}</View>
    {w.chat.filter(m=>m.crew===team.id).slice(-4).reverse().map((m,i)=>{
      const n=phrases.indexOf(m.code)
      return <T size={16} verbatim color={gold} key={i}>{m.player===local?translate(save.locale,'You'):m.player} · {translate(save.locale,copy[n]??cap(reactions[n-6]))}</T>
    })}
    {live&&!!captures?.length&&<View testID="crew-captures" style={{gap:2}}>
     <T verbatim title color={white} size={22}>{lookText(save.locale,'captures')}</T>
     {captures.slice(-5).reverse().map((c,i)=>{
      const crew=translate(save.locale,crewNames[c.crew]??'')
      return <View key={c.at+'-'+c.hex} testID={'crew-capture-'+i} style={{...row,justifyContent:'flex-start',gap:9,paddingVertical:5,borderTopWidth:1,borderColor:'#33506F'}}>
       {c.look?<Face look={c.look} size={46} who={crew} locale={save.locale} id={'crew-capture-face-'+i} press={()=>inspect(c.look!,crew,true)}/>:
        <View style={{...center,width:46,height:46}}><Pic name="icons/banner" size={32}/></View>}
       <View style={{flex:1}}>
        <T verbatim title size={17} color={c.crew===me.crew?gold:white} style={{textAlign:'left'}}>{crew}</T>
        <T verbatim size={15} color="#B3D2E6" style={{textAlign:'left'}}>{'#'+c.hex+' · '+when(c.at)}</T>
       </View>
       {c.look?.skin===17&&<FlightFlag size={38}/>}
      </View>
     })}
    </View>}
    {!live&&!solo&&<Option label="Return to solo" note="Keep both maps" action={()=>join(null)}/>}
   </>}
  </ScrollView>
  {sheet}
  <Tabs current="Crew" go={go}/>
 </View>
}
