import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Animated,Image,Modal,Platform,Pressable,ScrollView,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {topMark,topName,topScope,topTurns,topValue,type TopMoves,type TopRound,type TopSide,type TopTurn} from '../packages/game-core/top'
import {topInsight} from '../packages/game-core/topInsight'
import {useRoundCues} from './roundCues'
import type {Locale} from '../packages/game-core/common'
import type {PlayProps} from './play'
import {ArrowFace,CTA,IconFace,Pic,T,Tap,center,fill,gold,ink,row,spread,useScreen,white} from './ui'

type Props=PlayProps<TopRound,TopMoves>
const navy='#101E39',mint='#66E4CE',ivory='#FFF9EB',slate='#BDD1E9'
const sides=[0,1] as const
const words={
 en:{
   title:'Top That',back:'Back',area:'Which state is bigger?',mass:'Which element is heavier?',
   birth:'Who was born first?',views:'Which page got more views?',
   tip:'Pick one. The winner stays.',gap:'Gap',right:'Correct',wrong:'Missed',next:'Next pair',result:'See result',
   info:'How to play',close:'Got it',target:'Beat',
   rules:'Pick the winner for 10 points. It stays on the scale and the next pair is closer. The first miss ends your run. Get all ten for 100 points.',
   pages:'Visits to the country articles, counted in UTC. Search queries are not measured.'
 },
 bs:{
   title:'Nadmaši ovo',back:'Nazad',area:'Koja država je veća?',mass:'Koji element je teži?',
   birth:'Ko je ranije rođen?',views:'Koji članak ima više pregleda?',
   tip:'Izaberi. Pobjednik ostaje.',gap:'Razlika',right:'Tačno',wrong:'Promašaj',next:'Sljedeći par',result:'Rezultat',
   info:'Kako igrati',close:'Jasno',target:'Premaši',
   rules:'Pogodi za 10 bodova. Pobjednik ostaje na vagi, a razlika se smanjuje. Prva greška završava igru. Deset pogodaka donosi 100 bodova.',
   pages:'Broj pregleda članaka o državama po UTC vremenu. Pretrage se ne računaju.'
 },
 hr:{
   title:'Nadmaši ovo',back:'Natrag',area:'Koja je država veća?',mass:'Koji je element teži?',
   birth:'Tko je ranije rođen?',views:'Koji članak ima više pregleda?',
   tip:'Odaberi. Pobjednik ostaje.',gap:'Razlika',right:'Točno',wrong:'Promašaj',next:'Sljedeći par',result:'Rezultat',
   info:'Kako igrati',close:'Jasno',target:'Premaši',
   rules:'Pogodi za 10 bodova. Pobjednik ostaje na vagi, a razlika se smanjuje. Prva pogreška završava igru. Deset pogodaka donosi 100 bodova.',
   pages:'Broj pregleda članaka o državama po UTC vremenu. Pretrage se ne računaju.'
 },
 sr:{
   title:'Надмаши ово',back:'Назад',area:'Која држава је већа?',mass:'Који елемент је тежи?',
   birth:'Ко је раније рођен?',views:'Који чланак има више прегледа?',
   tip:'Изабери. Победник остаје.',gap:'Разлика',right:'Тачно',wrong:'Промашај',next:'Следећи пар',result:'Резултат',
   info:'Како играти',close:'Јасно',target:'Премаши',
   rules:'Погоди за 10 бодова. Победник остаје на ваги, а разлика се смањује. Прва грешка завршава игру. Десет погодака доноси 100 бодова.',
   pages:'Број прегледа чланака о државама по УТЦ времену. Претраге се не рачунају.'
 }
}
const sources={
 area:'U.S. Census Bureau · Wikidata',
 mass:'CIAAW · Wikidata',
 birth:'Wikidata · PresidentsUSA',
 views:'Wikimedia Pageviews · Wikidata'
}

