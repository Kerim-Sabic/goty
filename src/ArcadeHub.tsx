import {showCopy} from './showCopy'
import {isDive} from '../packages/game-core/fieldVariant'
import type {NobodyMove} from '../packages/game-core/nobody'
import {oddity,type Oddity} from '../packages/game-core/oddity'
import {Stars} from './SeaFind'
import {discoveryPanel,discoveryResult} from '../packages/game-core/rare'
import {ArcadeChoices} from './ArcadeChoices'
import {atlasPlace,isAtlasRound} from '../packages/game-core/atlasEdition'
import {instruments} from '../packages/game-core/instinct'
import {instinctRule,SkillReview} from './Instinct'
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {AppState,View,ScrollView,Platform} from 'react-native'
import {groveWords} from './groveCopy'
import {GroveBadge} from './GroveBadge'
import {PETALS} from '../packages/game-core/grove'
import {varietyWeek} from './varietyWeek'
import {greatCircleKm,touchdownPlace} from '../packages/game-core/touchdown'
import {LinearGradient} from 'expo-linear-gradient'
import {ids,utcDate,type Locale,type Mode,type GameId,type Difficulty} from '../packages/game-core/common'
import {gameRank,heroLevel,rankCosts,ranks} from '../packages/game-core/progress'
import {T,Tap,CTA,Segment,segmentPalette,Pic,IconFace,ArrowFace,ink,row,center,spread,fill,useScreen} from './ui'
import {staffText} from './StaffCopy'
import {precisionText} from './PrecisionCopy'
import {ArcadeDisplay,Miniature,TerraceBase,Contact} from './ArcadeDisplay'
import {Pin} from './Pin'
import {Back,Tabs} from './Chrome'
import {SkyWorld} from './Realms'
import {NewFriends,RoundScore} from './Podium'
import {GuessMine,friendCopy} from './GuessMine'
import type {FriendOwner} from '../packages/game-core/nobodyFriend'
import {translate} from './words'
import {Character,Titlebar,cap,type Hub} from './Lodge'
import {collections,type Family} from '../packages/game-core/realmWardrobe'
import {wornKeeper} from '../packages/game-core/expedition'
import {games,titles,type Finished} from './Arcade'
export type Launch=(game:GameId,mode:Mode,variant?:string,level?:Difficulty)=>void
const rule:Record<GameId,string>={
  scale:'Resize the object on the right to match the one beside it.',
  nobody:'Name an answer that hardly anyone else would think of.',
  perfect:'Three quick tests of your eye and timing.',
  lockpick:'Crack a five-letter lock in six turns.',
  lasso:'Loop a rope around four words that belong together.',
  line:'Fill every square through the numbers in order.',
  touchdown:'Steer your parachute to the right place.',
  top:'Keep the winner. Get ten decisions right.'
}
const navy='#101E39',ivory='#FFF9EB',slate='#BDD1E9',accent='#66E4CE'
const well='#0A152B',blue='#233859',glint='#D9ECFF24'
const modes=['endless','daily','duel','war'] as const

function More(){
 return <View pointerEvents="none" style={{width:9,height:9,borderColor:accent,
   borderTopWidth:2,borderRightWidth:2,transform:[{rotate:'45deg'}]}}/>
}
function Swap(){
 return <View pointerEvents="none" style={{...center,width:18,height:18,gap:5}}>
  {[false,true].map(left=><View key={String(left)} style={{width:17,height:2,backgroundColor:accent,
     transform:[{rotate:left?'180deg':'0deg'}]}}>
    <View style={{position:'absolute',right:0,top:-3,width:8,height:8,borderColor:accent,
       borderTopWidth:2,borderRightWidth:2,transform:[{rotate:'45deg'}]}}/>
  </View>)}
 </View>
}

// Size the diorama from the space left by the translated title and rule.
// The arrows keep their full targets even when a rule takes a third line.
function GamePreview({game,world,edge,portrait,interruption,host}:{host?:boolean,game:GameId,world:number,portrait?:number,interruption?:React.ReactNode,edge:(d:number)=>React.ReactNode}){
 // Keep the container flexible even when the art reaches its width limit.
 const [size,setSize]=useState(0)
 return <View testID="play-preview" style={{...spread,flex:1,
   ...(portrait?{minHeight:76,marginHorizontal:5}:{})}} onLayout={e=>{
   const {height,width}=e.nativeEvent.layout
   setSize(Math.max(0,Math.floor(Math.min(width-94,(height-7)/.914,portrait?portrait*.70:width))))
 }}>
   {edge(-1)}
   <View style={{...fill,...center,paddingBottom:5,opacity:interruption?.32:1}} pointerEvents="none">
     {size>0&&(host?<Pic name="dive/sub" size={size} fit="contain" style={{height:size*.78}}/>:<ArcadeDisplay game={game} size={size} world={world}/>)}
   </View>
   {interruption&&<View pointerEvents="box-none" style={{...fill,...center,left:47,right:47}}>{interruption}</View>}
   {edge(1)}
 </View>
}

