import React,{useState,useEffect,useRef} from 'react'
import {Image,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Save} from '../packages/game-core/progress'
import {collections as sets,findOutfit,isRewardSet,type Outfit,type Family} from '../packages/game-core/realmWardrobe'
import {ridgeEarned,ridgeProgress,stationProgress,kilnEarned,kilnGoal,surveyProgress,surveyGoal,harborProgress,harborGoal} from '../packages/game-core/expedition'
import {prepareCheer,playCheer} from './sound'
import {bridgeGuide} from './bridgeGuide'
import {CostumePose} from './CostumePose'
import {horizonSource} from './Realms'
import {Back} from './Chrome'
import {useTimeline} from './Motion'
import {art} from './art'
import {T,Pic,Tap,CTA,row,center,spread,fill,useScreen} from './ui'

type Props = {save:Save,initial?:number,collection:Family,setCollection:(on:Family)=>void,earned:boolean,equipped?:string,equip:(id:string)=>void,back:()=>void}
const copy={
 en:{survey:'Winter Survey',theatre:'Northern Theatre',harbor:'Harbor Crew',abyss:'The Abyss',practised:'Games with 3 rounds',discoveries:'Atlas finds',kiln:'Kiln Workshop',eclipse:'Glass Eclipse',rounds:'Rounds',station:'Sky Station',concert:'Clockwork Concert',played:'games',or:'or',ridge:'Ridge Post',stratosphere:'Stratosphere',games:'Different games',keepers:'Canal Keepers',festival:'Festival of Lights',earned:'Earned',preview:'Preview only',
   cheer:'Cheer',compare:'Compare',pet:'Buddy',solo:'Solo',hero:'Hero',rest:'Rest',wear:'Wear outfit',worn:'Equipped',
   close:'Close wardrobe',done:'Done',knight:'Knight',mage:'Mage',rogue:'Rogue',barbarian:'Barbarian'},
 bs:{survey:'Zimska patrola',theatre:'Sjeverni teatar',harbor:'Lučka posada',abyss:'Dubine',practised:'Igre sa 3 runde',discoveries:'Otkrića u atlasu',kiln:'Keramika',eclipse:'Pomračenje',rounds:'Runde',station:'Stanica',concert:'Koncert zupčanika',played:'igara',or:'ili',ridge:'Gorska pošta',stratosphere:'Stratosfera',games:'Razne igre',keepers:'Čuvari kanala',festival:'Festival svjetla',earned:'Osvojeno',preview:'Samo proba',
   cheer:'Slavi',compare:'Uporedi',pet:'Pratilac',solo:'Jedan',hero:'Junak',rest:'Miruj',wear:'Obuci',worn:'Na junaku',
   close:'Zatvori garderobu',done:'Gotovo',knight:'Vitez',mage:'Čarobnjak',rogue:'Odmetnik',barbarian:'Barbar'},
 hr:{survey:'Zimska ophodnja',theatre:'Sjeverna scena',harbor:'Lučka posada',abyss:'Dubine',practised:'Igre s 3 runde',discoveries:'Otkrića u atlasu',kiln:'Keramika',eclipse:'Pomrčina',rounds:'Runde',station:'Postaja',concert:'Koncert zupčanika',played:'igara',or:'ili',ridge:'Gorska pošta',stratosphere:'Stratosfera',games:'Razne igre',keepers:'Čuvari kanala',festival:'Festival svjetla',earned:'Osvojeno',preview:'Samo proba',
   cheer:'Slavi',compare:'Usporedi',pet:'Pratitelj',solo:'Jedan',hero:'Junak',rest:'Miruj',wear:'Odjeni',worn:'Na junaku',
   close:'Zatvori ormar',done:'Gotovo',knight:'Vitez',mage:'Čarobnjak',rogue:'Odmetnik',barbarian:'Barbar'},
 sr:{survey:'Зимска патрола',theatre:'Северна сцена',harbor:'Лучка посада',abyss:'Дубине',practised:'Игре са 3 рунде',discoveries:'Открића у атласу',kiln:'Керамика',eclipse:'Помрачење',rounds:'Рунде',station:'Станица',concert:'Концерт зупчаника',played:'игара',or:'или',ridge:'Горска пошта',stratosphere:'Стратосфера',games:'Разне игре',keepers:'Чувари канала',festival:'Фестивал светла',earned:'Освојено',preview:'Само проба',
   cheer:'Слави',compare:'Упореди',pet:'Пратилац',solo:'Један',hero:'Јунак',rest:'Мируј',wear:'Обуци',worn:'На јунаку',
   close:'Затвори гардеробу',done:'Готово',knight:'Витез',mage:'Чаробњак',rogue:'Одметник',barbarian:'Варвар'},
}
const navy='#101E39',blue='#233859',edge='#BDD1E92B',selectedBlue='#214957'
const ivory='#FFF9EB',slate='#BDD1E9',mint='#66E4CE'
type ViewMode='solo'|'pair'|'pet'

