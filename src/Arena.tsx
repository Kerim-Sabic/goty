import React,{memo,useEffect,useRef,useState} from 'react'
import {Animated,Easing,Dimensions,Keyboard,Platform,TextInput,View} from 'react-native'
import {HouseLights} from './HouseLights'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {ArrowFace,IconFace,T,Pic,Tap,CTA,Screen,fill,center,row,spread,useScreen,gold,ink,white} from './ui'

const audience:number[][]=require('../assets/grandstand/seats.json')
type Patch={id:number,x:number,y:number,w:number,h:number,atlas:number[],rank:number}
const crowd:{people:Patch[],order:number[]}=require('../assets/crowd/crowd.json')
const sunny=crowd.order.map(id=>crowd.people.find(p=>p.id===id)!)
const dark='#071830'
const honey='#FFD15B',mint='#73EAD2'
const scoring={
 en:['Score','Average score'],bs:['Bodovi','Prosječni rezultat'],
 hr:['Bodovi','Prosječni rezultat'],sr:['Поени','Просечан резултат']
}

// The gold portion follows the hands actually raised. Mint is the awarded
// value from the start, so a partial count never implies a different score.
function SplitBar({hands,shown}:{hands:number,shown:number}){
 return <View testID="arena-split" pointerEvents="none" accessible={false} aria-hidden
    style={{width:'100%',height:5,borderRadius:3,overflow:'hidden',backgroundColor:'#344460'}}>
   <View style={{position:'absolute',left:0,height:5,width:`${Math.min(hands,shown)}%`,backgroundColor:honey}}/>
   <View style={{position:'absolute',right:0,height:5,width:`${100-hands}%`,backgroundColor:mint}}/>
 </View>
}

const words={
 en:{title:'Nobody Said That',back:'Back',calm:'Calm',hint:'Fewer hands, more points',info:'How the estimate works',estimate:'Estimate',zero:'Nobody!',timeout:'Time’s up',skip:'Passed',hand:'hand',hands:'hands'},
 bs:{title:'Niko to nije rekao',back:'Nazad',calm:'Bez sata',hint:'Manje ruku, više bodova',info:'Kako radi procjena',estimate:'Procjena',zero:'Niko!',timeout:'Vrijeme je isteklo',skip:'Preskočeno',hand:'ruka',hands:'ruku'},
 hr:{title:'Nitko to nije rekao',back:'Natrag',calm:'Bez sata',hint:'Manje ruku, više bodova',info:'Kako radi procjena',estimate:'Procjena',zero:'Nitko!',timeout:'Vrijeme je isteklo',skip:'Preskočeno',hand:'ruka',hands:'ruku'},
 sr:{title:'Нико то није рекао',back:'Назад',calm:'Без сата',hint:'Мање руку, више поена',info:'Како ради процена',estimate:'Процена',zero:'Нико!',timeout:'Време је истекло',skip:'Прескочено',hand:'рука',hands:'руку'}
}
export function handText(n:number,locale:Locale){
 const l=words[locale],last=n%10
 if(locale==='en')return n+' '+(n===1?l.hand:l.hands)
 const few=n%100<11||n%100>14
 return n+' '+(few&&last===1?l.hand:few&&last>=2&&last<=4?(locale==='sr'?'руке':'ruke'):l.hands)
}

// Respect the already resized Android host and the visual viewport above mobile
// Safari's keyboard. Applying both adjustments to a resized host would double it.
export function useArenaHeight(h:number){
 const [available,set]=useState(Infinity)
 useEffect(()=>{
   if(Platform.OS==='web'){
     const viewport=window.visualViewport
     if(!viewport)return
     const change=()=>set(Math.round(viewport.height))
     change()
     viewport.addEventListener('resize',change)
     return ()=>viewport.removeEventListener('resize',change)
   }
   const open=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillShow':'keyboardDidShow',event=>{
     set(Math.min(event.endCoordinates.screenY,Dimensions.get('screen').height-event.endCoordinates.height))
   })
   const close=Keyboard.addListener('keyboardDidHide',()=>set(Infinity))
   return ()=>{open.remove();close.remove()}
 },[])
 return Math.min(h,available)
}

