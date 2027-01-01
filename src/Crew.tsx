import React,{useEffect,useState} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ids,type GameId} from '../packages/game-core/common'
import {build,buildings,costs,phrases,quickChat,siegePairs,income,type World,type Building} from '../packages/game-core/world'
import {local,crewNames,current} from './campaign'
import {practiceBalance,practiceKey} from './practiceBalance'
import {ResourceMark} from './ResourceMark'
import {fairView,lightLantern,type FairView} from '../packages/game-core/lanterns'
import {LanternFair,type FairOperation} from './LanternFair'
import {Emblem} from './Plus'
import {translate} from './words'
import {Pin} from './Pin'
import {titles} from './Arcade'
import {Pic,Tap,T,CTA,IconFace,ink,useScreen,spread,center,fill,row,gold,white} from './ui'
import {SkyWorld,realms} from './Realms'
import {navy,Tabs,Back} from './Chrome'
import {Titlebar,Option,cap,type Hub} from './Lodge'
import {useTimeline,Frame} from './Motion'
import {fx} from './sound'
import type {Capture} from '../server/contract'
import {fallbackLook,lookOf,type PublicLook} from '../packages/game-core/publicLook'
import {Face,lookText,useLookSheet} from './PublicLook'
import {FlightFlag} from './FirstFlight'
const reactions=['bravo','oops','wow','respect']
const copy=['Attack','Defend','Scout','Build','Thanks','Good game']
const benefits=['Preview nearby targets','Reach across two friendly hexes','Add 3 defense in a land','Earn 20% more gold','Cross water','Cuts daily border defense loss from 6 to 4']
const marks=[1,13,0,9,3,6]
function Choice({label,id,active,pick,board=false}:{label:string,id?:string,active:boolean,pick:()=>void,board?:boolean}){
 const {large,w,h}=useScreen(),wide=w>=550&&h<530
 const color=active?'#75EDDA':'#C7D9EF'
 return <Tap label={label} testID={id} selected={active} onPress={pick}
  style={{...center,width:'49%',minHeight:wide?44:48,paddingHorizontal:wide?4:8,paddingVertical:wide?1:6,
   backgroundColor:active?'#1C4A58':board?'transparent':'#1B304D',borderRadius:board?12:14,
   borderWidth:1.5,borderColor:active?'#63DCC7':board?'transparent':'#304661'}}>
  <View style={{...row,width:'100%',gap:4}}>
   {!board&&<View style={{...center,width:14,height:14,borderRadius:7,borderWidth:1.5,
     borderColor:active?'#74F1DB':'#849BB4'}}>
    {active&&<View style={{height:7,width:7,borderRadius:4,backgroundColor:'#74F1DB'}}/>}
   </View>}
   <T size={wide||w<370||large?15:17} color={color} style={{flexShrink:1,letterSpacing:-.2}}>{label}</T>
  </View>
 </Tap>
}
export function Reaction({id,large=false}:{id:number,large?:boolean}){
 const {calm}=useScreen(),t=useTimeline(1000,!calm,large,14)
 return <Frame name={'divine/'+reactions[id]} index={Math.min(11,Math.floor(12*t))} size={large?100:58}/>
}
type CrewProps=Hub&{reserves?:Record<string,World>,soloBoard:World,online?:{fair?:{scope:string,view:FairView,apply:FairOperation},localTest:boolean,active:boolean,joined:boolean,enter:(n:number)=>void,exit:()=>void,construct:(b:Building,g:GameId,denied:(message:string)=>void)=>void,chat:(p:typeof phrases[number])=>void},state:World,update:(next:World)=>void,join:(id:number|null,small?:boolean)=>void,capital?:boolean,
 /** From the shared realm: what each name on the map wears, and the last captures with what their captors wore. */
 looks?:Record<string,PublicLook>,captures?:readonly Capture[]}