export function Play({diving,save,set,go,launch,initial,live,status,friends,resume,practice,returning,initialAlt,interruption,nestedBack,restoreOptions}:Hub&{diving?:boolean,nestedBack?:React.MutableRefObject<(()=>void)|undefined>,restoreOptions?:boolean,interruption?:React.ReactNode,practice:(route:string,alt?:boolean)=>void,returning:boolean,initialAlt?:boolean,resume?:()=>void,friends?:(id:GameId)=>void,status?:import('../server/contract').Answers['daily.status'],launch:Launch,initial:GameId,live?:boolean}){
 const [chosen,pick]=useState(initial)
 const [catalogue,browse]=useState(!!restoreOptions)
 useLayoutEffect(()=>{
   if(!nestedBack||!catalogue)return
   nestedBack.current=()=>browse(false)
   return ()=>{nestedBack.current=undefined}
 },[nestedBack,catalogue])
 const [mode,select]=useState<Mode>('endless')
 const [todayUTC,refreshDay]=useState(()=>Math.floor(Date.now()/86400000))
 // Weeks switch at midnight UTC. Re-evaluate after suspension even when
 // an idle tab slept through the timer.
 useEffect(()=>{
   const update=()=>refreshDay(Math.floor(Date.now()/86400000))
   const timer=setTimeout(update,Math.max(0,(todayUTC+1)*86400000-Date.now()+50))
   const sub=AppState.addEventListener('change',state=>{if(state==='active')update()})
   return ()=>{clearTimeout(timer);sub.remove()}
 },[todayUTC])
 const tip=varietyWeek(save,chosen,mode,titles)
 const [alt,choose]=useState(initialAlt??false)
 // Only the back arrow overlaps its preceding touch target. Keep the
 // practice links, mode picker, friends and launch immediately available.
 const [protectBack,protect]=useState(returning)
 useEffect(()=>{
   if(!protectBack)return
   const timer=setTimeout(()=>protect(false),200)
   return ()=>clearTimeout(timer)
 },[protectBack])
 const {w,h,large}=useScreen(),short=h<740,compact=h<670||h<745&&large
 const list=ids.filter(id=>!!games[id])
 const index=ids.indexOf(chosen)
 const wide=w>=550&&h<530
 // In landscape the top row leaves room for Back, Events and Settings.
 const railWidth=wide?w-148:w
 const itemWidth=wide?Math.max(44,Math.min(62,h-190,Math.floor(railWidth/list.length))):Math.max(44,Math.min(62,Math.floor(w/list.length)))
 const overflow=itemWidth*list.length>w
 const strip=useRef<React.ComponentRef<typeof ScrollView>>(null)
 function revealPick(i:number){
   const x=Math.max(0,Math.min(list.length*itemWidth-w,(i+.5)*itemWidth-w/2))
   strip.current?.scrollTo({x,y:0,animated:false})
 }
 useLayoutEffect(()=>revealPick(index),[index,w,itemWidth,list.length])
 // Give the stage the remaining space. The rules, practice links and recovery
 // action must fit above Launch even when the room button takes a separate row.
 const smallLobby=short||compact||large&&h<810
 const navigate=(delta:number)=>{pick(list[(list.indexOf(chosen)+delta+list.length)%list.length]);choose(false)}
 const today=status?.games[chosen]
 const used=status?(today?.state==='done'?today.score??-1:undefined):save.daily[utcDate()+'/'+chosen]
 const done=mode==='daily'&&used!==undefined
 const label=done?'Play endless':mode==='war'?'Find a hex':mode==='duel'?live?'Duel room':'Set a challenge':mode==='daily'?today?.state==='started'?'Resume daily':'Play today’s round':'Play endless'
 if(catalogue)return <ArcadeChoices game={chosen} save={save} set={set} launch={launch} practice={practice} close={()=>browse(false)}/>
 const options=<Tap testID="play-options" label={translate(save.locale,'Play')+' · '+({en:'All games',bs:'Sve igre',hr:'Sve igre',sr:'Све игре'}[save.locale])} verbatim onPress={()=>browse(true)} style={{minHeight:44,...center}}>
   <View style={{...row,gap:10}}>
    <T title color={ivory} size={wide?18:23} style={{textShadowColor:ink,textShadowRadius:5}}>{wide?chosen==='perfect'?'Instinct':titles[chosen]:'Play'}</T>
    <View style={{width:10,height:10,transform:[{rotate:'45deg'}],borderBottomWidth:3,borderRightWidth:3,borderColor:accent,marginTop:-4}}/>
   </View>
 </Tap>
 const settings=<Tap feedback="inspect" label="Settings" onPress={()=>go('Settings')} style={center}><IconFace><Pic name="icons/gear" size={30}/></IconFace></Tap>
 const events=<Tap feedback="collection" label="Events" testID="play-events" onPress={()=>go('Events')}
   style={{...center,width:44,height:44}}>
   <IconFace><Pic name="icons/banner" size={27}/></IconFace>
 </Tap>
 const edge=(d:number)=><Tap feedback="carousel" label={d<0?'Previous game':'Next game'} onPress={()=>navigate(d)} style={center}>
  <ArrowFace size={38} forward={d===1}/>
 </Tap>
 const start=()=>launch(chosen,done?'endless':mode,mode==='endless'&&alt?(chosen==='nobody'?'day':'four'):undefined)
 const launchButton=wide?<Tap raised face="gold" label={label} feedback={mode==='duel'?'social':mode==='war'?'plot':'launch'} testID="launch" onPress={start}
   style={{...center,minHeight:h<260?46:56,paddingHorizontal:5}}>
   <T title size={mode==='daily'&&!done?15:19} color={ink}>{label}</T>
 </Tap>:<CTA label={label} size={smallLobby&&live?(mode==='daily'&&!done?17:21):24} feedback={mode==='duel'?'social':mode==='war'?'plot':'launch'} testID="launch" onPress={start}/>
 const party=live&&friends?<Tap label="Play with friends" feedback="social" testID="play-room" onPress={()=>friends(chosen)}
  style={{...center,minHeight:wide?(h<260?44:56):smallLobby?64:48,paddingHorizontal:smallLobby?0:13,
    ...(smallLobby?{backgroundColor:blue,borderRadius:14,borderWidth:1,borderColor:glint}:{})}}>
  <View style={wide?{...center,width:60}:smallLobby?{...center,width:59,paddingVertical:5}:{...row,gap:6}}>
   {(!wide||h>=260)&&<View style={row}>
    <Miniature game="respect" size={smallLobby?26:31}/>
    <View style={{marginLeft:-10}}><Miniature game="wow" size={smallLobby?26:31}/></View>
   </View>}
   <T color={ivory} size={smallLobby?15:17}>{smallLobby?'Room':'Play with friends'}</T>
  </View>
 </Tap>:null
 const recovery=resume&&<Tap testID="resume-finish" face="blue" label="Check last round" onPress={resume} style={{...center,minHeight:48}}>
       <T color={accent} size={17}>Check last round</T>
     </Tap>
 const show=diving&&chosen==='nobody'&&mode==='endless'
 const versionName=show?(alt?showCopy[save.locale].short:showCopy[save.locale].dive):translate(save.locale,alt?'Day stadium':'Night stadium')
 const instruction=chosen==='nobody'?showCopy[save.locale][show&&!alt?'start':'goal']:chosen==='perfect'?instinctRule(save.locale,mode==='daily'&&!done||mode==='war'):mode==='endless'&&chosen==='lockpick'&&alt?'Open four locks in nine turns.':rule[chosen]
 // Keep one- and two-line instructions on a shared baseline across the picker.
 const lineHeight=wide?h<280?19:23:compact?large?22:19:large?25:21
 const picks=<ScrollView horizontal ref={strip} scrollEnabled={overflow} showsHorizontalScrollIndicator={false}
       testID="game-strip" style={{width:wide?railWidth:undefined,marginHorizontal:wide?0:-10,flexGrow:0,flexShrink:0,height:itemWidth+(wide?0:4)}}
       contentContainerStyle={{...row,flexGrow:1}}>
       {list.map((id,i)=><Tap label={tip?.game===id?tip.hint:id==='perfect'?'Instinct':titles[id]} verbatim={tip?.game===id} testID={'pick-'+id} selected={id===chosen} key={id} quiet={id===chosen&&!alt} feedback="game" style={{width:itemWidth}}
         onFocus={overflow?()=>{
           // Tab should reveal the full target without changing the chosen game or moving a pointer press.
           if(typeof document!=='undefined'&&document.activeElement?.matches(':focus-visible'))revealPick(i)
         }:undefined}
         onPress={()=>{pick(id);choose(false)}}>
         <View style={{...center,width:itemWidth,height:itemWidth+(wide?0:4)}}>
           {id===chosen&&<View pointerEvents="none" style={{...fill,margin:2,borderRadius:13,
             backgroundColor:'#224459',borderWidth:1,borderColor:'#66E4CE66'}}/>}
           <View style={{opacity:id===chosen?1:.9}}>
             <Miniature game={id} size={itemWidth*(id===chosen?.82:.7)}/>
           </View>
           {tip?.game===id&&<View testID="variety-pip" pointerEvents="none" style={{position:'absolute',top:2,right:2,width:12,height:12,borderRadius:6,backgroundColor:accent,borderWidth:2,borderColor:navy}}/>}
           {id===chosen&&<View style={{position:'absolute',bottom:1,width:'42%',height:3,borderRadius:2,backgroundColor:accent}}/>}
         </View>
       </Tap>)}
     </ScrollView>
 const challenges=<View style={{...row,backgroundColor:segmentPalette.track,borderRadius:15,marginHorizontal:wide?0:compact?-2:6}}>
   {modes.map(k=><Segment key={k} label={cap(k)} testID={'mode-'+k} active={mode===k} onPress={()=>select(k)}
     style={{flex:k==='endless'?1.38:k==='daily'?1.15:k==='duel'?1:.8}}/>)}
 </View>
 const opening={en:'First move',bs:'Prvi potez',hr:'Prvi potez',sr:'Први потез'}[save.locale]
 const lockCount=alt?'Four locks':'Single lock'
 const gap={en:'Find the gap · Practice',bs:'Nađi mjesto · Vježba',hr:'Nađi mjesto · Vježba',sr:'Нађи место · Вежба'}[save.locale]
 const flight={en:'Next flight · Practice',bs:'Sljedeći let · Vježba',hr:'Sljedeći let · Vježba',sr:'Следећи лет · Вежба'}[save.locale]
 const workshop={en:'Workshop · Practice',bs:'Radionica · Vježba',hr:'Radionica · Vježba',sr:'Радионица · Вежба'}[save.locale]
 const discover={en:'Discovery',bs:'Otkriće',hr:'Otkriće',sr:'Откриће'}[save.locale]
 const roomy=(wide?Math.max(310,w*.49):w)>=(large?485:372)
 const practiceStrip={...row,alignSelf:'stretch' as const,borderRadius:15,backgroundColor:'#1C324E'}
 const variant=mode==='endless'&&chosen==='scale'?<View style={practiceStrip}>
     <Tap label={staffText(save.locale,'title')} verbatim nativeID="practice-StaffTrial" testID="staff-practice" onPress={()=>practice('StaffTrial')}
       style={{...center,flex:1.5,minHeight:44}}>
       <View style={{...row,gap:6}}>
         {roomy&&<Pic name="crossing/rail" size={32} style={{height:12}}/>}
         <T verbatim size={compact?15:16} color={accent}>{staffText(save.locale,'title')}</T>{roomy&&<More/>}
       </View>
     </Tap>
     <View style={{height:17,width:1,backgroundColor:glint}}/>
     <Tap label={discover} verbatim nativeID="practice-Discovery" testID="discovery-start" onPress={()=>practice('Discovery')}
       style={{...center,flex:1,minHeight:44}}>
        <View style={{...row,gap:6}}>
          {roomy&&<Pic name="icons/scout" size={22}/>}
          <T verbatim size={compact?15:16} color={accent}>{discover}</T>{roomy&&<More/>}
        </View>
     </Tap>
    </View>:mode==='endless'&&chosen==='top'?<View style={practiceStrip}>
       <Tap nativeID="practice-Cluefall" testID="cluefall-entry" label="Cluefall" onPress={()=>practice('Cluefall')} style={{flex:1,minHeight:44,...center}}>
         <T title verbatim size={15} color={accent}>Cluefall</T>
       </Tap><View style={{height:17,width:1,backgroundColor:glint}}/>
       <Tap nativeID="practice-TopGap" testID="gap-entry" label={gap} verbatim feedback="review"
       onPress={()=>practice('TopGap')} style={{...practiceStrip,flex:1.7,gap:6,minHeight:44}}>
       <View style={{...row,gap:7,minHeight:44,justifyContent:'center'}}>
         <T verbatim size={15} style={{flexShrink:1}} color={accent}>{gap}</T>
       </View>
     </Tap></View>:mode==='endless'&&chosen==='touchdown'?<Tap nativeID="practice-NextFlight" testID="flight-entry" label={flight} verbatim feedback="review"
       onPress={()=>practice('NextFlight')} style={{...practiceStrip,gap:6,minHeight:44}}>
       <View style={{...row,gap:7,minHeight:44,justifyContent:'center'}}>
         <T verbatim size={compact?15:17} color={accent}>{flight}</T><More/>
       </View>
     </Tap>:mode==='endless'&&chosen==='lasso'?<Tap nativeID="practice-LassoWorkshop" testID="workshop-start" label={workshop} verbatim feedback="review"
       onPress={()=>practice('LassoWorkshop')} style={{...practiceStrip,gap:6,minHeight:44}}>
       <View style={{...row,gap:7,minHeight:44,justifyContent:'center'}}>
         <T verbatim size={compact?15:17} color={accent}>{workshop}</T><More/>
       </View>
     </Tap>:mode==='endless'&&chosen==='perfect'?<View style={practiceStrip}>
     <Tap nativeID="practice-Instinct" testID="instinct-entry" label="Instinct" verbatim onPress={()=>practice('Instinct')} style={{...row,flex:1.1,minHeight:44,gap:6}}>
      <View style={{...row,gap:5,justifyContent:'center'}}><T title verbatim size={16} color={accent}>Instinct</T><T verbatim size={14} color={ivory}>{'×'+instruments.length}</T></View>
     </Tap>
     <View style={{height:17,width:1,backgroundColor:glint}}/>
     <Tap label={precisionText(save.locale,'title')} verbatim
       nativeID="practice-PrecisionPractice" testID="precision-entry" onPress={()=>practice('PrecisionPractice')} style={{...practiceStrip,flex:1.4,minHeight:44}}>
       <View style={{...row,gap:7,minHeight:44,justifyContent:'center'}}>
         <T verbatim size={14} color={accent} style={{flexShrink:1}}>{precisionText(save.locale,'title')}</T>
       </View>
     </Tap></View>:mode==='endless'&&chosen==='lockpick'?<View style={practiceStrip}>
       <Tap feedback="toggle" label="Switch variant" hint={translate(save.locale,lockCount)} onPress={()=>choose(!alt)}
            style={{...center,flex:1.24,minHeight:44}}>
         <View style={{...row,gap:5}}>
           <T size={compact?15:17} color={ivory}>{lockCount}</T>
           <Swap/>
         </View>
       </Tap>
       <View style={{height:17,width:1,backgroundColor:glint}}/>
       <Tap feedback="review" label={opening} verbatim nativeID="practice-LockpickStudy" testID="play-openings" onPress={()=>practice('LockpickStudy',alt)}
            style={{...center,flex:1,minHeight:44}}>
         <View style={{...row,gap:6}}><T verbatim size={compact?15:17} color={accent}>{opening}</T><More/></View>
       </Tap>
     </View>:mode==='endless'&&chosen==='nobody'?<Tap feedback="toggle" label="Switch variant" hint={versionName}
       onPress={()=>choose(!alt)} style={{...practiceStrip,minHeight:44,gap:7}}>
       <View style={{...row,gap:7,minHeight:44,justifyContent:'center'}}>
        <T verbatim color={ivory} size={compact?15:17}>{versionName}</T><Swap/>
      </View>
     </Tap>:<View style={{...center,minHeight:44}}>
      <T style={wide?{lineHeight:20}:undefined} testID="mode-description" color={done?accent:slate} size={15}>{done?(used<0?today?.state==='done'?'Daily ended':'Daily started today':'Daily score  '+used+' / 100'):mode==='endless'?'Unlimited rounds':mode==='daily'?'One play today · same round for everyone':mode==='duel'?live?'Race live or send a round.':'Give a friend the same round to beat.':'Play for territory on the map.'}</T>
     </View>
 if(wide){
   const panel=Math.max(310,Math.round(w*.49))
   return <View testID="arcade" style={{flex:1,backgroundColor:navy}}>
     <SkyWorld world={save.world} flight={false}/>
     <LinearGradient colors={['#101E39A6','#101E3936','#101E39EB']} style={fill}/>
     <View style={{...row,paddingHorizontal:6,backgroundColor:'#101E39F5'}}>
       <Back disabled={protectBack} onPress={()=>go('Map')}/>{picks}{events}{settings}
     </View>
     <View style={{flex:1,flexDirection:'row'}}>
       <View style={{flex:1,justifyContent:'space-evenly',paddingHorizontal:4,paddingVertical:3}}>
         <View testID="play-title">{options}</View>
         {resume?recovery:<GamePreview host={chosen==='nobody'} game={chosen} world={save.world} interruption={interruption} edge={edge}/>}
         {resume&&interruption?interruption:<View style={{...center,minHeight:lineHeight*(w<655&&large?3:2)}}><T testID="play-rule" color={ivory} size={h<280?15:17} style={{lineHeight,textShadowColor:ink,textShadowRadius:4}}>{instruction}</T></View>}
       </View>
       <View style={{width:panel,paddingHorizontal:h<280?6:12,justifyContent:'space-evenly',backgroundColor:'#101E39F5'}}>
         {challenges}{variant}
         <View style={{...row,gap:5}}><View style={{flex:1}}>{launchButton}</View>{party}</View>
       </View>
     </View>
     <Tabs compact current="Play" go={go}/>
   </View>
 }
 return <View style={{flex:1,backgroundColor:navy}} testID="arcade">
   <SkyWorld world={save.world} flight={false}/>
   <LinearGradient colors={['#101E39AA','#101E390A','#101E39EA',navy]} locations={[0,.17,compact?.33:.405,.525]} style={fill}/>
   <View>
    <View style={{...spread,paddingHorizontal:10,paddingTop:h<730?3:12,paddingBottom:7}}>
     <Back disabled={protectBack} onPress={()=>go('Map')}/>{options}<View style={{...row,gap:4}}>{events}{settings}</View>
    </View>
   </View>
   <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',paddingHorizontal:10,gap:compact?1:short?3:6,paddingBottom:5}}>
     {recovery}
     <GamePreview host={chosen==='nobody'} game={chosen} world={save.world} interruption={interruption} edge={edge} portrait={w}/>
     <View style={{...center,gap:compact?2:5}}>
      <T testID="play-title" title size={chosen==='nobody'?Math.min(35,w*(large?.078:.085)):compact?28:36} color={ivory} style={{lineHeight:compact?large?40:35:large?51:44,textShadowColor:navy,textShadowRadius:5}}>{chosen==='perfect'?'Instinct':titles[chosen]}</T>
      {!compact&&(tip?<T testID="variety-tip" verbatim size={15} color={accent}>{tip.label}</T>:
        <T size={15} color={accent}>{gameRank(save.stats[chosen]?.xp??0)}   ·   Best {save.stats[chosen]?.best??'–'}</T>)}
       <View style={{...center,minHeight:lineHeight*2}}>
        <T testID="play-rule" color={slate} size={compact?15:17} style={{lineHeight,paddingHorizontal:compact?0:11}}>{instruction}</T>
       </View>
     </View>
     {picks}{challenges}{variant}
   </ScrollView>
   <View style={{paddingHorizontal:smallLobby?10:18,paddingBottom:smallLobby?6:7,gap:smallLobby?5:4}}>
    <View style={{...row,gap:9}}><View style={{flex:1}}>{launchButton}</View>{smallLobby&&party}</View>
    {!smallLobby&&party}
   </View>
   <Tabs current="Play" go={go}/>
 </View>
}