// One clock drives shoulder lifts, a small overshoot and two settling arcs.
// The scattered seat order keeps partial reveals spread across every row.
const start=(i:number,n:number)=>.025+(.13+Math.min(.44,n*.022))*Math.pow(i/Math.max(1,n-1),1.14)
const People=memo(function People({day,scene,hands,t}:{day:boolean,scene:number,hands:number,t:Animated.Value}){
 return <View testID="crowd-hands" pointerEvents="none" style={fill}>
  {audience.slice(0,hands).map(([x,y,u],i)=>{
    const at=start(i,hands),scale=scene/1200
    const track=[at,at+.072,at+.142,at+.219,at+.284,at+.36]
    const value=(outputRange:number[])=>t.interpolate({inputRange:track,outputRange,extrapolate:'clamp'})
    const opacity=value([0,1,1,1,1,1])
    if(day){
      const p=sunny[i],[ax,ay]=p.atlas
      return <Animated.View testID={'seat-'+i} key={p.id} style={{position:'absolute',overflow:'hidden',opacity,
        top:scene*.37+p.y*scale,left:p.x*scale,width:p.w*scale,height:p.h*scale,
        transform:[{translateY:value([4,-1,0.6,-.3,.1,0])}]}}>
       <Pic name="crowd/hands" size={1024*scale} style={{position:'absolute',left:-ax*scale,top:-ay*scale}}/>
      </Animated.View>
    }
    const unit=u*scene,dir=x>.90?-1:1
    const angle=[-40,5,24,8,17,13].map(deg=>(deg*dir+(i%5-2)*2)+'deg')
    return <Animated.View testID={'seat-'+i} key={i} style={{position:'absolute',opacity,
      left:x*scene+unit*(dir===1?-.31:-1),top:y*scene*1.5-unit*1.17,
      transform:[{translateY:value([unit*.66,unit*.12,-unit*.13,unit*.04,-unit*.016,0])},
       {rotate:t.interpolate({inputRange:track,outputRange:angle,extrapolate:'clamp'})},
       {scale:value([.36,.88,1.12,.966,1.02,1])}]}}>
      <Pic name="icons/hand" size={unit*.91} style={{height:unit*1.24}}/>
    </Animated.View>
  })}
 </View>
})

// A perfect answer leaves every seat down. The glow follows the crowd cue,
// with a pair of little crowns bouncing above the sign instead of any hands.
function Ovation({clock,size,still}:{clock:Animated.Value,size:number,still:boolean}){
 const glow=still?.24:clock.interpolate({inputRange:[0,.18,.43,.67,1],outputRange:[0,.57,.17,.36,.17]})
 return <>
   <Animated.View pointerEvents="none" style={{...fill,opacity:glow}}>
     <LinearGradient colors={['#FFD77000','#FFBA3155','#FFF3AA00']} style={fill}/>
   </Animated.View>
   {[-1,1].map(d=>
    <Animated.View key={d} style={{position:'absolute',top:size*.19,left:size*(.45+.223*d),
       transform:[{rotate:(d*16)+'deg'},
        {translateY:still?0:clock.interpolate({inputRange:[0,.15,.33,.53,.69,1],
          outputRange:[5,-size*.033,1,-size*.013,0,0]})},
        {scale:still?1:clock.interpolate({inputRange:[0,.14,.31,.5,1],outputRange:[0,1.18,.89,1.03,1]})}]}}>
     <Pic name="icons/crown" size={size*.1}/>
    </Animated.View>)}
 </>
}

type ArenaProps={
 question:string,hands?:number,children:React.ReactNode,clock:string,round:string,points:number,
 exit?:()=>void,info?:()=>void,answer?:string,active?:boolean,locale?:Locale,day?:boolean,
 noAnswer?:'skip'|'timeout',feedback?:React.ReactNode,dispute?:React.ReactNode,announce?:string
}