const two=(n:number)=>String(n).padStart(2,'0')
/** A capture's time on this device's clock, with the day when it was not today. */
function when(at:number){
 const d=new Date(at),day=d.toDateString()===new Date().toDateString()?'':d.getDate()+'.'+(d.getMonth()+1)+'. '
 return day+two(d.getHours())+':'+two(d.getMinutes())
}
const messages={
 en:{new:'New',saved:'Saved',kept:'Local · Solo map saved'},
 bs:{new:'Nova',saved:'Sačuvana',kept:'Lokalno · Solo mapa ostaje'},
 hr:{new:'Nova',saved:'Spremljena',kept:'Lokalno · Solo karta ostaje'},
 sr:{new:'Нова',saved:'Сачувана',kept:'Локално · Соло мапа остаје'}
}
function amounts(locale:CrewProps['save']['locale'],stock:ReturnType<typeof practiceBalance>){
 return (['banners','scouts'] as const).map(k=>translate(locale,stock[k]+' '+(stock[k]===1?k.slice(0,-1):k))).join(' · ')
}
function Preview({locale,saved,team,small,tight}:{locale:CrewProps['save']['locale'],saved?:World,team:number,small:boolean,tight:boolean}){
 const stock=practiceBalance(saved,local,Date.now()),v=messages[locale]
 const state=stock.returning?v.saved:v.new
 const description=[translate(locale,'Local crew practice · solo map kept'),state,translate(locale,crewNames[team]),
   translate(locale,(small?'91':'169')+' hexes'),amounts(locale,stock)].join(' · ')
 return <View testID="crew-preview" accessible accessibilityRole="text" accessibilityLiveRegion="polite"
   accessibilityLabel={description} style={{...center,gap:tight?0:3}}>
   <T verbatim size={15} color="#E1ECFA" style={tight?{fontSize:15,lineHeight:18}:undefined}>{v.kept}</T>
   <View style={{...row,gap:tight?5:7}}>
    <T verbatim title size={15} color="#83EEDB" style={{flexShrink:1}}>{state}</T>
    <ResourceMark name="banner" size={tight?18:22}/><T title verbatim size={15} color={white}>{stock.banners}</T>
    <ResourceMark name="scout" size={tight?18:22}/><T title verbatim size={15} color={white}>{stock.scouts}</T>
   </View>
 </View>
}
export function Crew({save,go,state:w,online,update,join,capital=false,looks,captures,reserves,soloBoard}:CrewProps){
 const {w:width,h,large}=useScreen()
 const narrow=width<370||large
 const compact=h<710,wide=width>=550&&h<530,tight=wide&&h<280
 const {sheet,inspect}=useLookSheet(save.locale,go)
 const me=w.players[local],team=w.crews[me.crew],live=!!online?.active,solo=!live&&save.crew==null
 const [picked,pick]=useState(0),[preview,setPreview]=useState<Building>('watchtower')
 const [small,changeSize]=useState(true)
 const [region,chooseRegion]=useState<GameId>('scale')
 const [buildNotice,explain]=useState('')
 const [emote,show]=useState<number|null>(null),[nonce,send]=useState(0)
 useEffect(()=>{if(emote==null)return;const t=setTimeout(()=>show(null),2150);return ()=>clearTimeout(t)},[nonce])
 const text=capital?'Capital':solo?'Your crew':crewNames[me.crew]
 const number=buildings.indexOf(preview)
 const owned=team.buildings.includes(preview)
 const full=team.buildings.length>=3
 const fair=live?online?.fair:{
   scope:'personal-'+w.start+'-'+team.id,view:fairView(w,local),apply:(async offer=>{
     const v=current(w)
     if(!offer){update(v);return 'ok'}
     try{
       const next=lightLantern(v,local,offer,'personal')
       update(next)
       if(next!==v)fx('hex-flips')
       return 'ok'
     }catch{update(v);return 'blocked'}
   }) as FairOperation
 }
 const fairButton=capital&&fair&&<LanternFair key={fair.scope} world={w} crew={team.id} locale={save.locale} shared={live} view={fair.view} apply={fair.apply}/>
 const invite=online?.joined?'Return to shared realm':'Join a shared realm'
 const joinLabel='Join '+crewNames[picked]
 const war=siegePairs(w).find(pair=>pair.includes(me.crew))
 function construct(){
  if(live){explain('');online!.construct(preview,region,explain);return}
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
 const campaign=<Option label={solo?'Solo campaign':'Crew territory'} tone={solo?'slate':'blue'} icon="icons/map" tid="campaign" note={w.tiles.length+' hexes · '+team.visible.length+' explored'} action={()=>go('War')}/>
 const boardSize=<View style={{...spread,alignItems:'stretch',backgroundColor:'#0A162C',padding:wide?1:3,borderRadius:16}}>
     {[true,false].map(s=><Choice key={String(s)} board id={'board-'+(s?91:169)} label={(s?'91':'169')+' hexes'} active={small===s} pick={()=>{pick(0);changeSize(s)}}/>)}
    </View>
 const enlist=tight?<Tap raised testID="join" label={joinLabel} style={{minHeight:46,paddingHorizontal:16}} onPress={()=>join(picked,small)}>
   <T title verbatim size={15} color={ink} style={{lineHeight:19}}>{translate(save.locale,joinLabel).replace(' · ','\n')}</T>
  </Tap>:<CTA testID="join" size={wide||narrow?19:23} accessibilityLabel={joinLabel}
   label={!wide&&narrow?translate(save.locale,joinLabel).replace(' · ','\n'):joinLabel} onPress={()=>join(picked,small)}/>
 const offer=<>
    <CTA size={tight?16:narrow?18:23} style={{minHeight:tight?46:compact?54:64}} label={owned?'Built':full?'All slots full':(costs[preview]>team.gold?'Costs ':'Build · ')+costs[preview]+' gold'} disabled={owned||full||costs[preview]>team.gold} onPress={construct}/>
    {live&&buildNotice!==''&&<Tap testID="build-notice" verbatim
      label={translate(save.locale,buildNotice)+' · '+translate(save.locale,'Dismiss')}
      style={{...center,minHeight:44,paddingVertical:6,paddingHorizontal:9,borderWidth:1,borderRadius:12,borderColor:gold,backgroundColor:navy}} onPress={()=>explain('')}>
      <View accessibilityLiveRegion="polite"><T verbatim color={gold} size={16}>{translate(save.locale,buildNotice)}  ×</T></View>
    </Tap>}
 </>
 const description=<>
    <T size={wide?15:compact?16:18} color={white}>{benefits[number]}</T>
    {preview==='wall'&&(team.wall?<T color={gold} title>{titles[team.wall]}</T>:
     <Tap face="blue" label="Select region" hint={translate(save.locale,titles[region])}
       onPress={()=>chooseRegion(ids[(ids.indexOf(region)+1)%ids.length])} style={{minHeight:52,paddingHorizontal:12,paddingVertical:7}}>
      <View style={{...row,gap:8}}>
       <T color={white} title style={{flexShrink:1}}>{titles[region]} · Next</T>
       <Pic name="icons/back" size={22} style={{transform:[{rotate:'180deg'}]}}/>
      </View>
     </Tap>)}
 </>
 const sharedEntry=online&&!live&&small&&(compact?<Tap testID="crew-live" face="blue" label={invite} style={{paddingHorizontal:12,paddingVertical:9,minHeight:60}} onPress={()=>online.enter(picked)}>
     <T title color={white} size={17}>{invite}</T>
     <T color="#D9EFFF" size={15}>{online.localTest?'Local multiplayer':'Online'}</T>
    </Tap>:<Option tid="crew-live" tone="blue" label={invite} note={online.localTest?'Local multiplayer':'Online'} icon="icons/crew" action={()=>online.enter(picked)}/>)
 const summary=solo&&!capital?<Preview locale={save.locale} saved={reserves?.[practiceKey(picked,small)]} team={picked} small={small} tight={tight}/>:
  <T size={tight?15:compact&&!wide?15:17} style={tight?{lineHeight:20}:undefined} color={capital||wide?gold:'#BDCFE7'}>
   {capital?team.gold+' gold · +'+income(w,team.id).toFixed(1).replace('.0','')+' / hour':team.members.length+' / '+w.limit+(live?' members':' members · local practice')}
  </T>
 const slots=<T size={16} color={gold}>{team.buildings.length} / 3 built   {team.buildings.map(cap).join(' · ')}</T>
 const symbol=capital?'realm/'+marks[number]:'realm/'+realms[save.world].page*8
 return <View style={{backgroundColor:navy,flex:1}}>
  <SkyWorld world={save.world} flight={false}/>
  <LinearGradient style={fill} colors={['#0A1B3342',compact?'#0D203BCD':'#0D203B22',navy,navy]} locations={[0,.12,.38,1]}/>
 {!wide&&<Titlebar label={text} back={()=>go(capital?'Crew':'Map')}/>}
 <View style={{flex:1,flexDirection:wide?'row':'column'}}>
  {wide&&<ScrollView style={{width:'46%',flexGrow:0,flexShrink:0,backgroundColor:'#071A35A8'}}
    contentContainerStyle={{flexGrow:1,justifyContent:'space-around',gap:2,paddingHorizontal:7,paddingBottom:2}}>
   <View style={{...spread,gap:3}}>
    <Back onPress={()=>go(capital?'Crew':'Map')}/>
    <T title color={white} size={tight?16:20} style={{flex:1}}>{capital?cap(preview):solo&&!tight?'Pick a banner':text}</T>
    <View>
     <Pic name={symbol} size={tight?42:h<350?62:82}/>
     {!capital&&<View style={{position:'absolute',bottom:0,left:0}}><Emblem save={save} size={25}/></View>}
     <Pin save={save} size={26}/>
    </View>
   </View>
   {summary}
   {capital?<>{description}{offer}</>:solo?<>{boardSize}{enlist}</>:<>
    {!tight&&<T title color={white} size={20}>{w.landmark}</T>}
    {campaign}
   </>}
  </ScrollView>}
  <ScrollView style={wide?{flex:1}:undefined} contentContainerStyle={{paddingHorizontal:wide?8:compact?14:18,paddingTop:wide?4:0,paddingBottom:wide?6:15,gap:wide?5:compact?6:10,...(wide&&capital?{flexGrow:1,justifyContent:'space-evenly'}:{})}} testID="crew-content">
  {!wide&&<View style={compact?{...row,gap:7}:center}>
    <View>
     <Pic name={symbol} size={compact?(capital?68:84):Math.min(h*.265,width*.58)}/>
     {!capital&&<View style={{position:'absolute',bottom:0,left:0}}><Emblem save={save} size={compact?30:61}/></View>}
     <Pin save={save} size={compact?34:62}/>
    </View>
    <View style={compact?{flex:1}:undefined}>
     <T title color={white} size={compact?20:29}>{capital?cap(preview):solo?'Pick a banner':w.landmark}</T>
     {summary}
    </View>
   </View>}
   {live&&!capital&&<View testID="crew-members" style={{...row,flexWrap:'wrap',gap:6}}>
    {team.members.map((name,i)=>{
     const own=name===local,look=looks?.[name]??(own?lookOf(save):fallbackLook(i))
     const who=own?translate(save.locale,'You'):lookText(save.locale,'mate')
     return <Face key={name} look={look} size={50} who={who} locale={save.locale} id={'crew-face-'+i} active={own} press={()=>inspect(look,who,!own)}/>
    })}
   </View>}
   {capital?<><View style={{...spread,flexWrap:'wrap',rowGap:wide?3:8,alignItems:'stretch'}}>
     {buildings.map((k,i)=><Tap key={k} testID={'building-'+k} label={k} selected={preview===k} onPress={()=>{if(k!==preview)explain('');setPreview(k)}} style={{width:'32%'}}>
       <IconFace size={tight?36:compact?57:68} active={k===preview}><Pic name={'realm/'+marks[i]} size={tight?31:compact?47:55}/></IconFace>
       <T title size={15} color={k===preview?gold:white}>{cap(k)}</T>
     </Tap>)}
    </View>
    {!wide&&description}
    {full&&fairButton}
    {!wide&&slots}
    {!wide&&offer}
    {!full&&fairButton}
    {wide&&slots}
 </>:<>
    {!wide&&sharedEntry}
    {live&&<Option tid="crew-offline" label="Return to personal map" note="Keep both maps" action={online!.exit}/>}
    {solo&&<>
     {!wide&&boardSize}
     <View style={{...spread,flexWrap:'wrap',rowGap:wide?3:6,alignItems:'stretch'}}>
      {crewNames.slice(0,small?4:6).map((name,i)=><Choice key={name} label={name} active={picked===i} pick={()=>pick(i)}/>)}
     </View>
     {!wide&&enlist}
    </>}
    {wide&&sharedEntry}
    {(!wide||solo)&&campaign}
    {!live&&!solo&&<Option tid="crew-solo" label="Return to solo" note={translate(save.locale,'Keep both maps')+' · '+amounts(save.locale,practiceBalance(soloBoard,local,Date.now()))} action={()=>join(null)}/>}
    <Option label="Build at the capital" tid="capital" icon="realm/0" note={team.gold+' gold · '+team.buildings.length+' / 3 slots'} action={()=>go('Capital')}/>
    <Option label="Siege" icon="siege/heavy" note={war?'Saturday flag battle':'Catapult practice · 1v1 or 5v5'} action={()=>go('Siege')}/>
    <Option label="Golden hex" icon="icons/crown" note={'#'+w.golden+' · held '+Math.floor(w.hold[team.id]/60000)+' minutes today'} action={()=>go('Golden')}/>
    <T title color={white} size={22}>Crew signals</T>
    <T size={15} color={gold}>{live?'Quick messages':solo?'Try a reaction':'Quick messages on this device'}</T>
    <View style={spread}>
     {reactions.map((id,i)=><Tap key={id} label={id} testID={'emote-'+id} onPress={()=>phrase(i+6)}>
       <IconFace active={emote===i} size={Math.min(74,(width-54)/4)}><Reaction id={i}/></IconFace>
     </Tap>)}
    </View>
    {emote!=null&&<View style={center}><Reaction key={nonce} id={emote} large/></View>}
    <View style={{...spread,flexWrap:'wrap',rowGap:6,alignItems:'stretch'}}>
     {copy.map((v,i)=><Tap key={v} label={v} face="slate" style={{width:narrow?'49%':'32%',minHeight:48,padding:7}} onPress={()=>phrase(i)}>
      <T color={white} title size={16}>{v}</T>
     </Tap>)}
    </View>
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
   </>}
  </ScrollView>
 </View>
 {sheet}
 <Tabs compact={wide} reselect={capital} current="Crew" go={go}/>
 </View>
}
