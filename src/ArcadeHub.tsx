import React,{useLayoutEffect,useRef,useState} from 'react'
import {View,ScrollView} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ids,utcDate,type Mode,type GameId} from '../packages/game-core/common'
import {gameRank,heroLevel,rankCosts,ranks} from '../packages/game-core/progress'
import {T,Tap,CTA,Pic,IconFace,ArrowFace,white,ink,gold,colors,row,center,spread,fill,useScreen} from './ui'
import {staffText} from './StaffCopy'
import {precisionText} from './PrecisionCopy'
import {ArcadeDisplay,gameProps,TerraceBase} from './ArcadeDisplay'
import {Pin} from './Pin'
import {Tabs,navy} from './Chrome'
import {SkyWorld} from './Realms'
import {Tally,Frame} from './Motion'
import {translate} from './words'
import {Character,Titlebar,cap,type Hub} from './Lodge'
import {collections,type Family} from '../packages/game-core/realmWardrobe'
import {wornKeeper} from '../packages/game-core/expedition'
import {games,titles,type Finished} from './Arcade'
export type Launch=(game:GameId,mode:Mode,variant?:string)=>void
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
const modes=['endless','daily','duel','war'] as const
export function Play({save,go,launch,initial,live,status,friends,resume}:Hub&{resume?:()=>void,friends?:(id:GameId)=>void,status?:import('../server/contract').Answers['daily.status'],launch:Launch,initial:GameId,live?:boolean}){
 const [chosen,pick]=useState(initial)
 const [mode,select]=useState<Mode>('endless')
 const [alt,choose]=useState(false)
 const {w,h,large}=useScreen(),short=h<740,compact=h<670||h<745&&large
 const list=ids.filter(id=>!!games[id])
 const index=ids.indexOf(chosen)
 const itemWidth=Math.max(44,Math.min(62,Math.floor(w/list.length)))
 const overflow=itemWidth*list.length>w
 const strip=useRef<React.ComponentRef<typeof ScrollView>>(null)
 useLayoutEffect(()=>{
   // The arrows and deep links can select a game outside the compact strip.
   const x=Math.max(0,Math.min(list.length*itemWidth-w,(index+.5)*itemWidth-w/2))
   strip.current?.scrollTo({x,y:0,animated:false})
 },[index,w,itemWidth,list.length])
 // Reserve two lines for both the Daily rule and its button in the large type layout.
 // Keep the stage still as the player switches modes.
 const typeAllowance=large?(compact?40:20):0
 const stage=Math.round(Math.min(w-110,(h-(compact?411:live?500:455)-typeAllowance)/.915,w*.69))
 // Reserve the recovery action before sizing the artwork so the last
 // selectable practice row stays above the fixed launch controls.
 const artSize=resume?Math.max(74,stage-58):Math.max(compact?99:149,stage)
 const smallLobby=compact||large&&h<810
 const navigate=(delta:number)=>{pick(list[(list.indexOf(chosen)+delta+list.length)%list.length]);choose(false)}
 const today=status?.games[chosen]
 const used=status?(today?.state==='done'?today.score??-1:undefined):save.daily[utcDate()+'/'+chosen]
 const done=mode==='daily'&&used!==undefined
 const label=done?'Play endless':mode==='war'?'Find a hex':mode==='duel'?live?'Duel room':'Set a challenge':mode==='daily'?today?.state==='started'?'Resume daily':'Play today’s round':'Play endless'
 const edge=(d:number)=><Tap label={d<0?'Previous game':'Next game'} onPress={()=>navigate(d)} style={center}>
  <ArrowFace size={44} forward={d===1}/>
 </Tap>
 const launchButton=<CTA label={label} size={smallLobby&&live?(mode==='daily'&&!done?17:21):24} testID="launch" onPress={()=>launch(chosen,done?'endless':mode,mode==='endless'&&alt?(chosen==='nobody'?'day':'four'):undefined)}/>
 const party=live&&friends?<Tap face="blue" label="Play with friends" testID="play-room" onPress={()=>friends(chosen)}
  style={{...center,minHeight:smallLobby?64:49,paddingHorizontal:smallLobby?0:13}}>
  <View style={smallLobby?{...center,width:59,paddingVertical:5}:{...row,gap:6}}>
   <View style={row}>
    <Frame name="divine/respect" index={4} size={smallLobby?26:31}/>
    <Frame name="divine/wow" index={3} size={smallLobby?26:31} style={{marginLeft:-10}}/>
   </View>
   <T title color={white} size={smallLobby?15:17}>{smallLobby?'Room':'Play with friends'}</T>
  </View>
 </Tap>:null
 return <View style={{flex:1,backgroundColor:navy}} testID="arcade">
   <SkyWorld world={save.world} flight={false}/>
   <LinearGradient colors={['#081E418C','#1119310A','#0D203BEA',navy]} locations={[0,.17,compact?.33:.405,.525]} style={fill}/>
   <View>
    <Titlebar label="Play" back={()=>go('Map')} tail={<Tap label="Settings" onPress={()=>go('Settings')} style={center}><IconFace><Pic name="icons/gear" size={30}/></IconFace></Tap>}/>
    <Tap label="Events" testID="play-events" onPress={()=>go('Events')}
      style={{...center,position:'absolute',top:h<730?3:12,right:58,width:44,height:44}}>
     <IconFace><Pic name="icons/banner" size={27}/></IconFace>
    </Tap>
   </View>
   <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',paddingHorizontal:10,gap:compact?1:short?3:6,paddingBottom:3}}>
     {resume&&<Tap testID="resume-finish" face="blue" label="Check last round" onPress={resume} style={{...center,minHeight:48}}>
       <T color={gold} title size={17}>Check last round</T>
     </Tap>}
     <View style={{...spread,paddingHorizontal:5}}>{edge(-1)}
       <ArcadeDisplay key={chosen} game={chosen} size={artSize} world={save.world}/>
       {edge(1)}
     </View>
     <View style={{...center,gap:compact?2:5}}>
      <T title size={chosen==='nobody'?Math.min(35,w*(large?.078:.085)):compact?28:36} color={white} style={{textShadowColor:navy,textShadowRadius:5}}>{titles[chosen]}</T>
      {!compact&&<T title size={16} color={gold}>{gameRank(save.stats[chosen]?.xp??0)}   ·   Best {save.stats[chosen]?.best??'–'}</T>}
      <T color={white} size={compact?15:17} style={{paddingHorizontal:compact?0:11}}>{mode==='endless'&&chosen==='lockpick'&&alt?'Open four locks in nine turns.':rule[chosen]}</T>
     </View>
     <ScrollView horizontal ref={strip} scrollEnabled={overflow} showsHorizontalScrollIndicator={false}
       testID="game-strip" style={{marginHorizontal:-10,flexGrow:0,flexShrink:0,height:itemWidth+4}}
       contentContainerStyle={{...row,flexGrow:1}}>
       {list.map(id=><Tap label={titles[id]} testID={'pick-'+id} selected={id===chosen} key={id} feedback="confirm" style={{width:itemWidth}} onPress={()=>{pick(id);choose(false)}}>
         <View style={{...center,width:itemWidth,height:itemWidth+4,borderBottomWidth:3,borderColor:id===chosen?colors[index]:'transparent',borderRadius:8,backgroundColor:id===chosen?'#214768':'transparent',opacity:id===chosen?1:.85}}>
           <Pic name={gameProps[id]} size={itemWidth*(id===chosen?.96:.78)}/>
         </View>
       </Tap>)}
     </ScrollView>
     <View style={{...row,backgroundColor:'#071831',borderRadius:12,paddingVertical:3,marginHorizontal:-4}}>
      {modes.map(k=><Tap key={k} label={cap(k)} testID={'mode-'+k} selected={mode===k} face={mode===k?'gold':'slate'} style={{...center,flex:k==='endless'?1.38:k==='daily'?1.15:k==='duel'?1:.8}} onPress={()=>select(k)}><T color={mode===k?ink:white} title size={15}>{cap(k)}</T></Tap>)}
     </View>
     {mode==='endless'&&chosen==='scale'?<Tap face="blue" label={staffText(save.locale,'title')} verbatim
       testID="staff-practice" onPress={()=>go('StaffTrial')} style={{...center,minHeight:44}}>
       <View style={{...row,gap:7,justifyContent:'center'}}>
         <Pic name="crossing/rail" size={42} style={{height:14}}/>
         <T title verbatim size={compact?15:17} color={white}>{staffText(save.locale,'title')}</T>
         <T verbatim size={15} color={gold}>×5</T>
       </View>
     </Tap>:mode==='endless'&&chosen==='perfect'?<Tap face="blue" label={precisionText(save.locale,'title')} verbatim
       testID="precision-entry" onPress={()=>go('PrecisionPractice')} style={{...center,minHeight:44}}>
       <View style={{...row,gap:7,justifyContent:'center'}}>
         <Pic name="games/chalk" size={30}/>
         <T title verbatim size={compact?15:17} color={white}>{precisionText(save.locale,'title')}</T>
         <T verbatim size={15} color={gold}>×3</T>
       </View>
     </Tap>:mode==='endless'&&(chosen==='nobody'||chosen==='lockpick')?<Tap face="blue" label="Switch variant" onPress={()=>choose(!alt)} style={center}>
       <T color={white} title size={compact?15:17}>{chosen==='nobody'?(alt?'Day stadium':'Night stadium'):(alt?'Four locks':'Single lock')}  ·  Switch</T>
     </Tap>:<View style={{...center,minHeight:compact?26:42}}>
      <T testID="mode-description" color={done?gold:'#C4DEF1'} size={15}>{done?(used<0?today?.state==='done'?'Daily ended':'Daily started today':'Daily score  '+used+' / 100'):mode==='endless'?'Unlimited rounds':mode==='daily'?'One play today · same round for everyone':mode==='duel'?live?'Race live or send a round.':'Give a friend the same round to beat.':'Play for territory on the map.'}</T>
     </View>}
   </ScrollView>
   <View style={{paddingHorizontal:smallLobby?10:18,paddingBottom:smallLobby?6:10,gap:smallLobby?5:7}}>
    <View style={{...row,gap:9}}><View style={{flex:1}}>{launchButton}</View>{smallLobby&&party}</View>
    {!smallLobby&&party}
   </View>
   <Tabs current="Play" go={go}/>
 </View>
}