// The words in so many lines that the longest line is as short as it can be, and of those
// the most even split, so that no line is left with a single short word.
function balance(terms:string[],count:number){
 let best=[terms.join(' ')],cost=Infinity
 const walk=(from:number,left:number,lines:string[])=>{
   if(left===1){
     const all=[...lines,terms.slice(from).join(' ')]
     const uneven=Math.max(...all.map(l=>l.length))+all.reduce((sum,l)=>sum+l.length*l.length,0)/1e5
     if(uneven<cost){cost=uneven;best=all}
     return
   }
   for(let i=from+1;i<=terms.length-left+1;i++)walk(i,left-1,[...lines,terms.slice(from,i).join(' ')])
 }
 if(count>1&&terms.length>=count)walk(0,count,[])
 return best
}
// A sign reads in two lines while its letters stay a readable size. A long question on a
// narrow phone takes a third line instead of shrinking. room is the height the letters may fill.
function fitSign(text:string,width:number,compact:boolean,large:boolean,room=Infinity){
 const terms=text.split(' ')
 const density=/[Ѐ-ӿ]/.test(text)?1.70:1.83
 const size=(lines:string[])=>Math.min(compact?(large?25:22):width*(lines.length===1?.135:.109),
   width*density/Math.max(...lines.map(l=>l.length)),room/(lines.length*1.09))
 let lines=text.length>14&&terms.length>1?balance(terms,2):[text]
 if(size(lines)<(compact?17:15)+(large?2:0)&&terms.length>2){
   const three=balance(terms,3)
   if(size(three)>size(lines))lines=three
 }
 return {lines,font:Math.max(compact?14:12,Math.floor(size(lines)))}
}
function Marquee({text,color,width,compact=false,room}:{text:string,color:string,width:number,compact?:boolean,room?:number}){
 const {large}=useScreen()
 const {lines,font}=fitSign(text,width,compact,large,room)
 // One line to spare beside the clock, where a wide line may still wrap.
 return <T testID="arena-marquee" title lines={compact?lines.length+1:Math.max(2,lines.length)} color={color}
    style={{fontSize:font,lineHeight:Math.ceil(font*(compact?1.2:1.07)),letterSpacing:-font*.028,
    textShadowColor:ink,textShadowRadius:2,textShadowOffset:{width:0,height:2}}}>{lines.join('\n')}</T>
}

