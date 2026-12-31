import React,{useState} from 'react'
import {ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Save} from '../packages/game-core/progress'
import {canEquipPetal,petalLook,petalLooks,type PetalLook} from '../packages/game-core/petalLooks'
import {Back,navy} from './Chrome'
import {Frame,useTimeline} from './Motion'
import {art} from './art'
import {T,Pic,Tap,CTA,row,center,spread,fill,white,gold,ink,useScreen} from './ui'

type Props = {save:Save,initial?:number,earned:boolean,equipped?:string,equip:(id:string)=>void,back:()=>void}
const copy={
 en:{keepers:'Canal Keepers',festival:'Festival of Lights',reward:'Repair the bridge',earned:'Earned',preview:'Preview only',
   cheer:'Cheer',compare:'Compare',pet:'Buddy',solo:'Solo',hero:'Hero',rest:'Rest',wear:'Wear outfit',worn:'Equipped',
   close:'Close wardrobe',done:'Done',knight:'Knight',mage:'Mage',rogue:'Rogue',barbarian:'Barbarian'},
 bs:{keepers:'Čuvari kanala',festival:'Festival svjetla',reward:'Popravi most',earned:'Osvojeno',preview:'Samo proba',
   cheer:'Slavi',compare:'Uporedi',pet:'Pratilac',solo:'Jedan',hero:'Junak',rest:'Miruj',wear:'Obuci',worn:'Na junaku',
   close:'Zatvori garderobu',done:'Gotovo',knight:'Vitez',mage:'Čarobnjak',rogue:'Odmetnik',barbarian:'Barbar'},
 hr:{keepers:'Čuvari kanala',festival:'Festival svjetla',reward:'Popravi most',earned:'Osvojeno',preview:'Samo proba',
   cheer:'Slavi',compare:'Usporedi',pet:'Pratitelj',solo:'Jedan',hero:'Junak',rest:'Miruj',wear:'Odjeni',worn:'Na junaku',
   close:'Zatvori ormar',done:'Gotovo',knight:'Vitez',mage:'Čarobnjak',rogue:'Odmetnik',barbarian:'Barbar'},
 sr:{keepers:'Чувари канала',festival:'Фестивал светла',reward:'Поправи мост',earned:'Освојено',preview:'Само проба',
   cheer:'Слави',compare:'Упореди',pet:'Пратилац',solo:'Један',hero:'Јунак',rest:'Мируј',wear:'Обуци',worn:'На јунаку',
   close:'Затвори гардеробу',done:'Готово',knight:'Витез',mage:'Чаробњак',rogue:'Одметник',barbarian:'Варвар'},
}
const pale='#BBE7FF'
type ViewMode='solo'|'pair'|'pet'

// Replay restarts the pose only. Keep the backdrop and comparison controls mounted.
function Pose({look,size,play}:{look:PetalLook,size:number,play:boolean}){
 const {calm,reduced}=useScreen(),still=calm||reduced
 const t=useTimeline(1670,play&&!still,false,30)
 const pose=!play?-1:still?6:t>=1?-1:Math.floor(t*12)
 return pose>=0&&art[look.cheer]?<Frame name={look.cheer} index={pose} size={size}/>:<Pic name={look.art} size={size}/>
}

function Stage({look,mode,height,play,locale,pick}:{
  look:PetalLook,mode:ViewMode,height:number,play:number,locale:Save['locale'],pick:(x:PetalLook)=>void
}){
 const {w,large}=useScreen()
 const paired=mode==='pair',pet=mode==='pet'
 const span=paired?w/2:w
 const labelHeight=paired?(large?48:42):0
 const size=Math.floor(Math.min(span*.98,(height-labelHeight)*.89))
 const deck=size*1.01
 const left=petalLooks[look.index%4]
 const roster=paired?[left,petalLooks[left.index+4]]:[look]
 return <View style={{...row,height,overflow:'hidden'}}>
  {roster.map(x=>{
   const day=x.set==='keepers',selected=x.id===look.id
   const scene=<View pointerEvents="none" style={{...center,width:span,height,overflow:'hidden'}}>
    <Pic name={day?'crossing/canal':'crossing/dusk'} size={span} fit="cover"
      style={{position:'absolute',height:Math.max(span*.68,height)*1.19,top:0}}/>
    <LinearGradient colors={[navy+'9A',day?'#A6F3FF49':'#40366557','#00204811',navy]}
       locations={[0,.3,.72,1]} style={fill}/>
    <View style={{...center,height:height-labelHeight,width:span}}>
     <View style={{...center,width:size,height:size,marginBottom:size*.101}}>
      <Pic name="petalreach/plinth" size={deck} style={{position:'absolute',height:deck*.375,top:size*.776}}/>
      {pet?<Pic name={x.pet} size={size*.86} style={{marginTop:size*.14}}/>:
       <Pose key={play} look={x} size={size} play={play>0}/>}
     </View>
    </View>
    {paired&&<View style={{...center,width:span,height:labelHeight,backgroundColor:navy,paddingHorizontal:3}}>
     <T verbatim title size={15} color={selected?gold:white}>{x.name[locale]}</T>
    </View>}
   </View>
   return paired?<Tap key={x.id} verbatim label={x.name[locale]} selected={selected} testID={'petal-pair-'+x.index}
              style={{width:span,height}} onPress={()=>pick(x)}>{scene}</Tap>:<View key={x.id}>{scene}</View>
  })}
 </View>
}