// The row still opens previews. The lock describes the goal for wearing it.
function Lock(){
 return <View pointerEvents="none" style={{width:14,height:16,...center}}>
   <View style={{width:10,height:9,borderRadius:6,borderColor:slate,borderWidth:1.8}}/>
   <View style={{marginTop:-4,width:14,height:11,borderRadius:3,backgroundColor:slate,...center}}>
     <View style={{width:2,height:5,borderRadius:1,backgroundColor:navy}}/>
   </View>
 </View>
}

// Stable seat, including during a delayed costume change. Keep the decoded
// still mounted underneath each performance so Rest never reloads the actor.
function Pose({look,size,play,pet,started}:{
 look:Outfit,size:number,play:number,pet:boolean,started?:(n:number)=>void
}){
 const {calm,reduced}=useScreen()
 const name=pet?look.pet:look.art
 // A decode already in flight can finish even after its Image unmounts.
 // Only the current seat request can replace the portrait or start its sound.
 const requested=useRef({name,play})
 React.useLayoutEffect(()=>{requested.current={name,play}},[name,play])
 const current=()=>requested.current.name===name&&requested.current.play===play
 const [loaded,display]=useState<string>()
 const [failed,unavailable]=useState<string>()
 const [show,perform]=useState(0)
 const names=loaded&&loaded!==name?[loaded,name]:[name]
 const visible=play>0&&show===play
 return <View style={{width:size,height:size}}>
  {names.map(key=>{
    const buddy=key.endsWith('-pet')
    const w=buddy?size*.86:size
    return <View key={key} style={{...fill,...center,opacity:visible||key!==loaded?0:1}}>
      <CostumePose art={key} size={size}>
       <Image accessible={false} fadeDuration={0} source={art[key]} resizeMode="contain"
         onLoad={()=>{if(requested.current.name===key){display(key);unavailable(undefined)}}}
         onError={()=>{if(requested.current.name===key)unavailable(key)}}
         style={{width:w,height:w,marginTop:size-w}}/>
      </CostumePose>
    </View>
  })}
  {failed===name&&!visible&&<View style={{...fill,...center,backgroundColor:navy}}>
    <Pic name={pet?look.art:look.pet} size={size*.64}/>
  </View>}
  {play>0&&!pet&&art[look.cheer]&&<View key={play} style={{...fill,opacity:visible?1:0}}>
    <CostumePose art={look.art} size={size}>
      <Performance name={look.cheer} size={size} still={calm||reduced} visible={visible}
        ready={()=>{if(current()){perform(play);started?.(play)}}} finish={()=>perform(n=>n===play?0:n)}/>
    </CostumePose>
  </View>}
 </View>
}