function About({round,close}:{round:TopRound,close:()=>void}){
 const {locale,kind}=round
 const {h}=useScreen(),copy=words[locale]
 return <Modal transparent visible onRequestClose={close} animationType="none">
   <View style={{...center,flex:1,backgroundColor:'#020A1CD9',padding:16}}>
     <View style={{maxWidth:410,width:'100%',maxHeight:h-40,backgroundColor:navy,borderRadius:27,borderColor:'#FFDB83',borderWidth:2,padding:16}}>
       <ScrollView contentContainerStyle={{...center,gap:12,paddingBottom:16}}>
         <Pic name="games/scales" size={Math.min(140,h*.16)}/>
         <T title size={26} color={gold}>{copy.info}</T>
         <T color={white}>{copy.rules}</T>
         <T size={16} title color={gold}>{topScope[kind][locale]}</T>
         {kind==='views'&&<T size={16} color={white}>{copy.pages}</T>}
         <T size={15} color="#C6E5FF">{sources[kind]}</T>
       </ScrollView>
       <CTA testID="top-close" label={copy.close} onPress={close}/>
     </View>
   </View>
 </Modal>
}

const bowls=[require('../assets/top/left.webp'),require('../assets/top/right.webp')]
const native=Platform.OS!=='web'
function Balance({size,locale,turn,reveal,tilt,choose}:{
 size:number,locale:Locale,turn:TopTurn,reveal:boolean,tilt:number,choose:(s:TopSide)=>void
}){
 const {calm,reduced}=useScreen()
 const angle=useRef(new Animated.Value(0)).current
 const target=reveal?(turn.winner===0?-tilt:tilt):0
 useEffect(()=>{
   if(calm||reduced){angle.setValue(target);return}
   const swing=Animated.spring(angle,{toValue:target,mass:1,damping:target?13:19,stiffness:target?207:276,
     restSpeedThreshold:.1,restDisplacementThreshold:.03,useNativeDriver:native})
   swing.start()
   return ()=>swing.stop()
 },[angle,target,reduced,calm])
 const rotate=angle.interpolate({inputRange:[-15,15],outputRange:['-15deg','15deg']})
 const hang=angle.interpolate({inputRange:[-15,15],outputRange:['15deg','-15deg']})
 // The four registered render passes share an orthographic frame of 5.12 units.
 // Nest the pans on their hanger pins. Counter-rotate to keep the chains plumb.
 const u=size/5.12,pivot=1.384*u,pin=.112*u
 const plane={width:size,height:size,position:'absolute' as const}
 return <View style={{width:size,height:size}}>
   <Pic name="icons/dais" size={size*.81} style={{position:'absolute',left:size*.095,top:size*.7,height:size*.456}}/>
   <Image accessible={false} fadeDuration={0} source={require('../assets/top/base.webp')} style={plane}/>
   <Animated.View testID="top-beam" style={{...plane,top:-pivot,transform:[{rotate}]}}>
     <Image accessible={false} fadeDuration={0} source={require('../assets/top/arm.webp')} style={{...plane,top:pivot}}/>
     {sides.map(s=>{
       const dx=(s===0?-1:1)*1.602*u
       const symbol=topMark(turn.pair[s],locale)
       const y=pivot-pin+.155*u
       const won=reveal&&turn.winner===s
       // The enamel stops just inside the existing brass lip at 0.59 units.
       const radius=.59*u
       return <Animated.View key={s} pointerEvents="none" style={{...plane,left:dx,top:pin,transform:[{rotate:hang}]}}>
         <Image accessible={false} source={bowls[s]} fadeDuration={0} style={{...plane,left:-dx,top:pivot-pin}}/>
         <LinearGradient colors={won?['#B6F9E6',mint,'#2AA89E']:['#486687','#233859','#12253F']}
           start={{x:.24,y:0}} end={{x:.7,y:1}} locations={[0,.46,1]}
           style={{...center,position:'absolute',width:radius*2,height:radius*2,left:size/2-radius,top:y+size/2-radius,
             borderRadius:radius,overflow:'hidden'}}>
           <T title verbatim color={won?ink:ivory} style={{fontSize:u*(symbol.length>2?.37:.49)}}>{symbol}</T>
         </LinearGradient>
       </Animated.View>
     })}
   </Animated.View>
   {!reveal&&sides.map(s=><Pressable key={s} accessible={false} focusable={false} onPress={()=>choose(s)}
     style={{position:'absolute',top:.35*size,left:(s===0?.028:.654)*size,width:.32*size,height:.397*size}}/>)}
 </View>
}