export function PetalWardrobe({save,initial,earned,equipped,equip,back}:Props){
 const {w,h,large,calm,reduced}=useScreen()
 const locale=save.locale,c=copy[locale],short=h<700
 const reward=save.bridge?.last?({en:'Open the market',bs:'Otvori pijacu',hr:'Otvori tržnicu',sr:'Отвори пијацу'}[locale]):c.reward
 const worn=earned&&petalLook(equipped)?.set==='keepers'?equipped:undefined
 const [look,show]=useState(()=>(initial==null?undefined:petalLooks[initial])??petalLook(worn)??petalLooks.find(x=>x.role===save.role)??petalLooks[0])
 const [mode,view]=useState<ViewMode>('solo')
 const [cheer,play]=useState(0)
 const compare=mode==='pair',pet=mode==='pet'
 const on=look.id===worn,wearable=canEquipPetal(look.id,earned)
 const inset=short?9:14,gap=short?4:8
 const tile=Math.min((w-2*inset-3*gap)/4,short?59:Math.floor(h*.104),105)
 const head=short?56:66,foot=short?62:78,tools=short?46:54
 const line=short?26:34
 const height=Math.max(184,h-head-foot-tools-2*(tile+line)-gap*3)
 const subtitle=pet?look.name[locale]:w<(large?390:335)?c[look.role]:c[look.role]+' · '+look.companion[locale]
 const staticPose=(calm||reduced)&&cheer>0
 const setView=(next:ViewMode)=>{view(next);play(0)}
 const pick=(x:PetalLook)=>{show(x);play(0)}
 function tool(id:string,title:string,active:boolean|undefined,run:()=>void){
  return <Tap key={id} testID={'petal-'+id} label={title} verbatim selected={active} onPress={run}
    face={active?'gold':'blue'} style={{flex:1,minHeight:tools,paddingHorizontal:5}}>
    <T verbatim title size={short||w<370?15:17} color={active?ink:white}>{title}</T>
   </Tap>
 }
 return <View testID="petal-wardrobe" style={{flex:1,backgroundColor:navy}}>
  <View style={{...row,minHeight:head,paddingHorizontal:5}}>
   <Back testID="petal-back" onPress={back}/>
   <View style={{flex:1,...center}} accessibilityLiveRegion="polite">
    <T title verbatim testID="petal-title" size={short||w<370?18:23} color={white}>{pet?look.companion[locale]:look.name[locale]}</T>
    <T verbatim size={15} color={gold}>{subtitle}</T>
   </View>
   <Pic name={pet?look.art:look.pet} size={44}/>
  </View>
  <ScrollView contentContainerStyle={{paddingBottom:gap}} bounces={false}>
   <Stage {...{look,mode,height,locale,pick}} play={cheer}/>
   <View style={{paddingHorizontal:inset}}>
    <View style={{...row,gap,marginVertical:gap}}>
     {tool('compare',compare?c.solo:c.compare,compare,()=>setView(compare?'solo':'pair'))}
     {tool('cheer',staticPose?c.rest:c.cheer,(calm||reduced)?staticPose:undefined,()=>{
       if(pet)view('solo')
       play(n=>staticPose?0:n+1)
     })}
     {tool('companion',pet?c.hero:c.pet,pet,()=>setView(pet?'solo':'pet'))}
    </View>
    {(['keepers','festival'] as const).map(set=>{
     const keep=set==='keepers'
     const note=keep?(on?c.worn:earned?c.earned:reward):c.preview
     return <View key={set}>
      <View style={{...spread,minHeight:line,paddingHorizontal:3,gap:4}}>
       <T verbatim title color={white} size={short||w<370?15:18} style={{flexShrink:1,textAlign:'left'}}>{c[set]}</T>
       <T verbatim color={keep&&earned?'#8CEFC9':pale} size={15} style={{flexShrink:1,textAlign:'right'}}>{note}</T>
      </View>
      <View style={{...row,gap}}>
       {petalLooks.filter(x=>x.set===set).map(x=>{
        const active=x.id===look.id,wearing=x.id===worn
        return <Tap testID={'petal-'+x.index} key={x.id} verbatim selected={active}
          label={[x.name[locale],c[x.role],x.companion[locale],wearing?c.worn:keep&&earned?c.earned:note].join(', ')}
          onPress={()=>pick(x)} style={{height:tile,flex:1,...center}}>
         <View style={{...center,height:tile}}>
          <View style={fill}><Pic name={active?'controls/tile-gold':'controls/tile-ivory'}
            size={tile} fit="stretch" style={{width:'100%'}}/></View>
          <Pic name={x.art} size={tile*.87} style={{marginBottom:tile*.051}}/>
          {wearing&&<Pic name="icons/crown" size={tile*.36} style={{position:'absolute',right:0,top:0}}/>}
         </View>
        </Tap>
       })}
      </View>
     </View>
    })}
   </View>
  </ScrollView>
  <View style={{...center,minHeight:foot,paddingHorizontal:inset}}>
   {wearable?<CTA testID="petal-equip" size={short?19:22} style={{width:'100%',minHeight:short?54:64}}
    label={on?c.done:c.wear} accessibilityLabel={on?c.worn+'. '+c.done:c.wear+', '+look.name[locale]}
    onPress={()=>{if(on)back();else if(canEquipPetal(look.id,earned))equip(look.id)}}/>:
    <Tap testID="petal-return" verbatim label={c.close} onPress={back} face="slate"
     style={{width:'100%',minHeight:short?49:56}}><T verbatim title size={18} color={white}>{c.close}</T></Tap>}
  </View>
 </View>
}