// Start the 12-cell clock on this sheet's load event, never on the request.
function Performance({name,size,still,visible,ready,finish}:{
 name:string,size:number,still:boolean,visible:boolean,ready:()=>void,finish:()=>void
}){
 const t=useTimeline(1670,visible&&!still,false,30)
 const index=still?6:Math.min(11,Math.floor(t*12))
 const ended=t>=1&&!still
 const [done,retire]=useState(false)
 React.useLayoutEffect(()=>{if(ended){retire(true);finish()}},[ended])
 if(done)return null
 return <View style={{width:size,height:size,overflow:'hidden'}}>
   <Image accessible={false} source={art[name]} fadeDuration={0} resizeMode="stretch" onLoad={ready}
     style={{position:'absolute',width:4*size,height:3*size,left:-(index%4)*size,top:-Math.floor(index/4)*size}}/>
 </View>
}

function Stage({look,mode,height,play,locale,pick,panel,started}:{
  look:Outfit,mode:ViewMode,height:number,play:number,started:(n:number)=>void,panel?:number,locale:Save['locale'],pick:(x:Outfit)=>void
}){
 const {w,large}=useScreen()
 const paired=mode==='pair',pet=mode==='pet'
 const span=(panel??w)/(paired?2:1)
 // Narrow pairs keep the active name in the common title. A mint underline
 // marks the selected half without covering either model or its companion.
 const labelHeight=paired?(panel?4:large?48:42):0
 const size=Math.floor(Math.min(span*.98,(height-labelHeight)*.89))
 const deck=size*1.01
 const world=findOutfit(look.id)!.world
 const family=sets[world].looks
 const left=family[look.index%4]
 const roster=paired?[left,family[left.index+4]]:[look]
 return <View style={{...row,height,overflow:'hidden'}}>
  {roster.map((x,seat)=>{
   const day=x.index<4,selected=x.id===look.id
   const scene=<View pointerEvents="none" style={{...center,width:span,height,overflow:'hidden'}}>
    {world!==1?<Image source={horizonSource(world,day?'noon':'night')} resizeMode="cover"
       style={{position:'absolute',width:span,height,top:0}}/>:
     <Pic name={day?'crossing/canal':'crossing/dusk'} size={span} fit="cover"
      style={{position:'absolute',height:Math.max(span*.68,height)*1.19,top:0}}/>}
    <LinearGradient colors={[navy+'9A',day?'#A6F3FF49':'#40366557','#00204811',navy]}
       locations={[0,.3,.72,1]} style={fill}/>
    <View style={{...center,height:height-labelHeight,width:span}}>
     <View style={{...center,width:size,height:size,marginBottom:size*.101}}>
      <Pic name="petalreach/plinth" size={deck} style={{position:'absolute',height:deck*.375,top:size*.776}}/>
      <Pose look={x} size={size} play={play} pet={pet} started={selected?started:undefined}/>
     </View>
    </View>
    {paired&&<View style={{...center,width:span,height:labelHeight,backgroundColor:panel&&selected?mint:navy,paddingHorizontal:3}}>
     {!panel&&<>
       <T verbatim title={selected} size={15} color={selected?mint:slate}>{x.name[locale]}</T>
       {selected&&<View style={{position:'absolute',bottom:0,width:32,height:3,borderRadius:2,backgroundColor:mint}}/>}
     </>}
    </View>}
   </View>
   return paired?<Tap feedback="inventory" quiet={selected} key={seat} verbatim label={x.name[locale]} selected={selected} testID={'petal-pair-'+x.index}
              style={{width:span,height}} onPress={()=>pick(x)}>{scene}</Tap>:<View key={seat}>{scene}</View>
  })}
 </View>
}