function Play({round,exit,finish,progress,target}:Props){
 const {w,h,large}=useScreen()
 const cues=useRoundCues()
 const {locale,kind}=round,copy=words[locale]
 const [index,advance]=useState(0)
 const [picks,pick]=useState<TopSide[]>([])
 const [about,show]=useState(false)
 const lock=useRef(false)
 const revealedAt=useRef(0)
 const pending=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 React.useLayoutEffect(()=>()=>clearTimeout(pending.current),[])
 const turns=useMemo(()=>topTurns(round),[round])
 const turn=turns[index],reveal=picks.length>index
 const correct=reveal&&turn.winner===picks[index]
 const end=reveal&&(!correct||index===9)
 const points=(index+Number(correct))*10
 function choose(side:TopSide){
   if(lock.current||reveal||about)return
   lock.current=true
   revealedAt.current=Date.now()
   pick([...picks,side])
   progress?.(index+1)
   cues.verdict(side===turn.winner?(index===9?'great-hit':'good-hit'):'miss')
 }
 function next(){
   if(!lock.current||!reveal)return
   cues.next()
   lock.current=false
   // A rapid Enter can land in the same frame as the pick. Keep the
   // comparison visible for one short beat and accept a single Next.
   const proceed=()=>{if(end)finish({picks});else advance(index+1)}
   const remaining=160-Math.max(0,Date.now()-revealedAt.current)
   if(remaining>0)pending.current=setTimeout(proceed,remaining)
   else proceed()
 }
 const keyRef=useRef({choose,about,reveal,next})
 keyRef.current={choose,about,reveal,next}
 React.useLayoutEffect(()=>{
   if(Platform.OS!=='web')return
   const onKey=(e:KeyboardEvent)=>{
     if(e.repeat||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
     const tag=(e.target as HTMLElement|null)?.tagName
     if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return
     const s=keyRef.current
     if(s.about){
       if(e.key==='Escape'){e.preventDefault();show(false)}
       return
     }
     if(s.reveal&&e.key==='Enter'&&document.activeElement===document.body){e.preventDefault();s.next()}
     if(!s.reveal){
       if(e.key==='ArrowLeft'){e.preventDefault();s.choose(0)}
       else if(e.key==='ArrowRight'){e.preventDefault();s.choose(1)}
     }
   }
   window.addEventListener('keydown',onKey)
   return ()=>window.removeEventListener('keydown',onKey)
 },[])
 const split=w>=550&&h<530
 const panel=split?Math.max(344,Math.min(490,Math.round(w*.59))):w
 const stageW=split?w-panel:w
 const small=h<690,narrow=panel<365
 const margin=split?8:narrow?10:16
 const gap=small?6:10
 const cardW=(panel-2*margin-10)/2
 const cardH=split?Math.min(128,h-128):small?110:Math.max(110,Math.min(128,Math.round(h*.146)))
 const controls=cardH+62+gap+(split?4:small?9:18)
 const header=split?56:(small?148:h<766?164:181)+(large?16:0)
 const stageH=Math.max(0,h-header-(split?22:controls))
 const size=Math.max(0,Math.min(stageW-4,(stageH-(split?4:10))/1.16))
 const info=topScope[kind][locale]
 const showScope=info.length*(large?9:7.7)>w-2*margin-27?info.replace(' · ','\n'):info
 const bg=Math.max(stageW,Math.min(1.63*stageW,h*.94))
 const skyY=header+stageH*.45-bg*.395
 const fade=header+stageH*.28
 const questionSize=split?(w<650?19:22):(small||narrow)?(copy[kind].length>22?21:23):copy[kind].length>25?24:29
 const insight=reveal?topInsight(kind,turn,locale):null
 const difference=reveal||index===0?turn.gap:turns[index-1].gap
 const unit=kind==='birth'?({en:' yr',bs:' god.',hr:' god.',sr:' год.'})[locale]:''
 const diff=(topValue(kind,difference)+unit).replaceAll(' ','\u00A0')
 const gapLabel=reveal&&kind==='views'?{en:'Views',bs:'Pregledi',hr:'Pregledi',sr:'Прегледи'}[locale]:copy.gap
 const amount=reveal&&kind==='views'?'+'+diff:diff
 const splitGap=(gapLabel.length+3+amount.length)*(large?9.6:8.3)>cardW
 const gapText=gapLabel+(reveal?(splitGap?'\n':' · '):' < ')+amount
 const tip=target!==undefined?copy.target+' '+target:copy.tip
 const action=end?copy.result:copy.next
 const back=<Tap testID="top-back" label={copy.back} onPress={exit} style={{width:68,justifyContent:'center',marginLeft:-5}}><ArrowFace/></Tap>
 const score=<View style={{...center,width:68}}>
         <T verbatim size={15} color={slate} style={{lineHeight:20}}>{{en:'Score',bs:'Bodovi',hr:'Bodovi',sr:'Поени'}[locale]}</T>
         <T title testID="top-score" size={20} style={{lineHeight:24}} color={ivory}>{points}</T>
       </View>
 const meter=<View style={{...row,gap:9,height:small?21:28}}>
       <View style={{...row,flex:1,gap:4}}>
         {turns.map((t,i)=><View key={i} style={{height:8,flex:1,borderRadius:4,
           backgroundColor:i<picks.length?(picks[i]===t.winner?mint:'#FF9789'):i===index?'#FFF1BA':'#36577C'}}/>)}
       </View>
       <T title size={16} color={gold}>{(index+1)+' / 10'}</T>
     </View>
 const prompt=<T testID="top-question" title color={white} size={questionSize} lines={2} style={{fontSize:questionSize*(large?1.09:1),lineHeight:Math.round(questionSize*(large?1.26:1.15)),textShadowColor:navy,textShadowRadius:4,textShadowOffset:{width:0,height:2}}}>{copy[kind]}</T>
 return <View style={{flex:1,backgroundColor:navy,overflow:'hidden'}}>
   <View pointerEvents="none" style={{...fill,width:stageW,overflow:'hidden'}}>
     <Pic name="realm/sky/meridian" size={bg} style={{position:'absolute',height:bg*2.164,top:skyY,left:split?(stageW-bg)*.5:w*.5-bg*.31}}/>
     <LinearGradient colors={[navy,navy,'#10325F00']} locations={[0,Math.max(.04,(skyY+1)/fade),1]} style={{height:fade}}/>
     <LinearGradient colors={['#081B3400','#081B34EB',navy,navy]} locations={[0,.48,.63,1]} style={{position:'absolute',bottom:0,width:stageW,height:split?stageH*.26:controls+stageH*.41}}/>
   </View>
   {split?<View style={{...spread,height:header,paddingHorizontal:12,backgroundColor:navy}}>
     {back}
     <Tap testID="top-info" label={copy[kind]+' · '+info+' · '+copy.info} onPress={()=>show(true)}
       style={{flex:1,justifyContent:'center',alignSelf:'stretch'}}>
       <View style={{...row,gap:8}}>
         <View style={{...center,flexShrink:1}}>
           {prompt}
           <T testID="top-scope" size={15} color={slate} style={{lineHeight:21}}>{info}</T>
         </View>
         <IconFace size={30}><T title color={white} size={15}>i</T></IconFace>
       </View>
     </Tap>
     {score}
   </View>:<View style={{height:header,paddingTop:small?0:9,paddingHorizontal:margin}}>
     <View style={spread}>
       {back}
       <T title size={narrow?19:22} color={white}>{copy.title}</T>
       {score}
     </View>
     {meter}
     <View style={{...center,flex:1,paddingTop:small?2:9}}>
       {prompt}
       <Tap label={copy.info+' · '+info} testID="top-info" onPress={()=>show(true)} style={{...center,alignSelf:'stretch'}}>
         <View style={{...row,gap:7}}>
           <T testID="top-scope" size={15} color={slate} style={{flexShrink:1,lineHeight:large?20:18}}>{showScope}</T>
           <IconFace size={small?26:28}>
             <T title color={white} size={15} style={{fontSize:15,lineHeight:17}}>i</T>
           </IconFace>
         </View>
       </Tap>
     </View>
   </View>}
   <View style={{width:stageW}}>
   {split&&<View style={{paddingHorizontal:10,backgroundColor:navy,height:22}}>{meter}</View>}
   <View style={{...center,height:stageH,overflow:'hidden'}}>
     <View style={{height:size*1.14}}>
       <Balance turn={turn} tilt={insight?.tilt??0} reveal={reveal} locale={locale} size={size} choose={choose}/>
     </View>
     {insight&&<View pointerEvents="none" style={{position:'absolute',bottom:split?2:small?6:16,...center,
       backgroundColor:'#101E39FA',borderRadius:16,maxWidth:stageW-8,paddingHorizontal:10,paddingVertical:5}}>
       <T testID="top-insight" verbatim title size={split||small?15:18} color={mint}
         style={{fontSize:Math.min((split||small?15:18)*(large?1.16:1),(stageW-28)/(.59*insight.text.length))}}>{insight.text}</T>
     </View>}
   </View>
   </View>
   <View style={{height:controls,paddingHorizontal:margin,gap,
     ...(split?{position:'absolute',right:0,top:header+(h-header-controls)/2,width:panel}:null)}}>
     <View style={{...row,gap:10,alignItems:'stretch'}}>
       {sides.map(side=>{
         const fact=turn.pair[side],name=topName(fact,locale)
         // Permit a syllable break in the one 16-letter Cyrillic word on
         // narrow cards. Keep the spoken name and the Atlas unmodified.
         const display=cardW<173?name.replace('Централноафричка','Централно\u00ADафричка'):name
         const known=reveal||(index>0&&turns[index-1].winner===side)
         const won=reveal&&turn.winner===side
         const value=topValue(kind,fact.value)
         const label=name+(known?' · '+value:'')
         const size=name.length>21?16:name.length>15?18:name.length>10?20:24
         const longest=Math.max(...name.split(' ').map(n=>n.length))
         const maxName=cardH>=118?28:name.length>21?16.5:name.length>15?18:24
         const px=Math.max(15,Math.min(size*(large?1.16:1),(cardW-18)/(longest*.64),maxName))
         const valueSize=Math.min((narrow?17:20)*(large?1.16:1),(cardW-20)/(value.length*.572))
         const inner=<View style={{...center,gap:4,paddingHorizontal:6,width:'100%'}}>
           <T color={ivory} title verbatim testID={'top-name-'+side} size={px} style={{fontSize:px,lineHeight:Math.ceil(px*1.17)}}>{display}</T>
           {known&&<T verbatim color={won?mint:slate} testID={'top-value-'+side} size={valueSize} style={{fontSize:valueSize,lineHeight:Math.ceil(valueSize*1.19),letterSpacing:0}}>{value}</T>}
         </View>
         if(reveal){
           return <View key={side} style={{width:cardW,height:cardH,borderRadius:14,...center,
             backgroundColor:won?'#153E49':'#1A2D49'}}>
             {inner}
             {won&&<View style={{...fill,borderWidth:2,borderRadius:14,borderColor:mint}}/>}
           </View>
         }
         return <Tap quiet key={side} verbatim face="blue" label={label} testID={side===0?'top-left':'top-right'}
           style={{width:cardW,height:cardH}} onPress={()=>choose(side)}>
           {inner}
         </Tap>
       })}
     </View>
     {reveal?<View style={{...spread,gap:10}}>
       <View style={{flex:1,...center}} accessible accessibilityLiveRegion="polite"
         accessibilityLabel={[(correct?copy.right+' +10':copy.wrong),topName(turn.pair[turn.winner],locale),topValue(kind,turn.pair[turn.winner].value),gapText,insight?.text].join('. ')}>
         <T testID="top-feedback" verbatim title size={narrow?17:20} style={{lineHeight:23}} color={correct?'#62F6BF':'#FF9789'}>{correct?copy.right+' +10':copy.wrong}</T>
         <T verbatim testID="top-gap" size={15} color={slate} style={{lineHeight:19}}>{gapText}</T>
       </View>
       <Tap quiet face="gold" testID="top-next" label={action} onPress={next} style={{width:cardW,minHeight:58,paddingHorizontal:12}}>
         <T title verbatim color={ink} lines={1} style={{fontSize:Math.min(large?24:22,(cardW-26)/(action.length*.62))}}>{action}</T>
       </Tap>
     </View>:<View style={{...center,height:62,gap:3}}>
       <T title color={ivory} size={narrow?18:20}>{tip}</T>
       {index>0&&<T color={white} size={16}>{gapText}</T>}
     </View>}
   </View>
   {about&&<About round={round} close={()=>show(false)}/>}
 </View>
}

export function Top(props:Props){
 return <Play key={[props.round.seed,props.round.mode,props.round.difficulty,props.round.locale].join('/')} {...props}/>
}