// A single reflection crosses the glass after the last hands go up.
// Its own transform leaves the 100 crowd patches and marquee text untouched.
function SignLight({size}:{size:number}){
 const shine=useRef(new Animated.Value(0)).current
 useEffect(()=>{
   const run=Animated.timing(shine,{toValue:1,duration:1190,delay:650,easing:Easing.inOut(Easing.quad),useNativeDriver:Platform.OS!=='web'})
   run.start()
   return ()=>run.stop()
 },[shine])
 return <View pointerEvents="none" style={{position:'absolute',top:size*.152,left:size*.19,width:size*.62,height:size*.174,overflow:'hidden',borderRadius:size*.012}}>
  <Animated.View style={{position:'absolute',width:size*.34,height:size*.34,top:-size*.085,transform:[
    {translateX:shine.interpolate({inputRange:[0,1],outputRange:[-size*.43,size*.72]})},{rotate:'22deg'}
  ]}}>
   <LinearGradient start={{x:0,y:0}} end={{x:1,y:0}} colors={['#FFEFB500','#FFF6D440','#FFF6D40B','#FFFFFA30','#FFF6D400']} locations={[0,.49,.50,.64,1]} style={fill}/>
  </Animated.View>
 </View>
}
function Stage({height,day=false,locale='en',question,clock,info,hands,noAnswer,answer,feedback,dispute,announce}:Omit<ArenaProps,'children'|'round'|'points'> & {height:number}){
 const {w,reduced,calm,large}=useScreen(),copy=words[locale]
 const reveal=hands!==undefined||!!noAnswer
 const n=hands??0
 const t=useRef(new Animated.Value(reduced?1:0)).current
 const [shown,count]=useState(reduced?n:0)
 const [loaded,paint]=useState(0)
 const arenaReady=React.useCallback(()=>paint(value=>value|1),[])
 const dayReady=React.useCallback(()=>paint(value=>value|2),[])
 const raisingCurtain=Platform.OS==='web'&&(!(loaded&1)||(day&&!(loaded&2)))
 useEffect(()=>{
   if(!reveal||reduced||noAnswer){t.setValue(reduced?1:0);count(n);return}
   t.setValue(0)
   // Keyboard dismissal can detach all interpolation nodes while the scene is
   // being resized. Keep the reveal clock independent of that native graph.
   const origin=performance.now()
   let current=0,frame=0
   count(0)
   const advance=()=>{
     const value=Math.min(1,(performance.now()-origin)/860)
     t.setValue(value)
     const before=current
     while(current<n&&value>=start(current,n)+.046)current++
     if(before!==current)count(current)
     if(value<1)frame=requestAnimationFrame(advance)
   }
   frame=requestAnimationFrame(advance)
   return ()=>cancelAnimationFrame(frame)
 },[t,reduced,n,reveal,noAnswer])

 const compact=height<390
 const hintHeight=feedback?48:reveal&&answer&&answer.length>20?(large?72:60):44
 const scene=Math.min(w,Math.max(0,(height-hintHeight)/1.218))
 const banner=noAnswer?copy[noAnswer]:reveal?(n?handText(shown,locale):copy.zero):question
 const badge=reveal?'+'+(noAnswer?0:100-n):calm?copy.calm:clock
 const urgent=!reveal&&!calm&&/^0:0[0-5]$/.test(clock)
 const clockView=<View style={{...center,minWidth:compact?68:83,borderRadius:12,borderWidth:1,
   borderColor:urgent?'#FFB9A7':'#BDD1E955',paddingVertical:3,paddingHorizontal:9,
   backgroundColor:urgent?'#90253A':reveal&&!noAnswer?mint:'#142943'}}>
   <T testID="arena-clock" title color={reveal&&!noAnswer?ink:'#FFF9EB'} size={compact?17:20} style={{lineHeight:compact?22:25}}>{badge}</T>
 </View>
 const bar=hands!==undefined&&!noAnswer?<SplitBar hands={hands} shown={reduced?n:shown}/>:null
 // Beside the clock the sign is as tall as its lines, and the stand below gives way.
 const asked=compact?fitSign(banner,w-112,true,large):null
 const signHeight=asked?Math.max(50,asked.lines.length*Math.ceil(asked.font*1.2)+6):50
 const sign=compact?<View style={{...row,paddingHorizontal:10,gap:7,minHeight:signHeight}}>
    <View style={{flex:1}}><Marquee text={banner} color={reveal?honey:white} width={w-112} compact/></View>
    {clockView}
    {bar&&<View style={{position:'absolute',left:14,right:14,bottom:0}}>{bar}</View>}
 </View>:null
 const infoButton=info&&<Tap label={copy.info} quiet testID="nobody-info" onPress={info} style={{...center,paddingHorizontal:6}}>
   <View style={{...row,gap:6}}>
    {!reveal&&<Pic name="icons/hand" size={23}/>}
    <T color={reveal?'#CDE8FF':white} size={reveal?15:16} lines={1}>{reveal?copy.estimate:copy.hint}</T>
    <IconFace size={28}><T title size={15} color={white} style={{fontSize:15,lineHeight:17}}>i</T></IconFace>
   </View>
 </Tap>
 const available=height-(compact?signHeight:0)
 const s=compact?Math.min(w,Math.max(0,(available-hintHeight)/.81)):scene
 const pulse=reduced?1:t.interpolate({inputRange:[0,.16,.31,.56,1],outputRange:[.75,1.1,.97,1,1]})
 return <View style={{height,overflow:'hidden'}}>
  {sign}
  <View style={{flex:1,overflow:'hidden'}}>
   {s>60&&<View style={{width:s,height:s*1.5,alignSelf:'center',top:compact?-s*.41:0}}>
    {raisingCurtain&&<HouseLights/>}
    <View testID="arena-art" pointerEvents="none" style={{...fill,opacity:raisingCurtain?0:1}}>
     <Pic name="grandstand/arena" size={s} onLoad={arenaReady} style={{height:s*1.5}}/>
     {day&&<Pic name="crowd/stadium" size={s} onLoad={dayReady} style={{position:'absolute',height:s*.9,top:s*.37}}/>}
    </View>
    <LinearGradient colors={[dark,'#07183000']} style={{position:'absolute',width:'100%',top:compact?s*.41:0,height:s*(compact?.062:.118)}}/>
    {!compact&&<>
     {hands===0&&<Ovation clock={t} size={s} still={reduced}/>}
     {reveal&&!noAnswer&&!reduced&&!calm&&<SignLight size={s}/>}
     <Animated.View style={{position:'absolute',top:s*.148,left:s*.182,width:s*.636,height:s*.186,...center,transform:[{scale:hands===0?pulse:1}]}}>
       <Marquee text={banner} color={reveal?honey:white} width={s*.62} room={s*.167}/>
     </Animated.View>
     {bar&&<View style={{position:'absolute',top:s*.298,width:s*.52,alignSelf:'center'}}>{bar}</View>}
     <View style={{position:'absolute',top:s*.343,alignSelf:'center'}}>{clockView}</View>
    </>}
    {reveal&&n>0&&<People day={day&&!raisingCurtain} scene={s} hands={n} t={t}/>}
    {s<w-1&&<LinearGradient pointerEvents="none" colors={[dark,"#07183000","#07183000",dark]} locations={compact?[0,.074,.926,1]:[0,.048,.952,1]}
      start={{x:0,y:0}} end={{x:1,y:0}} style={fill}/>}
   </View>}
   <LinearGradient colors={['#07183000',dark,dark]} locations={[0,.6,1]} pointerEvents="none"
    style={{position:'absolute',width:'100%',height:Math.min(available,95),bottom:-2}}/>
   {compact&&available<45?null:<View style={{position:'absolute',left:9,right:9,bottom:0,...row,gap:5}}>
     {feedback??(reveal?<><View accessible accessibilityLiveRegion="polite" aria-live="polite" style={{flex:1,paddingLeft:6}} accessibilityLabel={announce}>
      {dispute??<T title testID="arena-answer" color={gold} size={answer&&answer.length>20?16:large?18:21} lines={3} style={{textAlign:'left'}}>{answer}</T>}
     </View>{infoButton}</>:infoButton)}
   </View>}
  </View>
 </View>
}