export function PetalWardrobe({save,initial,collection,setCollection,earned:canalEarned,equipped,equip,back}:Props){
 const {w,h,large,calm,reduced}=useScreen()
 const locale=save.locale,c=copy[locale],short=h<700
 const family=sets[collection].looks
 const station=stationProgress(save.stats)
 const surveyed=surveyProgress(save.stats),found=harborProgress(save.atlas)
 const earned=[ridgeEarned(save.stats),canalEarned,station.earned,kilnEarned(save.rounds),surveyed>=surveyGoal,found>=harborGoal][collection]
 const path='70+ · '+Math.min(3,station.high)+'/3 '+c.or+' '+station.played+'/8 '+c.played
 const reward=[
   c.games+' '+Math.min(4,ridgeProgress(save.stats))+'/4',
   bridgeGuide(save).label,
   path,c.rounds+' '+Math.min(kilnGoal,save.rounds)+'/'+kilnGoal,
   c.practised+' '+Math.min(surveyGoal,surveyed)+'/'+surveyGoal,c.discoveries+' '+found+'/'+harborGoal
 ][collection]
 const worn=equipped
 const [slot,show]=useState(()=>initial??findOutfit(worn)?.look.index??family.find(x=>x.role===save.role)?.index??0)
 const look=family[slot]
 const [mode,view]=useState<ViewMode>('solo')
 const [cheer,play]=useState(0)
 const serial=useRef(0)
 const [active,started]=useState(0)
 const lastCheer=useRef(0)
 const still=calm||reduced
 const bank=look.set==='survey'?'winter':look.set==='keepers'?'keeper':
   look.set==='ridge'||look.set==='station'||look.set==='kiln'||look.set==='harbor'?look.set:undefined
 const voice=still||!bank?undefined:bank+'-'+look.index
 useEffect(()=>{if(voice!==undefined)prepareCheer(voice)},[voice])
 useEffect(()=>{
   if(active!==cheer||!cheer||lastCheer.current===cheer)return
   lastCheer.current=cheer
   if(voice!==undefined)return playCheer(voice)
 },[cheer,active,voice])
 const compare=mode==='pair',pet=mode==='pet'
 const on=look.id===worn,wearable=earned&&isRewardSet(look.set)
 const wide=w>=550&&h<530,tight=wide&&h<300
 const panel=Math.floor(w*.46)
 const showGoal=tight&&!earned
 const close=showGoal?{en:'Close',bs:'Zatvori',hr:'Zatvori',sr:'Затвори'}[locale]:c.close
 const inset=wide?5:short?9:14,gap=wide?3:short?4:8
 const head=tight?46:short?56:66,foot=tight?46:short?62:78,tools=tight?44:short?46:54
 const line=tight?21:short?26:34
 const compact=wide||w<(large?600:536)
 // Allow the localized title and set labels to wrap. Share the extra space
 // between the two rows of portraits before reducing the stage below 146.
 const [measured,remember]=useState([0,0,0,0,0])
 function measure(slot:number,y:number){
   const height=Math.ceil(y)
   remember(prev=>prev[slot]===height?prev:prev.map((v,i)=>i===slot?height:v))
 }
 const regions=[head,tools,line,line,foot].reduce((sum,min,i)=>sum+Math.max(min,measured[i]),0)
 const room=h-regions-3*gap-46-(compact?24:0)
 // In landscape the stage has its own column. Size rows from the remaining
 // height, maintaining a full touch target for each of the eight choices.
 const tray=h-46-foot-Math.max(line,measured[2])-Math.max(line,measured[3])-4
 const tile=wide?Math.min((w-panel-2*inset-3*gap)/4,100,Math.max(44,Math.floor(tray/2))):Math.min((w-2*inset-3*gap)/4,short?59:Math.floor(h*.104),105,Math.max(46,Math.floor((room-146)/2)))
 const height=wide?Math.max(94,h-Math.max(head,measured[0])-Math.max(tools,measured[1])-gap*2):Math.max(132,room-2*tile)
 const subtitle=wide?sets[collection].title+' · '+(pet?look.name[locale]:look.companion[locale]):pet?look.name[locale]:w<(large?390:335)?c[look.role]:c[look.role]+' · '+look.companion[locale]
 const staticPose=(calm||reduced)&&cheer>0
 const setView=(next:ViewMode)=>{view(next);play(0)}
 const pick=(x:Outfit)=>{show(x.index);play(0)}
 function tool(id:string,title:string,active:boolean|undefined,run:()=>void){
  return <Tap key={id} testID={'petal-'+id} label={title} verbatim selected={active} feedback="toggle"
    quiet={id==='cheer'&&voice!==undefined} onPress={run}
    style={{...center,flex:wide&&id==='cheer' ? .74 : 1,minHeight:tools,borderRadius:13}}>
    <View style={{...center,minHeight:tools}}>
      {active&&<View pointerEvents="none" style={{...fill,margin:3,borderRadius:11,backgroundColor:selectedBlue,
        borderWidth:1,borderColor:'#66E4CE66'}}/>}
      <T verbatim size={short||w<370?15:17} color={active?mint:ivory}>{title}</T>
    </View>
   </Tap>
 }
 const heading=<View onLayout={e=>measure(0,e.nativeEvent.layout.height)} style={{...row,minHeight:head,paddingHorizontal:5}}>
   <Back testID="petal-back" onPress={back}/>
   <View style={{flex:1,...center}} accessibilityLiveRegion="polite">
    <T title verbatim testID="petal-title" size={tight?16:short||w<370?18:23} style={tight?{lineHeight:21}:undefined} color={ivory}>{pet?look.companion[locale]:look.name[locale]}</T>
    <T verbatim size={15} color={slate} style={tight?{lineHeight:20}:undefined} testID={wide?'wardrobe-realm':undefined}>{subtitle}</T>
   </View>
   {!tight&&<Pic name={pet?look.art:look.pet} size={44}/>}
  </View>
 const tabs=<View style={{...row,height:46,paddingHorizontal:inset,gap:4}}>
   {([1,0,2,3,4,5] as const).map(world=>{
     const active=world===collection
     const {title:label,id,looks}=sets[world]
     const mascot=looks[sets[world].mascot].pet
     return <Tap key={label} testID={id} label={label} selected={active}
       onPress={()=>{if(!active){setCollection(world);play(0)}}}
       feedback="mode" quiet={active} style={{...center,flex:1,height:44,borderRadius:13}}>
       <View style={{...center,height:44}}>
         {active&&<View pointerEvents="none" style={{...fill,marginVertical:2,borderRadius:12,backgroundColor:selectedBlue,
           borderWidth:1,borderColor:'#66E4CE66'}}/>}
         {compact?<Pic name={mascot} size={active?38:33}/>:<T title={active} size={15} color={active?mint:slate}>{label}</T>}
         {active&&<View style={{position:'absolute',bottom:1,width:'46%',height:3,borderRadius:2,backgroundColor:mint}}/>}
       </View>
     </Tap>
   })}
  </View>
 const divider=<View pointerEvents="none" style={{height:18,width:1,backgroundColor:edge}}/>
 const actions=<View onLayout={e=>measure(1,e.nativeEvent.layout.height)} style={{...row,marginVertical:gap,marginHorizontal:wide?2:0,
      backgroundColor:blue,borderRadius:14}}>
     {tool('compare',compare?c.solo:c.compare,compare,()=>setView(compare?'solo':'pair'))}
     {divider}
     {tool('cheer',staticPose?c.rest:c.cheer,(calm||reduced)?staticPose:undefined,()=>{
       if(pet)view('solo')
       play(staticPose?0:++serial.current)
     })}
     {divider}
     {tool('companion',pet?c.hero:c.pet,pet,()=>setView(pet?'solo':'pet'))}
    </View>
 // A mint outline follows the preview, even when locked. Only the worn outfit gets a crown.
 const outfits=[family[0].set,family[4].set].map(set=>{
     const keep=isRewardSet(set)
     const note=keep?(on?c.worn:earned?c.earned:reward):c.preview
     return <View key={set}>
      <View onLayout={e=>measure(keep?2:3,e.nativeEvent.layout.height)} style={{...spread,minHeight:line,paddingHorizontal:3,gap:4}}>
       <T verbatim title color={ivory} size={short||w<370?15:18} style={{flexShrink:1,textAlign:'left'}}>{c[set]}</T>
       <View style={{...row,flexShrink:1,gap:5}}>
         {keep&&!earned&&<Lock/>}
         {!(keep&&showGoal)&&<T verbatim color={keep&&earned?mint:slate} size={15} style={{flexShrink:1,textAlign:'right'}}>{note}</T>}
       </View>
      </View>
      <View style={{...row,gap}}>
       {family.filter(x=>x.set===set).map(x=>{
        const active=x.id===look.id,wearing=x.id===worn
        return <Tap feedback="inventory" quiet={active} testID={'petal-'+x.index} key={x.id} verbatim selected={active}
          label={[x.name[locale],c[x.role],x.companion[locale],wearing?c.worn:keep&&earned?c.earned:note].join(', ')}
          onPress={()=>pick(x)} style={{height:tile,flex:1,...center,borderRadius:13}}>
         <View pointerEvents="none" style={{...center,height:tile}}>
          <View style={{...fill,borderRadius:13,backgroundColor:active?selectedBlue:keep?blue:'#1C304E',
            borderWidth:active?2:1,borderColor:active?mint:edge}}/>
          <Pic name={x.art} size={tile*.93}/>
          {wearing&&<Pic name="icons/crown" size={Math.max(20,tile*.32)} style={{position:'absolute',right:1,top:1}}/>}
         </View>
        </Tap>
       })}
      </View>
     </View>
    })
 const footer=<View onLayout={e=>measure(4,e.nativeEvent.layout.height)} style={{...center,minHeight:foot,paddingHorizontal:inset,flexDirection:showGoal?'row':'column'}}>
   {showGoal&&<T verbatim testID="wardrobe-goal" color={slate} size={15} style={{flex:1,lineHeight:20,marginHorizontal:3}}>{reward}</T>}
   {wearable?<CTA feedback="close" quiet={!on} testID="petal-equip" size={short?19:22} style={{width:'100%',minHeight:tight?44:short?54:64}}
    label={on?c.done:c.wear} accessibilityLabel={on?c.worn+'. '+c.done:c.wear+', '+look.name[locale]}
    onPress={()=>{if(on)back();else if(wearable)equip(look.id)}}/>:
    <Tap feedback="close" testID="petal-return" verbatim label={c.close} onPress={back} face="slate"
     style={{width:showGoal?92:'100%',minHeight:tight?44:short?49:56}}><T verbatim size={showGoal?15:17} color={ivory}>{close}</T></Tap>}
  </View>
 if(wide)return <View testID="petal-wardrobe" style={{flex:1,flexDirection:'row',backgroundColor:navy}}>
  <View style={{width:panel}}>
   {heading}
   <Stage {...{started,look,mode,height,locale,pick,panel}} play={cheer}/>
   {actions}
  </View>
  <View style={{flex:1,backgroundColor:navy}}>
   {tabs}
   <ScrollView bounces={false} contentContainerStyle={{paddingHorizontal:inset,flexGrow:1,justifyContent:'space-around'}}>
    {outfits}
   </ScrollView>
   {footer}
  </View>
 </View>
 return <View testID="petal-wardrobe" style={{flex:1,backgroundColor:navy}}>
  {heading}
  {tabs}
  <ScrollView contentContainerStyle={{paddingBottom:gap}} bounces={false}>
   {compact&&<View style={{...center,height:24,backgroundColor:navy}}>
     <T size={15} color={mint} testID="wardrobe-realm">{sets[collection].title}</T>
   </View>}
   <Stage {...{started,look,mode,height,locale,pick}} play={cheer}/>
   <View style={{paddingHorizontal:inset}}>
    {actions}
    {outfits}
   </View>
  </ScrollView>
  {footer}
 </View>
}
