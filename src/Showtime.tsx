import React,{useEffect,useRef,useState} from 'react'
import {Animated,Easing,Platform,ScrollView,Text,TextInput,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {useArenaHeight} from './Arena'
import {center,fill,Pic,row,spread,T,Tap,useScreen,white} from './ui'
import {rarity} from './rareCopy'
import {answerMoment} from './answerCue'
import {showCopy} from './showCopy'
import type {Locale} from '../packages/game-core/common'
import type {NobodyResult,NobodyPick} from '../packages/game-core/nobody'
import easy from '../content/nobody/discovery/sparks.json'
import plus from '../content/nobody/discovery/sparks-plus.json'

const sparks=new Map([...easy,...plus].map(a=>[a.id,a]))
const night='#0B0C24',ivory='#FFFAEA',brass='#FFD47B',mist='#BDC1E3',aqua='#78EED6'
const native=Platform.OS!=='web'
type Props={
 locale:Locale,id:string,question:string,mode:string,index:number,total:number,seconds:number,points:number,
 result:NobodyResult|null,matched:boolean,bank?:NobodyPick,tries:number,three:boolean,
 reviewing:false|'bank'|'compare',canBeat:boolean,canAdvance:boolean,higher:number,exit:()=>void,info:()=>void,compare:()=>void,
 beat:()=>void,keep:()=>void,finish:()=>void,nextLabel:string,extra?:()=>void,extraLabel:string,
 text:string,edit:(v:string)=>void,submit:()=>void,placeholder:string,choosing:boolean,pass:()=>void,
 feedback?:React.ReactNode,dispute?:React.ReactNode,note?:string,field?:{note:Record<Locale,string>,source:string}
}

function Star({size=12,color=brass}:{size?:number,color?:string}){
 return <Text accessible={false} aria-hidden style={{fontSize:size*1.28,color,lineHeight:size*1.43,textAlign:'center'}}>✦</Text>
}

// All motion decorates the stage. Prompts and measured scores stay fixed.
function Stage({width,height,mood}:{width:number,height:number,mood:'host'|'ovation'|'think'}){
 const {reduced,calm}=useScreen()
 const t=useRef(new Animated.Value(0)).current
 useEffect(()=>{
  if(reduced||calm)return
  const show=Animated.loop(Animated.sequence([1,0].map(toValue=>Animated.timing(t,{
    toValue,duration:1450,easing:Easing.inOut(Easing.sin),useNativeDriver:native
  }))))
  show.start()
  return ()=>show.stop()
 },[calm,reduced,t])
 if(height<78)return null
 const w=Math.min(width,height*2.17),h=Math.min(height,w*.563)
 return <View accessible={false} aria-hidden pointerEvents="none" testID="arena-art" style={{alignSelf:'center',width:w,height:h,overflow:'hidden'}}>
   {(['host','think','ovation'] as const).map(key=>
    <Pic key={key} name={'grandstand/'+key} size={w} fit="cover" style={{position:'absolute',height:h,opacity:key===mood?1:0}}/> )}
   <LinearGradient colors={[night,'#0B0C2400','#0B0C2400',night]} locations={[0,.11,.79,1]} style={fill}/>
   {w<width-1&&<LinearGradient start={{x:0,y:0}} end={{x:1,y:0}} colors={[night,'#0B0C2400','#0B0C2400',night]} locations={[0,.15,.85,1]} style={fill}/>}
   {!calm&&!reduced&&[[.14,.6],[.85,.42],[.3,.2],[.94,.7],[.074,.34],[.73,.14]].map(([x,y],i)=>
    <Animated.View key={i} style={{position:'absolute',top:y*h,left:x*w,opacity:t.interpolate({inputRange:[0,1],outputRange:i%2?[.2,.88]:[.8,.1]}),
      transform:[{translateY:t.interpolate({inputRange:[0,1],outputRange:[0,i%2?-6:4]})}]}}>
     <Star size={i%3===0?9:6} color="#FFF6AD"/>
    </Animated.View>)}
 </View>
}

function Gold({label,a11y,onPress,testID,disabled=false,tight=false}:{label:string,a11y?:string,onPress:()=>void,testID:string,disabled?:boolean,tight?:boolean}){
 const active=!disabled,h=tight?46:58
 return <Tap verbatim testID={testID} label={a11y??label} onPress={onPress} disabled={disabled}
  style={{height:h,borderRadius:17,...(active?{}:{opacity:1}),...center}}>
   <View style={{height:h,borderRadius:17,backgroundColor:active?'#A65422':'#503647',...center}}>
   <LinearGradient pointerEvents="none" colors={active?['#FFE797','#FFB637']:['#E0C389','#B89964']}
     style={{...fill,bottom:active?4:2,borderWidth:1.4,borderColor:active?'#FFF2BC':'#E1C58A',borderRadius:17}}/>
   <View style={{...row,gap:9,marginBottom:3,paddingHorizontal:8}}>
    {active&&!tight&&<Star color="#572C17" size={15}/>}
    <T title verbatim size={tight?17:20} color={active?'#341D1A':'#3B2A27'} lines={2} style={{flexShrink:1}}>{label}</T>
   </View>
   </View>
 </Tap>
}
function Heading({text}:{text:string}){
 return <View style={{...row,gap:10}}>
  <View style={{height:1,width:23,backgroundColor:'#82613E'}}/><Star size={9}/>
  <T title verbatim size={15} color={brass} style={{letterSpacing:1.1,flexShrink:1}}>{text.toUpperCase()}</T>
  <Star size={9}/><View style={{height:1,width:23,backgroundColor:'#82613E'}}/>
 </View>
}

function Entry({p,tight}:{p:Props,tight:boolean}){
 const {large,calm}=useScreen()
 const s=showCopy[p.locale],ref=useRef<React.ComponentRef<typeof TextInput>>(null)
 const [focused,focus]=useState(false)
 const disabled=p.choosing||!p.text.trim()
 return <View style={{gap:tight?6:12}}>
  <View style={{...row,gap:6}}>
   <View style={{...row,flex:1,borderWidth:1.5,borderRadius:16,backgroundColor:focused?'#272947':'#1B1D38',
     borderColor:focused?brass:'#666688',paddingLeft:16,boxShadow:focused?'0 0 0 3px #FFCC5C1F':undefined}}>
    <TextInput ref={ref} testID="answer" accessibilityLabel={p.placeholder} placeholder={p.placeholder}
      value={p.text} onChangeText={p.edit} onSubmitEditing={p.submit} submitBehavior="submit" blurOnSubmit={false}
      autoFocus={!native&&typeof window!=='undefined'&&!!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches}
      onFocus={()=>focus(true)} onBlur={()=>focus(false)} selectTextOnFocus maxLength={64}
      autoComplete="off" autoCorrect={false} spellCheck={false} returnKeyType="done"
      placeholderTextColor="#ADAFCF" style={{flex:1,minWidth:0,height:tight?44:56,paddingVertical:0,color:white,fontFamily:'Onest',fontSize:large?22:20,outlineWidth:0}}/>
    {p.text.length>0&&<Tap testID="rare-clear" label={s.clear} verbatim quiet onPress={()=>{p.edit('');ref.current?.focus()}} style={{width:44,height:44,...center}}>
     <T size={23} color={mist}>×</T>
    </Tap>}
   </View>
   {calm&&!p.bank&&<Tap testID="nobody-skip" label={s.skip} verbatim onPress={p.pass} style={{minHeight:44,...center,paddingHorizontal:4}}>
     <T color={mist} size={15} verbatim>{s.skip}</T>
   </Tap>}
   {tight&&<View style={{width:56}}><Gold label="→" a11y={s.check} disabled={disabled} testID="answer-submit" onPress={p.submit} tight/></View>}
  </View>
  {!tight&&<Gold label={s.check} disabled={disabled} testID="answer-submit" onPress={p.submit}/>}
 </View>
}

function Score({p,tight}:{p:Props,tight:boolean}){
 const {calm,large,reduced}=useScreen()
 const s=showCopy[p.locale],r=p.result!,pick=r.pick,last=r.tried?.at(-1)
 const v=useRef(new Animated.Value(reduced||calm?1:0)).current
 useEffect(()=>{
  if(reduced||calm)return
  const anim=Animated.timing(v,{toValue:1,duration:540,easing:Easing.out(Easing.cubic),useNativeDriver:native})
  anim.start()
  return ()=>anim.stop()
 },[calm,reduced,v])
 if(!pick)return <View style={{...center,gap:4}}>
   <T testID="arena-answer" title color={ivory} size={25} verbatim>{calm?s.skip:s.time}</T>
   {p.dispute}
 </View>
 const banked=p.reviewing==='bank'
 const recent=r.tried&&(r.tried.length>1||banked)
 const accent=r.score>=81?brass:aqua
 const lastBest=!banked&&last?.qid===pick.qid
 const size=tight?60:large?78:88
 return <View style={{gap:tight?4:10}} accessibilityLiveRegion="polite" aria-live="polite">
  <View style={{...row,gap:tight?12:16}}>
   <View style={{flex:1,gap:3}}>
    <T testID="arena-answer" title verbatim color={ivory} size={tight?19:pick.name.length>19?22:30} style={{textAlign:'left'}}>{pick.name}</T>
    <View testID="discovery-tier" style={{gap:1}}>
     <T title verbatim color={accent} size={tight?15:18} style={{textAlign:'left'}}>{(p.matched?s.matched+' · ':'')+rarity(p.locale,r.score)}</T>
     <T verbatim color={mist} size={15} style={{textAlign:'left'}}>{'100 − '+pick.hands+' = '+r.score}</T>
    </View>
   </View>
   <View style={{width:size,height:size,borderRadius:size,borderWidth:1.5,borderColor:accent,padding:4}}>
    <LinearGradient colors={r.score>=81?['#564235','#2F1E2D']:['#1B4654','#162038']} style={{...center,flex:1,borderRadius:size}}>
     <T testID="rare-points" title size={tight?25:35} color={accent} style={{lineHeight:tight?32:43}}>{r.score}</T>
    </LinearGradient>
   </View>
  </View>
  <View testID="arena-split" style={{...row,gap:3}}>
   {Array.from({length:20},(_,i)=><Animated.View key={i} style={{flex:1,height:tight?5:8,borderRadius:4,
     opacity:v.interpolate({inputRange:[i/21,(i+1)/21],outputRange:[.18,1],extrapolate:'clamp'}),
     backgroundColor:i*5<r.score?(i>15?brass:aqua):'#3A385D'}}/>)}
  </View>
  {recent&&<View style={{gap:3}}>
    <T verbatim testID="rare-change" color={lastBest?brass:mist} size={16} title>{lastBest?s.gain:!banked&&last?.hands===pick.hands?s.tie:s.lost}</T>
    {r.tried!.map((x,i)=><View key={x.qid} style={{...spread,gap:6}}>
      <T verbatim color={x.qid===pick.qid?aqua:mist} size={15} style={{flex:1,textAlign:'left'}}>{i+1+'   '+x.name}</T>
      <T title color={x.qid===pick.qid?aqua:ivory} size={16}>{100-x.hands}</T>
    </View>)}
  </View>}
 </View>
}
function Discoveries({p}:{p:Props}){
 const {result,locale,field,note}=p,s=showCopy[locale]
 const [expanded,show]=useState(false)
 const fact=field?.note[locale]??note
 return <View testID="nobody-missed" style={{gap:6}}>
   {fact&&<Tap verbatim label={s.fact+' '+fact} testID="discovery-note" onPress={()=>show(!expanded)}
    style={{paddingHorizontal:14,paddingVertical:10,borderRadius:16,backgroundColor:'#222343',gap:4}}>
     <View style={spread}>
       <T verbatim title size={16} color={brass}>{s.fact}</T>
       {field&&<T size={17} color={brass}>{expanded?'−':'+'}</T>}
     </View>
     <T testID="discovery-fact" verbatim size={16} color={ivory} style={{textAlign:'left'}}>{fact}</T>
     {expanded&&field&&<T verbatim size={15} color={mist} style={{textAlign:'left'}}>{s.source+' · '+field.source.split('/')[2]}</T>}
   </Tap>}
   <View style={{...spread,paddingTop:6}}>
    <T title verbatim size={16} color={ivory} style={{flexShrink:1}}>{s.others}</T>
    <T verbatim size={15} color={mist} testID="nobody-estimate">{s.points}</T>
   </View>
   {result!.missed.map((x,i)=><View key={x.qid} testID={'missed-'+i} style={{...spread,gap:12,minHeight:28}}>
     <T size={16} verbatim color={ivory} style={{flex:1,textAlign:'left'}}>{x.name}</T>
     <View accessible={false} style={{width:'24%',height:5,backgroundColor:'#343552',borderRadius:3}}>
       <View style={{width:`${100-x.hands}%`,height:5,backgroundColor:x.hands<=19?brass:aqua,borderRadius:3}}/>
     </View>
     <T title size={16} color={x.hands<=19?brass:aqua} style={{minWidth:27,textAlign:'right'}}>{100-x.hands}</T>
   </View>)}
 </View>
}

export function Showtime(p:Props){
 const {w,h,calm,large}=useScreen(),height=useArenaHeight(h),s=showCopy[p.locale]
 const [clue,changeClue]=useState(0)
 const cues=p.three?sparks.get(p.id)?.[p.locale]:undefined,cue=cues?.[clue-1]
 const landscape=w>=530&&height<530
 const tight=height<505,compact=height<690
 const size=landscape?Math.round(w*.48):w
 const revealed=!!p.result
 const header=tight?46:compact?52:62
 const pad=size<360?15:size>500?28:22
 const wantsReview=revealed&&(!p.canBeat||!!p.reviewing)
 const reserved=revealed?wantsReview?545:p.tries>1?477:413:(compact?large?446:408:508)+(p.bank?60:0)+(p.feedback?25:0)
 const hero=landscape?Math.min(height-header-(p.bank?116:86),size*.56):Math.max(0,Math.min(w*.563,height-reserved))
 const revealScore=p.result?.score??0
 const moment=p.result&&answerMoment(p.result,p.reviewing==='bank')
 const mood=moment==='rare'||moment==='exceptional'?'ovation':cue||p.feedback||revealed?'think':'host'
 const showMore=p.canBeat&&!p.reviewing
 const urgent=!calm&&p.seconds<=5
 const clock=calm?'∞':'0:'+String(p.seconds).padStart(2,'0')
 const questionSize= (tight?20:compact?25:size>480?36:32) - (p.question.length>54?4:0)
 const hintLabel=!clue?s.hint:clue===1?s.again:s.hide
 const round=p.three?s.three:p.mode+(p.total>1?'   '+(p.index+1)+' / '+p.total:'')
 const bar=<View style={{...spread,height:header,paddingHorizontal:8}}>
    <Tap label={s.back} testID="nobody-exit" onPress={p.exit} style={{width:44,height:44,...center}}>
     <View style={{...center,alignSelf:'center',width:36,height:36,backgroundColor:'#FFFFFF0C',borderRadius:18,borderWidth:1,borderColor:'#FFFFFF30'}}>
      <View style={{height:12,width:12,marginLeft:4,borderLeftWidth:2.5,borderBottomWidth:2.5,borderColor:ivory,transform:[{rotate:'45deg'}]}}/>
     </View>
    </Tap>
    <View style={{flex:1}}>
     <T title verbatim color={ivory} lines={1} size={size<330?17:21} style={size<325&&large?{fontSize:16}:undefined}>{s.title}</T>
     {(!p.three||!tight)&&<T testID="nobody-round" verbatim color={mist} size={15} lines={1}>{round}</T>}
    </View>
    <Tap testID="nobody-info" verbatim label={s.titleInfo} onPress={p.info} style={{...center,width:44,height:44}}>
      <View style={{...center,alignSelf:'center',width:36,height:36,borderRadius:18,borderColor:'#FFFFFF30',backgroundColor:'#FFFFFF0C',borderWidth:1}}>
       <T title color={ivory} size={17}>?</T>
      </View>
    </Tap>
 </View>
 const clockRow=<View style={{...spread,gap:10,minHeight:tight?32:44}}>
    <View style={{...row,gap:6}}>
     <T title testID="arena-clock" color={urgent?'#FF9F83':ivory} size={tight?18:22} verbatim>{clock}</T>
    </View>
    <View style={{flex:1,gap:3,...row,justifyContent:'flex-start'}}>
     {!calm&&Array.from({length:20},(_,i)=><View key={i} style={{flex:1,borderRadius:3,height:i%5===0?12:7,
       backgroundColor:i<p.seconds?urgent?'#FF9169':aqua:'#393A58'}}/>)}
    </View>
    {p.three&&<T verbatim color={mist} title size={16}>{s.turn+' '+(p.tries+1)+'/3'}</T>}
 </View>
 const prompt=<View style={{...center,gap:tight?5:compact?8:14}}>
   {!tight&&<Heading text={p.bank?s.better:s.goal}/>}
   <T testID="arena-marquee" title verbatim color={ivory} size={questionSize} style={{letterSpacing:-.65}}>{p.question}</T>
   {p.bank&&<T verbatim color={aqua} title size={17}>{p.bank.name+'  ·  '+(100-p.bank.hands)}</T>}
 </View>
 const cueButton=cues&&<View style={{...center,gap:3}}>
   {cue&&<T verbatim color={ivory} testID="rare-cue" size={tight?15:18}>{cue}</T>}
   <Tap testID="rare-hint" label={hintLabel} verbatim onPress={()=>changeClue((clue+1)%3)}
     style={{minHeight:44,...center}}>
     <View style={{...row,alignSelf:'center',paddingHorizontal:16,paddingVertical:tight?6:9,gap:8,borderWidth:1,borderRadius:22,borderColor:'#D0B6FF45',backgroundColor:'#2C2447'}}>
      <Star color={brass} size={13}/><T title verbatim color="#E9D3FF" size={16}>{hintLabel}</T>
     </View>
   </Tap>
 </View>
 const actions=<View style={{gap:compact?6:10,paddingTop:compact?4:9}}>
  {showMore&&<Gold testID="rare-beat" label={s.beat+' '+revealScore} disabled={!p.canAdvance} onPress={p.beat} tight={tight}/>}
  <View style={{...row,gap:8}}>
   {showMore&&<Tap label={s.more} verbatim testID="rare-compare" onPress={p.compare} disabled={!p.canAdvance} style={{flex:1.28,minHeight:46,...center}}>
    <T verbatim color={mist} size={15}>{s.more}</T>
   </Tap>}
   {p.extra&&!showMore&&<Tap verbatim label={p.extraLabel} testID="encore-open" disabled={!p.canAdvance} onPress={p.extra} style={{flex:1,...center,minHeight:48,borderColor:'#5F627D',borderWidth:1.5,borderRadius:15}}>
     <T title verbatim size={16} color={ivory}>{p.extraLabel}</T>
   </Tap>}
   <View style={{flex:1.33}}>
    {showMore?<Tap verbatim label={s.keep+' '+revealScore} testID="nobody-next" onPress={p.finish} disabled={!p.canAdvance} style={{...center,minHeight:46,borderColor:'#665C7F',borderWidth:1.5,borderRadius:15}}>
      <T title verbatim size={17} color={ivory}>{s.keep+' '+revealScore}</T>
     </Tap>:<Gold label={p.nextLabel} testID="nobody-next" onPress={p.finish} disabled={!p.canAdvance} tight={compact}/>}
   </View>
  </View>
 </View>
 const stage=<Stage width={size} height={hero} mood={mood}/>
 const score= <View style={{...spread,gap:5}}>
    <T verbatim color={brass} title size={16} style={{textAlign:'left',flex:1}}>{s.estimate}</T>
    <View style={{...row,gap:8}}>
     <T verbatim color={mist} size={15}>{p.three?s.best:s.score}</T>
     <T testID="arena-score" color={ivory} title size={19}>{p.points}</T>
    </View>
 </View>
 return <View testID="arena" style={{width:w,height,backgroundColor:night,flexDirection:landscape?'row':'column'}}>
  <LinearGradient colors={['#0B0C24','#181633','#0B0C24']} locations={[0,.64,1]} style={fill} pointerEvents="none"/>
  <View style={{width:size,...(landscape?{height}:{}),backgroundColor:night}}>
    {bar}
    {landscape?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,justifyContent:'center'}}>
      {stage}
      <View style={{paddingHorizontal:12,paddingBottom:6}}>{prompt}</View>
    </ScrollView>:stage}
  </View>
  <View style={{flex:1,paddingHorizontal:pad,paddingBottom:tight?6:compact?10:20}}>
   {revealed?<React.Fragment key="reveal">
    {score}
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator style={{flex:1}}
      contentContainerStyle={{flexGrow:1,justifyContent:'center',paddingVertical:tight?4:12,gap:compact?8:16}}>
     <Score p={p} tight={tight}/>
     {showMore?<View style={{gap:4}}>
       {!tight&&<View testID="rare-higher" style={{...row,gap:8}}>
          <T title size={compact?16:18} verbatim color={ivory} style={{flexShrink:1}}>{s.higher}</T>
          <T title size={compact?18:22} color={brass}>{p.higher}</T>
        </View>}
       <T size={16} verbatim color={mist}>{s.risk}</T>
     </View>:<>
       {p.result?.pick&&p.higher===0&&<T title color={brass} size={17} verbatim>{s.top}</T>}
       <Discoveries p={p}/>
     </>}
    </ScrollView>
    {actions}
   </React.Fragment>:<>
    {tight&&!landscape&&clockRow}
    <ScrollView keyboardShouldPersistTaps="handled" style={{flex:1}} contentContainerStyle={{flexGrow:1,justifyContent:'center',gap:tight?2:compact?6:14,paddingVertical:4}}>
     {!landscape&&prompt}
     {!compact&&!p.bank&&!p.feedback&&!cue&&<T verbatim size={16} color={mist}>{p.three?s.start:s.rarity}</T>}
     {!p.feedback&&cueButton}
    </ScrollView>
    {(!tight||landscape)&&clockRow}
    {p.feedback&&<View style={{...row,minHeight:tight?46:54,paddingBottom:tight?3:9}}>{p.feedback}</View>}
    <Entry p={p} tight={tight}/>
    {p.bank&&<Tap testID="rare-bank" onPress={p.keep} label={s.enough} verbatim style={{...center,minHeight:44}}>
      <T size={16} title verbatim color={brass}>{s.enough+' · '+(100-p.bank.hands)}</T>
    </Tap>}
   </>}
  </View>
 </View>
}