// The player can revisit a find without revealing words to someone
// waiting for Guess mine. Use the earliest, highest-ranked catch first.
function DiveLog({finds,drops,locale,space,tiny,short,summary}:{finds:(Oddity|null)[],drops:number[],locale:Locale,
 space:number,tiny:boolean,short:boolean,summary:React.ReactNode}){
 const [chosen,choose]=useState(()=>finds.reduce((a,x,i)=>{
   const rank=x?.rank??0,best=finds[a]?.rank??0
   return rank>best||rank===best&&drops[i]>drops[a]?i:a
 },0))
 const find=finds[chosen]
 const size=Math.max(44,Math.min(tiny?47:short?53:71,Math.floor((space-12)/5)))
 const span=Math.min(tiny?44:short?84:146,space*.39)
 const label=find?.name[locale]??showCopy[locale].skip
 const tint=find?.color??'#D2ECFF'
 return <View style={{...center,gap:tiny?2:5}}>
  <View accessibilityLiveRegion="polite" style={{...row,gap:8,height:tiny?23:span*.65}}>
   {!tiny&&<View style={{...center,width:span}}>
     <Pic name={'dive/'+(find?.id??'sub')} size={span} style={{height:span*.65}}/>
     {summary}
   </View>}
   <View style={center}>
     {find&&!tiny&&<Stars find={find} size={short?14:18}/>}
     <T title testID="odd-recap-tier" verbatim size={tiny?16:short?18:22} color={tint} style={{textShadowColor:ink,textShadowRadius:7}}>{label}</T>
   </View>
  </View>
  <View testID="odd-stops" style={{...row,gap:3}}>
   {drops.map((drop,i)=>{
    const f=finds[i],selected=i===chosen,color=f?.color??'#BAD0E8'
    return <Tap key={i} testID={'odd-stop-'+i} label={(i+1)+'. '+(f?.name[locale]??showCopy[locale].skip)+', '+drop+(locale==='sr'?' м':' m')}
      selected={selected} verbatim quiet onPress={()=>choose(i)} style={{...center,width:size,height:tiny?44:short?55:71,
       backgroundColor:'#021932CB',borderRadius:13,borderWidth:selected?2:1,borderColor:selected?color:color+'55',
       ...(selected&&f?{boxShadow:'0 0 11px '+f.glow+'88'}:{})}}>
      <View style={center}>
       {f?<Pic name={'dive/'+f.id} size={size-6} style={{height:tiny?21:short?28:37}}/>:
          <View style={{...center,height:tiny?21:short?28:37}}><View style={{width:13,height:2,backgroundColor:color}}/></View>}
       <T verbatim title size={tiny?15:17} color={color} style={{fontSize:tiny?15:17,lineHeight:tiny?17:21}}>{drop}</T>
      </View>
    </Tap>
   })}
  </View>
 </View>
}

