import {wornKeeper} from '../packages/game-core/expedition'
import React,{useState} from 'react'
import {ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {roles,type Role,type Save} from '../packages/game-core/progress'
import {outfitAsset} from '../packages/game-core/monthly'
import {realms} from './Realms'
import {Frame,useTimeline} from './Motion'
import type {Hub} from './Lodge'
import {ArrowFace,CTA,IconFace,Pic,T,Tap,center,fill,row,spread,useScreen,white} from './ui'
import {translate} from './words'
import {track} from './analytics'

type Capital='sun'|'moon'
type Props=Hub&{
 initial?:{role:Role,capital:Capital}
 bundle:{price?:string,total?:string,saving?:string,owned:boolean,partial:boolean,signed:boolean}
 preview:(role:Role,capital:Capital)=>void
}
const capitals=['sun','moon'] as const
const heroes={knight:'Ivory Seraph',mage:'Star Keeper',rogue:'Aurora Veil',barbarian:'Rose Sun'}
const palaces={sun:'Sun Throne',moon:'Moon Sanctuary'}
const colours={knight:'#4277BD',mage:'#604DD8',rogue:'#0D968F',barbarian:'#DC4A66',sun:'#CD6420',moon:'#4947B7'}
const pieces=[
 ...roles.map(role=>({id:'divine-'+role,name:heroes[role],type:role[0].toUpperCase()+role.slice(1),art:'divine/'+role})),
 ...capitals.map(capital=>({id:'capital-'+capital,name:palaces[capital],type:'Capital',art:'celestial/'+capital}))
]
const copy={
 en:{
  title:'Celestial Dominion',includes:'4 outfits · 2 capitals',cosmetic:'Cosmetic only. No score or defence boost.',
  sun:'Sun',moon:'Moon',pause:'Pause animations',resume:'Play animations',map:'Try on my island',compare:'Compare all 6',fit:'Try them together',
  yours:'Equipped',pick:'Your selection',each:'Bought separately',saving:'You save',view:'View set',review:'Review set',
  unknown:'Price unavailable',kept:'Owned',checking:'Checking',open:'View',partial:'Complete set unavailable. Choose a missing piece.',
  equip:'Equip both',equipped:'Both equipped',sync:'Waiting for ownership confirmation'
 },
 bs:{
  title:'Nebesko carstvo',includes:'4 odijela · 2 prijestolnice',cosmetic:'Samo izgled. Bodovi i odbrana ostaju isti.',
  sun:'Sunce',moon:'Mjesec',pause:'Zaustavi animacije',resume:'Pokreni animacije',map:'Isprobaj na otoku',compare:'Uporedi (6)',fit:'Isprobaj zajedno',
  yours:'Na otoku',pick:'Tvoj izbor',each:'Pojedinačno',saving:'Ušteda',view:'Vidi komplet',review:'Komplet',
  unknown:'Cijena nije dostupna',kept:'Imaš',checking:'Provjera',open:'Pogledaj',partial:'Komplet nije dostupan. Odaberi dio koji ti nedostaje.',
  equip:'Primijeni oboje',equipped:'Oboje je primijenjeno',sync:'Čeka se potvrda vlasništva'
 },
 hr:{
  title:'Nebesko kraljevstvo',includes:'4 odijela · 2 prijestolnice',cosmetic:'Samo izgled. Bodovi i obrana ostaju isti.',
  sun:'Sunce',moon:'Mjesec',pause:'Zaustavi animacije',resume:'Pokreni animacije',map:'Isprobaj na otoku',compare:'Usporedi (6)',fit:'Isprobaj zajedno',
  yours:'Na otoku',pick:'Tvoj odabir',each:'Pojedinačno',saving:'Ušteda',view:'Vidi komplet',review:'Komplet',
  unknown:'Cijena nije dostupna',kept:'Imaš',checking:'Provjera',open:'Pogledaj',partial:'Komplet nije dostupan. Odaberi dio koji ti nedostaje.',
  equip:'Primijeni oboje',equipped:'Oboje je primijenjeno',sync:'Čeka se potvrda vlasništva'
 },
 sr:{
  title:'Небеско царство',includes:'4 одела · 2 престонице',cosmetic:'Само изглед. Бодови и одбрана остају исти.',
  sun:'Сунце',moon:'Месец',pause:'Заустави анимације',resume:'Покрени анимације',map:'Испробај на острву',compare:'Упореди (6)',fit:'Испробај заједно',
  yours:'На острву',pick:'Твој избор',each:'Појединачно',saving:'Уштеда',view:'Види комплет',review:'Комплет',
  unknown:'Цена није доступна',kept:'Имаш',checking:'Провера',open:'Погледај',partial:'Комплет није доступан. Изабери део који ти недостаје.',
  equip:'Примени оба',equipped:'Оба су примењена',sync:'Чека се потврда власништва'
 }
}
const night='#081933',ice='#C2E1FD',honey='#FFE38B',mint='#85FCE3'

// Keep both sprite sheets on the same clock without redrawing the controls.
function Pair({hero,land,size,moving,stack=false}:{hero:string,land:string,size:number,moving:boolean,stack?:boolean}){
 const t=useTimeline(1600,moving,true,10)
 const index=Math.floor(t*16)%16
 const sprite=(art:string,side:number)=>moving?<Frame name={art+'-loop'} rows={4} index={index} size={side}/>:<Pic name={art} size={side}/>
 const castle=stack?.76:.5,figure=stack?.61:.57
 return <View pointerEvents="none" style={{width:size,height:size*(stack?.86:.62)}}>
  <View testID="dominion-capital-art" style={{position:'absolute',right:0,top:0}}>{sprite(land,size*castle)}</View>
  <Pic name="icons/dais" size={size*(stack?.35:.4)} style={{position:'absolute',left:size*(stack?.105:.075),bottom:0,height:size*(stack?.15:.2)}}/>
  <View testID="dominion-hero-art" style={{position:'absolute',left:stack?-size*.025:0,bottom:size*.055}}>{sprite(hero,size*figure)}</View>
 </View>
}

type Choice={role:Role,capital:Capital}
function Stage({role,capital,select,moving,save}:{select:(pair:Choice)=>void,moving:boolean,save:Save}&Choice){
 const {w,h,large}=useScreen(),locale=save.locale,c=copy[locale]
 const short=h<700,button=short?44:Math.min(72,Math.floor(w*.153))
 const sky=capital==='sun'?'emberfall':'frostveil'
 const pairSize=Math.floor(Math.min(w-button-17,h*(short?.384:.42),482))
 const chip=(option:Role|Capital,active:boolean,art:string,title:string,action:()=>void)=>{
  const wide=option==='sun'||option==='moon'
  return <Tap key={option} label={title} feedback="inventory" quiet={active} testID={'dominion-'+option} selected={active} onPress={action}
    style={wide?{flex:1}:{width:button,height:button}}>
   <LinearGradient colors={active?['#FFFAAF','#FFC121','#AE5203']:['#88AED4','#325177','#132542']}
    style={{borderRadius:wide?16:button/2,padding:active?3:1.5,flex:1,minHeight:button,...center}}>
    <LinearGradient colors={[colours[option],'#102445']} style={{...row,width:'100%',height:button-(active?6:3),borderRadius:wide?14:button/2,overflow:'hidden',gap:3}}>
     <Pic name={art} size={wide?button*.92:button*.98}/>
     {wide&&<T title verbatim color={white} size={16} style={{flexShrink:1}}>{c[option]}</T>}
    </LinearGradient>
   </LinearGradient>
   {active&&<Pic name="icons/crown" size={Math.min(23,button*.38)} style={{position:'absolute',right:wide?5:-3,bottom:wide?3:-1}}/>}
  </Tap>
 }
 const portraits=roles.map(r=>chip(r,r===role,'divine/'+r,translate(locale,r[0].toUpperCase()+r.slice(1))+', '+translate(locale,heroes[r]),()=>select({role:r,capital})))
 const castles=capitals.map(k=>chip(k,k===capital,'celestial/'+k,translate(locale,palaces[k]),()=>select({role,capital:k})))
 const stageH=Math.ceil(Math.max(pairSize*.86,button*4+12))
 return <View>
  <View testID="dominion-stage" style={{...center,height:stageH,overflow:'hidden'}}>
   <Pic name={'realm/sky/'+sky} size={w} style={{position:'absolute',height:w*2532/1170,top:stageH*.42-w*.397}}/>
   <LinearGradient colors={[night,'#10143A33','#19255D16',night]} locations={[0,.23,.64,1]} style={fill}/>
   <View style={{marginLeft:button+8}}>
    <Pair hero={'divine/'+role} land={'celestial/'+capital} size={pairSize} moving={moving} stack/>
   </View>
   <View style={{position:'absolute',left:7,gap:4}}>{portraits}</View>
  </View>
  <View accessibilityLiveRegion="polite" style={{...center,minHeight:short?(large?48:42):55,paddingHorizontal:10,paddingVertical:short?2:9}}>
   {!short&&<T title size={15} color={honey} style={{letterSpacing:1.2,textTransform:'uppercase'}}>{role[0].toUpperCase()+role.slice(1)}</T>}
   <T verbatim title color={white} testID="dominion-selection" size={short?16:large?19:21}>{translate(locale,heroes[role])} · {translate(locale,palaces[capital])}</T>
  </View>
  <View style={{...row,gap:8,paddingHorizontal:12}}>
   {castles}
  </View>
 </View>
}

function Compare({save,go,role,capital,pending}:{save:Save,go:Hub['go'],pending:boolean}&Choice){
 const {w,h}=useScreen(),c=copy[save.locale]
 const land=save.landmark==='sun'||save.landmark==='moon'?'celestial/'+save.landmark:'realm/'+(realms[save.world]?.page??0)*8
 const size=Math.min((w-28)/2,h*.235)
 return <View style={{paddingHorizontal:12,gap:8}} testID="dominion-list">
  <View style={{...row,gap:3,alignItems:'flex-start'}}>
   {[false,true].map(offered=><View key={String(offered)} style={{...center,flex:1,gap:6}}>
    <Pair hero={offered?'divine/'+role:(wornKeeper(save)?.art??outfitAsset(save.role,save.skin))} land={offered?'celestial/'+capital:land} size={size} moving={false}/>
    <T title verbatim color={offered?honey:ice} size={17}>{offered?c.pick:c.yours}</T>
   </View>)}
  </View>
  <T verbatim size={15} color={ice}>{c.cosmetic}</T>
  {pieces.map(p=>{
   const have=save.owned.includes(p.id),name=translate(save.locale,p.name),type=translate(save.locale,p.type)
   const chosen=p.id==='divine-'+role||p.id==='capital-'+capital
   const content=<View style={{...spread,minHeight:56,gap:7,borderTopWidth:1,borderColor:'#35547A',paddingVertical:4}}>
    <View>
     <Pic name={p.art} size={48}/>
     {chosen&&<Pic name="icons/crown" size={17} style={{position:'absolute',right:0,bottom:0}}/>}
    </View>
    <View style={{flex:1}}>
     <T verbatim title color={white} size={18} style={{textAlign:'left'}}>{name}</T>
     <T verbatim color={ice} size={15} style={{textAlign:'left'}}>{type}</T>
    </View>
    <T verbatim title size={15} color={have?mint:honey}>{have?c.kept:pending?c.checking:c.open}</T>
    {!have&&!pending&&<Pic name="icons/back" size={19} style={{transform:[{rotate:'180deg'}]}}/>}
   </View>
   if(have||pending)return <View key={p.id} testID={(have?'dominion-owned-':'dominion-pending-')+p.id}>{content}</View>
   return <Tap key={p.id} label={[c.open,name,type].join(', ')} feedback="shop" testID={'dominion-piece-'+p.id} onPress={()=>go('Shop/'+p.id)}>{content}</Tap>
  })}
 </View>
}

export function Dominion({save,go,set,bundle,preview,initial}:Props){
 const {w,h,large,reduced,calm}=useScreen(),c=copy[save.locale],small=h<700
 const [{role,capital},select]=useState<Choice>(()=>initial??{role:save.role,capital:save.landmark==='moon'?'moon':'sun'})
 const [paused,pause]=useState(false),[comparing,compare]=useState(false)
 const staticView=calm||reduced
 const ownedCount=pieces.filter(p=>save.owned.includes(p.id)).length
 const complete=bundle.owned||save.owned.includes('dominion')||ownedCount===pieces.length
 const pending=complete&&ownedCount<pieces.length
 const partial=!complete&&(bundle.partial||ownedCount>0)
 const confirmed=()=>save.owned.includes('divine-'+role)&&save.owned.includes('capital-'+capital)
 const equipped=confirmed()&&save.role===role&&save.skin===4&&save.landmark===capital
 const price=bundle.price?.trim()||undefined
 const total=bundle.total?.trim()||undefined
 const saving=price&&total?bundle.saving?.trim():undefined
 const move=paused?c.resume:c.pause
 const toggle=comparing?c.fit:c.compare
 const primary=complete?equipped?c.equipped:c.equip:bundle.signed&&price?c.review:c.view
 const action=()=>{
  if(complete){
   if(confirmed()&&!equipped){
    set({role,skin:4,landmark:capital,chosen:true})
    track('cosmetic_equipped',{product:'dominion'})
   }
  }else if(!partial)go('Shop/dominion')
 }
 return <View testID="dominion" style={{flex:1,backgroundColor:night}}>
  <View style={{...spread,paddingHorizontal:7,gap:5,paddingVertical:small?3:7}}>
   <Tap feedback="back" testID="dominion-back" label="Back" style={{...center,width:44}} onPress={()=>go('Shop/featured')}><ArrowFace/></Tap>
   <T verbatim title color={white} size={Math.min(w/(large&&save.locale==='hr'?18:13),small?21:26)} style={{flex:1}}>{c.title}</T>
   {comparing?<View style={{width:44}}/>:<Tap feedback="toggle" testID="dominion-motion" disabled={staticView} label={staticView?'Reduced motion':move} style={{...center,width:44}} onPress={()=>pause(p=>!p)}>
    <IconFace size={39}>
     {paused||staticView?<Pic name="icons/play" size={25}/>:<View style={{...row,gap:4}}>{[1,2].map(i=><View key={i} style={{backgroundColor:honey,height:15,width:4,borderRadius:1}}/>)}</View>}
    </IconFace>
   </Tap>}
  </View>
  <ScrollView key={String(comparing)} testID="dominion-scroll" contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',paddingBottom:small?5:14,gap:small?5:15}}>
   {comparing?<Compare save={save} go={go} role={role} capital={capital} pending={pending}/>:<Stage save={save} role={role} capital={capital} select={select} moving={!staticView&&!paused}/>}
   <View style={{paddingHorizontal:13,gap:small?4:14}}>
    {!comparing&&<CTA testID="dominion-preview" icon="icons/map" label={c.map} size={small?18:22} onPress={()=>preview(role,capital)}/>}
    <View style={{gap:small?2:5,paddingTop:small?1:4}}>
     <T verbatim color={white} title size={small?16:18}>{c.includes}</T>
     <View testID="dominion-quote" accessibilityLiveRegion="polite">
      {complete?<T verbatim size={15} color={mint}>{pending?c.sync:c.kept}</T>:partial?
       <T verbatim size={15} color={honey}>{c.partial}</T>:<>
        <View style={{...row,columnGap:12,rowGap:1,flexWrap:'wrap'}}>
         {total&&<T verbatim size={15} color={ice}>{c.each} · {total}</T>}
         {saving&&<T verbatim size={15} color={mint}>{c.saving} {saving}</T>}
        </View>
        {!price&&<T verbatim size={15} color={ice}>{c.unknown}</T>}
       </>}
     </View>
     {!comparing&&h>=795&&<T verbatim size={15} color={ice} style={{marginTop:6}}>{c.cosmetic}</T>}
    </View>
   </View>
  </ScrollView>
  <View style={{...row,alignItems:'stretch',borderTopColor:'#23446D',borderTopWidth:1,backgroundColor:'#0C203E',paddingHorizontal:10,paddingVertical:small?5:11,gap:7}}>
   <Tap face="slate" label={toggle} feedback="toggle" testID="dominion-compare" onPress={()=>compare(v=>!v)} style={{flex:1,justifyContent:'center'}}>
    <View style={{...center,minHeight:small?51:56,padding:6}}>
     <T verbatim color={white} size={small?15:16} title>{toggle}</T>
    </View>
   </Tap>
   {!partial&&<Tap face="blue" feedback={complete?'equip':'review'} testID={complete?'dominion-equip':'dominion-bundle'} label={primary+(!complete&&price?' · '+price:'')} disabled={complete&&(!confirmed()||equipped)} onPress={action} style={{flex:1.14,justifyContent:'center'}}>
    <View style={{...center,minHeight:small?54:58,paddingTop:6,paddingBottom:9,paddingHorizontal:6}}>
     <T title verbatim color={white} size={small?15:16}>{primary}</T>
     {!complete&&price&&<T title verbatim color={honey} size={small?16:17}>{price}</T>}
    </View>
   </Tap>}
  </View>
 </View>
}