export function Results({save,go,result,again,share,unlocked=[]}:Hub&{unlocked?:Family[],result:Finished,again:()=>void,share:()=>void}){
 const {h,w,large}=useScreen(),{ticket,score}=result
 const record=save.stats[ticket.id],xp=record?.xp??0
 const rank=gameRank(xp),i=ranks.indexOf(rank)
 const next=rankCosts[i+1],ratio=next?(xp-rankCosts[i])/(next-rankCosts[i]):1
 const pick=ticket.id==='lockpick'&&!save.chosen&&!ticket.archive&&!ticket.visit
 const found=ticket.archive?0:result.newCards??0
 const short=h<700,compact=h<625||short&&large
 const rewardHeight=Math.min(2,unlocked.length)*52
 const size=Math.round(Math.min(w*.83,Math.max(rewardHeight?108:130,(h-(compact?400:435)-(large?22:0)-rewardHeight)/.96)))
 const heading=ticket.archive?ticket.day:ticket.target!=null?(score>ticket.target?'Beat '+ticket.target:'Target '+ticket.target):ticket.challenge?'Challenge':cap(ticket.mode)
 const summary=result.captured?'Hex captured':score===100?'Perfect':score>=80?'Great round':score>0?'Round complete':'The wind changed'
 const headingText=result.captured?summary:heading+' · '+summary
 return <View testID="results" style={{flex:1,backgroundColor:navy}}>
  <SkyWorld world={save.world} flight={false}/>
  <LinearGradient colors={['#0B193FA6','#071B3319','#0D203BDC',navy]} locations={[0,.25,.49,.635]} style={fill}/>
  <Titlebar label={titles[ticket.id]} back={()=>go(ticket.visit?'Visit':'Play')}/>
  <ScrollView contentContainerStyle={{flexGrow:1,paddingHorizontal:16,paddingBottom:4,gap:compact?2:6,justifyContent:'space-evenly'}}>
   <View style={center}>
    <T color={result.captured?'#FFDE69':white} title size={short?16:19} style={{textShadowColor:ink,textShadowRadius:4,textShadowOffset:{width:0,height:1}}}>{headingText}</T>
    <View style={{width:size,height:size*.87,alignItems:'center'}}>
      <TerraceBase world={save.world} size={size}/>
      <View style={{position:'absolute',width:size*.39,height:size*.079,top:size*.57,borderRadius:size,backgroundColor:'#31182755'}}/>
      <View style={{top:-size*.024}}>
        <Character portrait custom={wornKeeper(save)?.art} role={save.role} skin={save.skin} width={size*.68} cheer={score>=70}/>
        <Pin save={save} size={Math.round(size*.223)}/>
      </View>
    </View>
    <View style={{...row,gap:7,paddingLeft:8,paddingRight:18,paddingVertical:1,borderRadius:40,backgroundColor:ink,borderColor:'#FAD272',borderWidth:2,marginTop:-size*.088}}>
     <Pic name="icons/medal" size={short?37:51}/><Tally end={score} quiet={ticket.id==='scale'} size={compact?37:short?45:53}/><T color={white} size={19}>/ 100</T>
    </View>
   </View>
   <View style={{...center,gap:short?5:10}}>
    <View testID="result-stats" style={{...center,width:'100%',maxWidth:398,gap:short?5:10,
       ...(unlocked.length?{backgroundColor:'#081C38ED',paddingVertical:short?5:8,borderRadius:14}:{})}}>
     {!ticket.visit&&<T size={compact?18:22} title color={white}>{rank} · Best {record?.best??score}</T>}
     {!ticket.archive&&!ticket.visit&&<View accessibilityRole="progressbar" accessibilityLabel={translate(save.locale,rank)} accessibilityValue={{now:Math.round(ratio*100),min:0,max:100}}
       testID="rank-progress" style={{width:'81%',height:10,backgroundColor:'#243F60',borderRadius:6,overflow:'hidden'}}>
       <View style={{width:(100*ratio)+'%' as `${number}%`,height:10,backgroundColor:'#43DDB1',borderRadius:6}}/>
     </View>}
     {!ticket.archive&&!ticket.visit&&!!next&&!compact&&<T verbatim size={15} color="#C4DEF1">{translate(save.locale,ranks[i+1])} · {xp} / {next} XP</T>}
     {ticket.visit?<T size={16} color={gold}>Unranked</T>:ticket.archive?<T size={16} color={gold}>Archive</T>:<T size={compact?15:17} color={gold}>Level {heroLevel(save.xp)}   +{10+Math.ceil(score*.6)} XP   ·   +1 scout</T>}
     {unlocked.length>1&&<T verbatim title size={compact?14:16} color="#69E6C3" testID="outfit-total">
       {{en:'New collections',bs:'Nove kolekcije',hr:'Nove kolekcije',sr:'Нове колекције'}[save.locale]} · {unlocked.length} ↓
     </T>}
    </View>
     {unlocked.map(world=>{
       const family=collections[world]
       const award={en:'4 outfits earned',bs:'4 nova odijela',hr:'4 nove odore',sr:'4 нове одоре'}[save.locale]
       return <Tap key={world} testID={'outfit-earned-'+world} verbatim label={family.title+', '+award}
         onPress={()=>go('Earned/'+world)} style={{width:'100%',maxWidth:398,backgroundColor:'#174567',
         borderWidth:1,borderColor:'#4495AD',borderRadius:14,minHeight:50,justifyContent:'center'}}>
         <View style={{...row,paddingHorizontal:6,gap:6}}>
           <View style={{...row,paddingLeft:5}} pointerEvents="none">
             {family.looks.slice(0,4).map(x=><Pic key={x.id} name={x.pet} size={compact?27:34} style={{marginLeft:-5}}/>)}
           </View>
           <View accessibilityLiveRegion="polite" style={{...center,flex:1,paddingVertical:4}}>
             <T title verbatim size={compact?15:17} color={gold}>{family.title}</T>
             <T verbatim color={white} size={15}>{award}</T>
           </View>
           <ArrowFace size={34} forward/>
         </View>
       </Tap>
     })}
     {ticket.id==='nobody'&&ticket.challenge&&<T size={15} color="#C4DEF1">This challenge uses estimated hands.</T>}
   </View>
  </ScrollView>
  <View style={{paddingHorizontal:17,paddingBottom:short?4:14,gap:short?0:5}}>
    <View style={row}>
     {found>0&&<>
       <Tap face="blue" label={translate(save.locale,'The Atlas')+' · +'+found} testID="result-atlas" onPress={()=>go('Atlas')} style={{...center,flex:1.24}}>
        <View style={{...row,gap:5}}>
         <Pic name="icons/map" size={compact?28:33}/>
         <T title size={short?16:18} color={white}>The Atlas</T>
         <T title size={short?16:18} color={gold}>+{found}</T>
        </View>
       </Tap>
       <View style={{width:6}}/>
     </>}
     <Tap face="blue" label="Share" testID="share" onPress={share} style={{...center,flex:1}}>
       <T title size={short?17:20} color={white}>{found>0?'Share':ticket.mode==='duel'?'Challenge a friend':'Share this round'}</T>
     </Tap>
    </View>
    <CTA testID="retry" label={ticket.archive?'Witlands Plus':ticket.mode==='daily'?'Play endless':'Play again'} onPress={again}/>
    <Tap testID="result-return" face="slate" label={ticket.visit?'Back to island':pick?'Pick a hero':'Back to map'} onPress={()=>go(ticket.visit?'Visit':pick?'Pick':'Map')} style={center}><T color={pick?gold:white} title={pick}>{ticket.visit?'Back to island':pick?'Pick a hero':'Back to map'}</T></Tap>
  </View>
 </View>
}