export function Arena({children,points,round,exit,active=true,...props}:ArenaProps){
 const screen=useScreen(),{h,large}=screen
 const height=useArenaHeight(h)
 const split=screen.w>=550&&height<530
 const panel=split?Math.max(302,Math.min(430,Math.round(screen.w*.54))):screen.w
 const w=split?screen.w-panel:screen.w
 const reveal=props.hands!==undefined||!!props.noAnswer
 const copy=words[props.locale??'en']
 const [scoreLabel,average]=scoring[props.locale??'en']
 const compact=height<500
 const header=compact?46:height<735?56:height<800?62:74
 const [footer,setFooter]=useState(0)
 const stageHeight=split?height-header:Math.max(52,height-header-(footer||146))
 // A short keyboard viewport can linger beyond submission. Keep the
 // accepted answer above a scrollable list and the action within reach.
 const tight=!split&&height<310
 const reserve=tight?106:large?114:108
 const limit=!split&&reveal?Math.max(108,height-header-reserve):undefined
 // A long answer needs the width usually occupied by the estimate link.
 // Before a response Nobody supplies its localized "no answer" fallback.
 // It isn't on screen yet, so don't let its length displace the rules hint.
 const wideAnswer=reveal&&(props.answer?.length??0)*(large?14:12)>w-158
 const headerInfo=!!props.info&&(split||stageHeight<165||!!props.feedback||wideAnswer)
 return <View testID="arena" style={{height,backgroundColor:dark,flexDirection:split?'row':'column'}}>
   <View style={{width:w,flex:1}}>
     <View style={{...spread,paddingTop:compact?0:4,paddingHorizontal:10,height:header}}>
       <Tap label={copy.back} testID="nobody-exit" onPress={exit} style={{...center,width:44,height:44}}><ArrowFace/></Tap>
       <View style={{...center,flex:1,paddingHorizontal:4}}>
        {!compact&&(!headerInfo||w>=380)&&<T title color="#FFF9EB" lines={1} size={w<355&&large?16:w<360||large?18:22}>{copy.title}</T>}
        <T testID="nobody-round" color="#BDD1E9" lines={split?2:1} size={15}
          style={split&&w<320?{fontSize:15,lineHeight:18}:undefined}>{split?round.replace('  ','\n'):round}</T>
       </View>
       {headerInfo&&<Tap quiet testID="nobody-info" label={copy.info} onPress={props.info} style={{...center,width:44,height:44}}>
         <IconFace size={38}><T title size={16} color={white} style={{fontSize:16,lineHeight:18}}>i</T></IconFace>
       </Tap>}
       <View accessible accessibilityLabel={average+' · '+points} style={{...center,minWidth:large?64:56}}>
         <T testID="arena-score-label" verbatim size={15} color="#BDD1E9" style={{lineHeight:large?21:18}}>{scoreLabel}</T>
         <T testID="arena-score" title size={compact?17:20} color="#FFF9EB" style={{lineHeight:compact?22:large?27:24}}>{points}</T>
       </View>
     </View>
     <View style={{flex:1,overflow:'hidden'}}>
       <Screen.Provider value={split?{...screen,w}:screen}>
        <Stage {...props} feedback={split?undefined:props.feedback} info={headerInfo?undefined:props.info} height={stageHeight}/>
       </Screen.Provider>
     </View>
   </View>
   <View onLayout={event=>setFooter(event.nativeEvent.layout.height)}
    style={{width:panel,maxHeight:limit,justifyContent:'center',backgroundColor:split?'#0E2541':dark,
      paddingHorizontal:panel<355?12:18,paddingTop:tight?2:compact?4:7,
      paddingBottom:tight?4:compact?6:height<740?10:16,gap:tight?4:compact?6:10}} pointerEvents={active?'auto':'none'}>
    <Screen.Provider value={{...screen,w:panel,h:height}}>
      {split&&!reveal&&<>
        <T title color={white} size={19} lines={1}>{copy.title}</T>
        <View style={{...row,minHeight:55}}>
          {props.feedback??<T size={15} color={gold}>{copy.hint}</T>}
        </View>
      </>}
      {children}
    </Screen.Provider>
   </View>
 </View>
}