export function Results({save,go,result,again,share,train,friend,plotAction,unlocked=[]}:Hub&{train?:(kind:import('../packages/game-core/instinct').Instrument)=>void,friend?:FriendOwner,plotAction?:'retry'|'endless',unlocked?:Family[],result:Finished&{petals?:number,plotBest?:boolean,scoutMap?:string},again:()=>void,share:()=>void}){
 const {h,w,large}=useScreen(),{ticket,score}=result
 const [recap,closeRecap]=useState(true)
 const [visit,setVisit]=useState<'active'|'returned'>()
 const restore=useRef(false)
 useLayoutEffect(()=>{
   if(visit!=='returned'||Platform.OS!=='web')return
   const button=document.querySelector<HTMLElement>('[data-testid="friend-entry"]')
   if(restore.current)button?.focus({preventScroll:true})
   restore.current=false
   // A held return key must not expose the owner's hand a second time.
   const held=(e:KeyboardEvent)=>{
     if(e.repeat&&(e.key==='Enter'||e.key===' ')&&e.target===button){
       e.preventDefault()
       e.stopPropagation()
     }
   }
   window.addEventListener('keydown',held,true)
   return ()=>window.removeEventListener('keydown',held,true)
 },[visit])
 if(recap&&ticket.edition==='instinct-1'&&train&&result.round?.trials&&!ticket.archive&&!ticket.visit)return <SkillReview
   round={result.round} moves={result.moves} score={score} history={save.history} again={again} share={share} train={train} onContinue={()=>closeRecap(false)}/>
 // Replace the complete result, including all spoken labels, during handover.
 if(friend&&visit==='active')return <GuessMine owner={friend} close={()=>setVisit('returned')}/>
 const challenge=friend&&friendCopy[friend.locale]
 const record=save.stats[ticket.id],xp=record?.xp??0
 const rank=gameRank(xp),i=ranks.indexOf(rank)
 const next=rankCosts[i+1],ratio=next?(xp-rankCosts[i])/(next-rankCosts[i]):1
 const pick=ticket.id==='lockpick'&&!save.chosen&&!ticket.archive&&!ticket.visit
 const found=ticket.archive?0:result.newCards??0
 const wide=w>=550&&h<530
 const short=h<700,compact=wide?h<320||unlocked.length>0:h<625||short&&large
 const rewardHeight=Math.min(2,unlocked.length)*60+(unlocked.length>1?42:0)
 // Let new collections use the whole width. A player can see two even on
 // the shallowest board, and can swipe through larger awards.
 const tray=wide&&unlocked.length>0
 const pair=tray&&h<292
 // Put the score beside the hero on short phones so two awards fit before scrolling.
 const inlineAwards=!wide&&compact&&unlocked.length>1
 const sideBySide=pair||inlineAwards
 const tile=Math.max(208,Math.min(398,Math.floor((w-14-(unlocked.length>1?126:0))/Math.max(1,unlocked.length))))
 const panel=Math.max(pair?302:282,Math.round(w*.49))
 const usable=h-(tray?58:0)
 const size=inlineAwards?Math.min(116,w-198):pair?Math.min(w-panel-166,usable-94):wide?Math.round(Math.min(w-panel-20,(usable-(large?154:148))/.78)):
   Math.round(Math.min(w*.83,Math.max(rewardHeight?96:130,(h-(compact?400:435)-(large?22:0)-rewardHeight)/.96)))
 const heading=ticket.archive&&ticket.day?ticket.day:ticket.target!=null?(score>ticket.target?'Beat '+ticket.target:'Target '+ticket.target):ticket.challenge?'Challenge':cap(ticket.mode)
 const plotWin=result.captured||result.plotBest
 const summary=result.captured?'Hex captured':result.plotBest?'New plot best':score===100?'Perfect':score>=80?'Great round':'Round complete'
 // The optional practice landing never replaces the committed coordinates.
 const miss=ticket.id==='touchdown'&&score===0?Math.round(greatCircleKm(result.moves,isAtlasRound(result.round)?atlasPlace(result.round):touchdownPlace(result.round))):undefined
 // A personal target needs a strictly higher score. Other modes handle ties separately.
 const tie=plotAction==='retry'&&ticket.target===score
 const tieText={en:'Tie',bs:'Neriješeno',hr:'Neriješeno',sr:'Нерешено'}[save.locale]
 const headingText=tie?tieText+' · '+translate(save.locale,'Beat '+score):
   plotWin?summary:miss==null?heading+' · '+summary:
   translate(save.locale,heading)+' · '+translate(save.locale,miss+' km')
 // Work from the settled picks. Multiplying a rounded grade by five
 // loses up to two metres. Keep the actual answers private for Guess mine.
 const dive=ticket.id==='nobody'&&ticket.edition==='discovery-1'&&isDive(ticket.variant)
   ?(result.moves.answers as NobodyMove[]).map((a,j)=>discoveryResult(result.round,j,a.text)!.score):null
 const finds=dive?.map((drop,j)=>oddity(drop,discoveryPanel(result.round,j).picks))
 const depth=dive?.reduce((m,d)=>m+d,0)??0
 const water=dive?<Pic name={'dive/'+(depth>=260?'temple':depth>=118?'twilit':'reef')} fit="cover" size={w} style={{...fill,height:h}}/>:<SkyWorld world={save.world} flight={false}/>
 const sub=Math.min(237,w*(wide?.25:.53),h*(wide?.31:.20))
 const podium=dive?<View style={{...center,gap:wide&&compact?1:5}}>
    <T testID="result-verdict" title verbatim color="#ADFFF4" size={wide&&compact?16:20} style={{textShadowColor:ink,textShadowRadius:6}}>{showCopy[ticket.locale].done}</T>
    <T title testID="odd-total" verbatim color="#FFE490" size={wide&&compact?29:compact?38:53}
       style={{lineHeight:Math.round((wide&&compact?32:compact?42:57)*(large?1.16:1)),textShadowColor:ink,textShadowRadius:7}}>{depth+' m'}</T>
    <DiveLog key={ticket.seed} drops={dive} finds={finds!} locale={ticket.locale} space={wide?w-panel-16:w-34}
      tiny={wide&&usable<320} short={short||wide||!!unlocked.length}
      summary={!!unlocked.length&&<NewFriends size={sub*.92} awards={unlocked}/>}/>
    <View style={{...row,gap:9}}>
      <T verbatim title size={16} color={ivory}>{showCopy[ticket.locale].average}</T>
      <RoundScore score={score} beside quiet size={wide?21:compact?27:33}/>
    </View>
   </View>:<View style={center}>
    <View style={{maxWidth:'100%',paddingHorizontal:6,borderRadius:10,backgroundColor:'#0A152BD9'}}>
     <T testID="result-verdict" verbatim={tie||miss!=null} color={plotWin?accent:ivory} title size={short?16:19}>{headingText}</T>
    </View>
    <View style={sideBySide?{...row,gap:6}:center}>
    <View style={{width:size,height:size*.87,alignItems:'center'}}>
      <TerraceBase key={save.world} world={save.world} size={size}/>
      <Contact game="result" size={size}/>
      <View style={{top:-size*.024}}>
        <Character portrait custom={wornKeeper(save)?.art} role={save.role} skin={save.skin} width={size*.68} cheer={score>=70}/>
        {unlocked.length?<View style={{...fill,bottom:'32%'}}><Pin save={save} size={Math.round(size*.142)}/></View>:
          <Pin save={save} size={Math.round(size*.223)}/>}
      </View>
      {!!unlocked.length&&<NewFriends size={size} awards={unlocked}/>}
    </View>
    <View style={{marginTop:sideBySide?0:-size*.088}}>
     <RoundScore score={score} beside={sideBySide} quiet={ticket.id==='scale'||visit==='returned'} size={sideBySide?28:wide&&h<275?32:compact?37:short?45:53}/>
    </View>
    </View>
   </View>
 const total=unlocked.length>1&&<T verbatim title size={compact?14:16} color={accent} testID="outfit-total">
       {{en:'New collections',bs:'Nove kolekcije',hr:'Nove kolekcije',sr:'Нове колекције'}[save.locale]} · {unlocked.length}{tray?tile*unlocked.length+138>w?' →':'':' ↓'}
     </T>
 const prizes=unlocked.map(world=>{
       const family=collections[world]
       const award={en:'4 outfits earned',bs:'4 nova odijela',hr:'4 nove odore',sr:'4 нове одоре'}[save.locale]
       return <Tap key={world} feedback="collection" testID={'outfit-earned-'+world} verbatim label={family.title+', '+award}
         onPress={()=>go('Earned/'+world)} style={{width:tray?tile:'100%',maxWidth:398,backgroundColor:'#193250',
         borderWidth:1,borderColor:'#66E4CE52',borderRadius:14,minHeight:50,justifyContent:'center'}}>
         <View style={{...row,paddingHorizontal:6,gap:6}}>
           <View style={{...row,paddingLeft:5}} pointerEvents="none">
             {(tray&&tile<302?[family.looks[family.mascot]]:family.looks.slice(0,4)).map(x=><Pic key={x.id} name={x.pet} size={tray&&tile<302?32:compact?27:34} style={{marginLeft:-5}}/>)}
           </View>
           <View accessibilityLiveRegion="polite" style={{flex:1,alignItems:'flex-start',paddingLeft:compact?2:7,paddingVertical:4}}>
             <T title verbatim size={compact?15:17} color={ivory}>{family.title}</T>
             <T verbatim color={accent} size={15}>{award}</T>
           </View>
           {(!tray||tile>=248)&&<ArrowFace size={28} forward/>}
         </View>
       </Tap>
     })
 const flower=groveWords(save.locale)
 const details=<View style={{...center,gap:short?5:10}}>
    {!!result.petals&&<Tap testID="result-petal" feedback="collection" onPress={()=>go('Treasure')}
       label={flower.title+', +1 · '+flower.petals+' '+result.petals+'/'+PETALS} verbatim
       style={{...center,borderRadius:14,borderWidth:1,borderColor:'#E9C467',backgroundColor:'#16394B',minHeight:46,maxWidth:'100%'}}>
     <View accessibilityLiveRegion="polite" style={{...row,paddingHorizontal:7,gap:compact?4:7}}>
       <GroveBadge petals={result.petals} size={compact?32:39}/>
       <T title verbatim color="#FFE28B" size={compact?15:17} style={{flexShrink:1}}>+1 · {flower.petals} {result.petals}/{PETALS}</T>
       <ArrowFace size={24} forward/>
     </View>
    </Tap>}
    <View testID="result-stats" style={{...center,width:'100%',maxWidth:398,gap:short?5:10,
       ...(unlocked.length&&!wide?{backgroundColor:'#101E39F5',paddingVertical:short?5:8,borderRadius:14}:{})}}>
     {!ticket.visit&&<T size={compact?18:22} title color={ivory}>{rank} · Best {record?.best??score}</T>}
     {!ticket.archive&&!ticket.visit&&<View accessibilityRole="progressbar" accessibilityLabel={translate(save.locale,rank)} accessibilityValue={{now:Math.round(ratio*100),min:0,max:100}}
       testID="rank-progress" style={{width:'80%',height:7,backgroundColor:blue,borderRadius:6,overflow:'hidden'}}>
       <View style={{width:(100*ratio)+'%' as `${number}%`,height:7,backgroundColor:accent,borderRadius:6}}/>
     </View>}
     {!ticket.archive&&!ticket.visit&&!!next&&!compact&&<T verbatim size={15} color={slate}>{translate(save.locale,ranks[i+1])} · {xp} / {next} XP</T>}
     {ticket.visit?<T size={16} color={accent}>Unranked</T>:ticket.archive?<T size={16} color={accent}>Archive</T>:result.scoutMap?<View style={center}>
       <T testID="crew-scout" verbatim size={compact?15:17} color={accent}>{translate(save.locale,'+1 scout')} → {result.scoutMap}</T>
       <T verbatim size={15} color={slate}>{translate(save.locale,'Level '+heroLevel(save.xp))}   +{10+Math.ceil(score*.6)} XP</T>
     </View>:<T size={compact||large&&(wide?panel:w)<340?15:17} color={accent}>Level {heroLevel(save.xp)}   +{10+Math.ceil(score*.6)} XP   ·   +1 scout</T>}
     {!tray&&total}
    </View>
   {!tray&&prizes}
     {ticket.id==='nobody'&&ticket.challenge&&<T testID="nobody-result-basis" size={15} color={slate}>{ticket.edition==='discovery-1'?showCopy[ticket.locale].estimate:'This challenge uses estimated hands.'}</T>}
   </View>
 const retryLabel=plotAction==='retry'?'Retry plot':ticket.archive?'Witlands Plus':plotAction==='endless'||ticket.mode==='daily'?'Play endless':'Play again'
 const backLabel=ticket.visit?'Back to island':pick?'Pick a hero':'Back to map'
 const actions=<View style={{paddingHorizontal:wide?0:17,paddingBottom:wide?2:short?4:14,gap:wide&&h<275?4:short?7:10}}>
    <View style={{...row,backgroundColor:blue,borderRadius:14,borderTopColor:glint,borderTopWidth:1}}>
     {found>0&&<>
       <Tap label={translate(save.locale,'The Atlas')+' · +'+found} feedback="collection" testID="result-atlas" onPress={()=>go('Atlas')} style={{...center,flex:(challenge)?0.85:1.24,borderRadius:12}}>
        <View style={{...row,gap:5}}>
         <Pic name="icons/map" size={compact?25:30}/>
         {!challenge&&<T size={short?15:17} color={ivory}>The Atlas</T>}
         <T title size={short?16:18} color={accent}>+{found}</T>
        </View>
       </Tap>
       <View style={{width:1,height:20,backgroundColor:'#BDD1E940'}}/>
     </>}
     {challenge&&<>
       <Tap testID="friend-entry" feedback="social" label={challenge.entry} hint={challenge.hint} verbatim
         style={{...center,flex:1.76,minHeight:46,paddingHorizontal:4,borderRadius:12,backgroundColor:'#164761'}}
         onPress={()=>{
           restore.current=Platform.OS==='web'&&!!document.activeElement?.matches(':focus-visible')
           setVisit('active')
         }}>
         <T verbatim title size={compact?15:17} color={accent}>{challenge.entry}</T>
       </Tap>
       <View style={{width:1,height:20,backgroundColor:'#BDD1E940'}}/>
     </>}
     <Tap label="Share" feedback="social" testID="share" onPress={share} style={{...center,flex:1,borderRadius:12}}>
       <T size={short?16:17} color={ivory}>{found>0||challenge?'Share':ticket.mode==='duel'?'Challenge a friend':'Share this round'}</T>
     </Tap>
    </View>
    <View style={{flexDirection:pair?'row':'column',gap:pair?4:wide?3:short?0:5}}>
      {pair?<Tap raised feedback="launch" testID="retry" face="gold" style={{...center,flex:1.57,minHeight:46}} label={retryLabel} onPress={again}>
        <T title size={15} color={ink}>{retryLabel}</T>
      </Tap>:<CTA style={wide?{minHeight:h<275?48:58}:undefined} size={wide?20:24} feedback="launch" testID="retry" label={retryLabel} onPress={again}/>}
      <Tap feedback="back" testID="result-return" label={backLabel} onPress={()=>go(ticket.visit?'Visit':pick?'Pick':'Map')} style={pair?{...center,flex:1}:center}>
        <T size={pair?15:17} color={pick?accent:slate}>{backLabel}</T>
      </Tap>
    </View>
  </View>
 if(wide)return <View testID="results" style={{flex:1,backgroundColor:navy}}>
   {water}
   <LinearGradient colors={['#101E39A0','#101E392A','#101E39DA']} style={fill}/>
   <View style={{flex:1,flexDirection:'row'}}>
     <View style={{flex:1,paddingHorizontal:6}}>
       <View style={{...row,gap:4}}>
         <Back onPress={()=>go(ticket.visit?'Visit':'Play')}/>
         <T title color={ivory} size={w<630?18:23} style={{flex:1,paddingRight:12,textShadowColor:ink,textShadowRadius:6}}>{ticket.edition==='instinct-1'?'Instinct':titles[ticket.id]}</T>
       </View>
       <View style={{...center,flex:1}}>{podium}</View>
     </View>
     <View style={{width:panel,backgroundColor:'#101E39F5',paddingHorizontal:7}}>
       <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',paddingVertical:4}}>{details}</ScrollView>
       {actions}
     </View>
   </View>
   {tray&&<View style={{...row,height:58,backgroundColor:navy}}>
     {total&&<View style={{width:124,paddingHorizontal:3}}>{total}</View>}
     <ScrollView horizontal contentContainerStyle={{...row,gap:6,flexGrow:1,paddingHorizontal:4}}>{prizes}</ScrollView>
   </View>}
 </View>
 return <View testID="results" style={{flex:1,backgroundColor:navy}}>
  {water}
  <LinearGradient colors={['#101E39B8','#101E3919','#101E39E8',navy]} locations={[0,.25,.49,.635]} style={fill}/>
  <Titlebar label={ticket.edition==='instinct-1'?'Instinct':titles[ticket.id]} back={()=>go(ticket.visit?'Visit':'Play')}/>
  <ScrollView contentContainerStyle={{flexGrow:1,paddingHorizontal:16,paddingBottom:4,gap:compact?2:6,justifyContent:'space-evenly'}}>
   {podium}{details}
  </ScrollView>
  {actions}
 </View>
}