export function AnswerEntry({text,onText,onSubmit,choosing=false,label='Show hands',placeholder='Your answer',status,skip,onSkip}:{
 text:string,onText:(t:string)=>void,onSubmit:()=>void,choosing?:boolean,label?:string,placeholder?:string,status?:string,skip?:string,onSkip?:()=>void
}){
 const {w,h,large}=useScreen()
 const compact=useArenaHeight(h)<480
 const tight=compact&&w<360
 const [focus,focused]=useState(false)
 const disabled=choosing||!text.trim()
 return <>
  <View style={{...row,gap:tight?6:8}}>
   <View style={{flex:1,...row,borderWidth:2,borderRadius:14,backgroundColor:'#FEF7E7',
     borderColor:focus?gold:'#E2B362',boxShadow:focus?'0 0 0 3px #379BEE':undefined,paddingHorizontal:tight?10:14}}>
    <TextInput value={text} testID="answer" accessibilityLabel={placeholder} placeholder={placeholder} onChangeText={onText}
     autoFocus={Platform.OS==='web'&&typeof window!=='undefined'&&!!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches}
     onSubmitEditing={onSubmit} submitBehavior="submit" blurOnSubmit={false}
     selectTextOnFocus onFocus={()=>focused(true)} onBlur={()=>focused(false)}
     maxLength={64} returnKeyType="done" spellCheck={false} autoCorrect={false} autoComplete="off"
     placeholderTextColor="#516172" style={{minWidth:0,flex:1,fontFamily:'Onest',fontSize:large?(tight?18:23):20,color:ink,height:compact?44:49,paddingVertical:0,outlineWidth:0,outlineColor:'transparent'}}/>
   </View>
   {onSkip&&skip&&<Tap face="slate" quiet label={skip} testID="nobody-skip" onPress={onSkip} style={{minHeight:compact?46:50,paddingHorizontal:tight?8:12}}>
    <T title color={white} size={15} lines={1} style={tight&&large?{fontSize:15}:undefined}>{skip}</T>
   </Tap>}
   {compact&&<Tap label={label} disabled={disabled} onPress={onSubmit} testID="answer-submit" style={{...center,width:50,height:48}}>
    <IconFace size={46} active={!disabled}>
     <Pic name="icons/hand" size={30} style={disabled?{opacity:.65}:undefined}/>
    </IconFace>
   </Tap>}
  </View>
  {status&&<T size={16} color="#FFAD9E">{status}</T>}
  {!compact&&<CTA label={label} onPress={onSubmit} disabled={disabled} testID="answer-submit"/>}
 </>
}
