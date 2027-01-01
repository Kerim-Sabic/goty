import React,{useEffect,useRef,useState} from 'react'
import {Animated,Easing,Modal,Platform,ScrollView,TextInput,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {useArenaHeight} from './Arena'
import {center,fill,Pic,row,spread,T,Tap,useScreen,white} from './ui'
import {rarity} from './rareCopy'
import {showCopy} from './showCopy'
import {Ocean} from './Ocean'
import type {Locale} from '../packages/game-core/common'
import type {NobodyResult} from '../packages/game-core/nobody'
import easy from '../content/nobody/discovery/sparks.json'
import plus from '../content/nobody/discovery/sparks-plus.json'

const sparks=new Map([...easy,...plus].map(a=>[a.id,a]))
const ink='#062942',light='#D2F6FF',gold='#FFDB72',aqua='#82FFEC'
const native=Platform.OS!=='web'
const shadow={textShadowColor:'#00172FC9',textShadowOffset:{width:0,height:2},textShadowRadius:5}
const rim={backgroundColor:'#002F50A8',borderWidth:1,borderColor:'#B3F6FF8A',borderRadius:24}
type Props={
 locale:Locale,id:string,question:string,mode:string,index:number,total:number,seconds:number,points:number,depth:number,
 result:NobodyResult|null,matched:boolean,canAdvance:boolean,exit:()=>void,info:()=>void,
 finish:()=>void,nextLabel:string,
 text:string,edit:(v:string)=>void,submit:()=>void,placeholder:string,choosing:boolean,pass:()=>void,
 details:boolean,setDetails:(open:boolean)=>void,feedback?:React.ReactNode,dispute?:React.ReactNode,note?:string,field?:{qid:string,note:Record<Locale,string>,source:string}
}

function Launch({onPress,label,disabled,testID,small}:{onPress:()=>void,label:string,disabled?:boolean,testID:string,small:boolean}){
 const height=small?46:55
 return <Tap testID={testID} verbatim quiet label={label} disabled={disabled} onPress={onPress}
   style={{...center,height,backgroundColor:'#AD5008',opacity:1,borderRadius:height/2}}>
   <View style={{...center,paddingHorizontal:small?15:22,height}}>
     <LinearGradient colors={['#FFF2A6','#FFD14B','#FFAD22']} locations={[0,.51,1]}
       style={{...fill,bottom:4,borderWidth:1.5,borderColor:'#FFF6C1',borderRadius:height/2}}/>
     <T verbatim title size={small?17:21} lines={1} color="#45200B" style={{marginBottom:4}}>{label}</T>
   </View>
 </Tap>
}

function Entry({p,small}:{p:Props,small:boolean}){
 const {large}=useScreen()
 const s=showCopy[p.locale],ref=useRef<React.ComponentRef<typeof TextInput>>(null)
 const [focus,setFocus]=useState(false)
 return <View testID="odd-entry" style={{...row,backgroundColor:'#E8FCFF',borderRadius:36,borderWidth:2,borderColor:focus?aqua:'#FFFFFF',
     padding:3,boxShadow:'0 5px 0 #00365E, 0 8px 16px #00122B70'}}>
   <TextInput ref={ref} testID="answer" accessibilityLabel={p.placeholder} placeholder={p.placeholder}
    value={p.text} onChangeText={p.edit} onSubmitEditing={p.submit} submitBehavior="submit" blurOnSubmit={false}
    autoFocus={!native&&typeof window!=='undefined'&&!!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches}
    onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)} maxLength={64} autoCapitalize="none"
    autoComplete="off" autoCorrect={false} spellCheck={false} returnKeyType="done"
    placeholderTextColor="#42617A" selectionColor="#0C84A4"
    style={{flex:1,minWidth:0,height:small?46:55,paddingLeft:small?10:16,paddingVertical:0,color:ink,
      fontFamily:'Onest',fontSize:(small?17:20)+(large?2:0),outlineWidth:0}}/>
   {!!p.text.length&&<Tap testID="rare-clear" label={s.clear} verbatim quiet onPress={()=>{p.edit('');ref.current?.focus()}} style={{width:44,height:44,...center}}>
     <T size={22} color="#337491">×</T>
   </Tap>}
   <Launch label={s.check} onPress={p.submit} disabled={p.choosing||!p.text.trim()} testID="answer-submit" small={small}/>
 </View>
}

function Air({seconds,small}:{seconds:number,small:boolean}){
 const warn=seconds<=5,tone=warn?'#FFAC87':aqua
 return <View style={{...row,gap:small?5:9,flex:1,justifyContent:'flex-start'}}>
   <T verbatim title size={16} color={tone} style={shadow}>O₂</T>
   <View accessible={false} style={{...row,gap:2,flex:1,maxWidth:160}}>
    {Array.from({length:20},(_,i)=><View key={i} style={{height:small?8:11,borderRadius:4,flex:1,backgroundColor:i<seconds?tone:'#DBFFFF40'}}/>)}
   </View>
   <T verbatim testID="arena-clock" title size={small?16:19} color={warn?tone:white} style={shadow}>{'0:'+String(seconds).padStart(2,'0')}</T>
 </View>
}

function Details({p,close}:{p:Props,close:()=>void}){
 const s=showCopy[p.locale],r=p.result!,note=p.field?.note[p.locale]??p.note
 return <Modal transparent visible onRequestClose={close} statusBarTranslucent>
  <View style={{...fill,...center,backgroundColor:'#00182ABF',padding:10}} accessibilityViewIsModal>
   <View style={{width:'100%',maxWidth:494,maxHeight:'98%',borderRadius:26,borderWidth:1,borderColor:'#7DDDDC',paddingHorizontal:17,paddingVertical:12,backgroundColor:'#042640F7'}}>
    <ScrollView testID="nobody-missed" style={{flexShrink:1}} contentContainerStyle={{gap:9,paddingBottom:12}}>
     <T verbatim color={gold} title size={22}>{s.others}</T>
     <T verbatim testID="nobody-estimate" color={light} size={15}>{s.estimate}</T>
     {!!r.pick&&<T verbatim testID="arena-split" color={white} size={18}>{r.pick.name+'   100 − '+r.pick.hands+' = '+r.score}</T>}
     {r.missed.map((x,i)=><View key={x.qid} testID={'missed-'+i} style={{...spread,gap:10,minHeight:30}}>
       <T size={16} verbatim color={white} style={{flex:1,textAlign:'left'}}>{x.name}</T>
       <View accessible={false} style={{width:'23%',height:5,backgroundColor:'#214366',borderRadius:3}}>
        <View style={{width:(100-x.hands)+'%' as `${number}%`,height:5,backgroundColor:x.hands<=19?gold:aqua,borderRadius:3}}/>
       </View>
       <T title size={17} color={x.hands<=19?gold:aqua} style={{minWidth:48,textAlign:'right'}}>{100-x.hands+' m'}</T>
     </View>)}
     {note&&<View testID="discovery-note" style={{gap:6,paddingTop:5}}>
       <T verbatim title size={17} color={gold}>{s.fact}</T>
       <T verbatim testID="discovery-fact" color={white} size={16}>{note}</T>
       {p.field&&<T verbatim color={light} size={15}>{s.source+' · '+p.field.source.split('/')[2]}</T>}
     </View>}
    </ScrollView>
    <Launch testID="odd-close" label={s.close} onPress={close} small/>
   </View>
 </View>
 </Modal>
}

// The camera stays mounted across questions. Only the short depth reward
// starts over. On a pass the previous reading remains on the depth gauge.
function Drop({p,small,width}:{p:Props,small:boolean,width:number}){
 const {calm,reduced,large}=useScreen()
 const s=showCopy[p.locale],r=p.result!,a=r.pick
 const travel=useRef(new Animated.Value(1)).current
 useEffect(()=>{
   if(calm||reduced||!a)return
   travel.setValue(0)
   const run=Animated.timing(travel,{toValue:1,duration:580,easing:Easing.out(Easing.cubic),useNativeDriver:native})
   run.start()
   return ()=>run.stop()
 },[a,calm,reduced,travel])
 const size=Math.min(small?22:width>500?42:32,Math.max(small?17:20,width*2.95/Math.max(1,a?.name.length??0)))
 return <View accessibilityLiveRegion="polite" style={{...center,gap:small?1:4}}>
   <T verbatim testID="arena-answer" color={white} title size={size}
      style={{...shadow,fontSize:size*(large?1.06:1),lineHeight:Math.ceil(size*(large?1.22:1.12))}}>{a?.name??(calm||p.seconds>1?s.skip:s.time)}</T>
   {a&&<T verbatim testID="discovery-tier" size={small?15:18} color={aqua} style={shadow}>
     {(p.matched?s.matched+' · ':'')+rarity(p.locale,r.score)}
   </T>}
   <Animated.View style={{...row,transform:[{scale:travel.interpolate({inputRange:[0,.65,1],outputRange:[.8,1.08,1]})}]}}>
    <T title size={small?30:49} color={gold} style={shadow}>+</T>
    <T title testID="rare-points" size={small?34:54} color={gold} style={shadow}>{r.score}</T>
    <T title size={small?25:38} color={gold} style={shadow}>{' m'}</T>
   </Animated.View>
 </View>
}

export function Showtime(p:Props){
 const {w,h,large,calm,reduced}=useScreen()
 const height=useArenaHeight(h),s=showCopy[p.locale],r=p.result
 const side=w>=510&&height<535,small=height<620||w<360,tiny=!side&&height<449
 const gutter=small?10:Math.max(18,Math.min(40,w*.04))
 const column=side?w*.56:Math.min(w,780)
 const width=column-gutter*2
 const {details,setDetails}=p
 const [clue,hint]=useState(0),[sonar,ping]=useState(0)
 const cues=sparks.get(p.id)?.[p.locale],cue=cues?.[clue-1]
 const compact=small||side
 const cueLabel=clue===0?s.hint:clue===cues?.length?s.hide:s.again
 const textSpace=width*(side||tiny?2.85:3.5)
 const type=Math.round(Math.max(16,Math.min(side||tiny?23:small?26:w>660?44:32,textSpace/Math.max(1,p.question.length)))*(large?1.09:1))
 const reset=()=>{setDetails(false);hint(0);p.finish()}
 const round=(p.index+1)+' / '+p.total
 const zone=p.depth>=260?s.temple:p.depth>=118?s.twilight:s.reef
 // A category fallback may describe an entirely different answer. Keep
 // that discovery in the optional drawer, never under the player's pick.
 const fact=r?.pick&&(p.field?.qid===r.pick.qid?p.field.note[p.locale]:p.note)
 const md=height>=706
 return <View testID="oddsea" style={{width:w,height,overflow:'hidden',backgroundColor:'#011B37'}}>
  <Ocean width={w} height={height} depth={p.depth} still={calm||reduced} short={side} sonar={sonar}/>
  <View pointerEvents="box-none" accessibilityElementsHidden={details} importantForAccessibility={details?'no-hide-descendants':'auto'}
   style={{...fill}}>
   <View style={{...spread,position:'absolute',top:small?4:14,left:gutter,right:side?w*.58:gutter}}>
    <Tap testID="nobody-exit" label={s.back} verbatim onPress={p.exit} style={{...center,...rim,width:44,height:44}}>
     <View style={center}><Pic name="icons/back" size={27}/></View>
    </Tap>
    <View style={center}>
     {(!side||w>=580)&&!tiny&&<T verbatim title size={compact?19:24} color={white} style={shadow}>{s.title}</T>}
     <View style={{...row,gap:7}}>
      {!side&&!tiny&&p.total>1&&<View style={{...row,gap:5}} accessible={false}>
       {Array.from({length:p.total},(_,i)=><View key={i} style={{width:i===p.index?17:8,height:8,borderRadius:6,
         backgroundColor:i===p.index?gold:i<p.index?aqua:'#BDEFFF45',borderWidth:1,borderColor:i<=p.index?'#FFFAD0':'#B7F0FF87'}}/>)}
      </View>}
      <T testID="nobody-round" verbatim size={15} color={light} style={shadow}>{(tiny?s.title+'  ':'')+round}</T>
     </View>
    </View>
    <Tap testID="nobody-info" label={s.titleInfo} verbatim onPress={p.info} style={{...center,...rim,width:44,height:44}}>
     <T title color={white} size={24}>?</T>
    </Tap>
   </View>
   <View pointerEvents="box-none" style={{position:'absolute',top:side?5:tiny?51:small?65:84,
    bottom:small?11:Math.min(60,Math.max(24,height*.05)),width:column,right:side?0:(w-column)/2,paddingHorizontal:gutter}}>
    <View pointerEvents="box-none" style={{...center,flex:1}}>
     <View style={{position:'absolute',top:0,width:'100%',...center,height:side?'100%':tiny?'75%':height*(r ? .285 : .245)}}>
      {r?<Drop p={p} width={width} small={compact} key={p.index}/>:<>
       {!tiny&&!side&&height>=580&&<T color={aqua} size={15} verbatim title style={{...shadow,letterSpacing:1.6,marginBottom:8}}>{zone.toLocaleUpperCase(p.locale)}</T>}
       <T testID="arena-marquee" verbatim color={white} size={type} title
        style={{...shadow,fontSize:type,lineHeight:Math.ceil(type*1.1)}}>{p.question}</T>
      </>}
     </View>
    </View>
    <View style={{width:'100%',maxWidth:564,alignSelf:'center',gap:compact?4:10}}>
     {r?<View style={{gap:compact?4:10}}>
       {md&&fact&&<T color={white} verbatim size={17} lines={3} style={shadow}>{fact}</T>}
       {!!p.dispute&&<View style={row}>{p.dispute}</View>}
       <View style={{...spread,gap:5}}>
        <View style={{...row,gap:7}}>
         <T verbatim color={light} size={15} style={shadow}>{p.total>1?s.average:s.score}</T>
         <T testID="arena-score" title color={white} size={compact?19:23} style={shadow}>{p.points}</T>
        </View>
        <Tap testID="odd-others" label={s.others} verbatim onPress={()=>setDetails(true)}
           style={{...rim,...center,paddingHorizontal:compact?10:17,flexShrink:1}}>
          <T verbatim title color={white} size={15}>{s.others}</T>
        </Tap>
       </View>
       <Launch testID="nobody-next" small={compact} label={p.index+1===p.total?p.nextLabel:s.next} disabled={!p.canAdvance} onPress={reset}/>
      </View>:<>
       {(p.feedback||cue)&&<View style={{...row,paddingHorizontal:10,paddingVertical:5,backgroundColor:'#01253CEF',borderRadius:16}}>
        {p.feedback||<T testID="rare-cue" color={light} size={compact?15:17} verbatim style={{flexShrink:1}}>{cue}</T>}
       </View>}
       <View style={{...spread,gap:compact?6:11}}>
        {calm?<T title verbatim color={aqua} style={{flex:1,textAlign:'left',...shadow}} lines={2} size={15}>{zone}</T>:<Air seconds={p.seconds} small={compact}/>}
        {cues&&<Tap testID="rare-hint" verbatim label={cueLabel} onPress={()=>{hint((clue+1)%(cues.length+1));ping(n=>n+1)}}
          style={{...center,...rim,paddingHorizontal:compact?10:16}}>
          <T verbatim title color={white} size={15}>{cueLabel}</T>
        </Tap>}
        <Tap testID="nobody-skip" verbatim label={s.pass} onPress={p.pass} style={{...center,backgroundColor:'#00203C85',borderRadius:22,paddingHorizontal:compact?7:13}}>
          <T verbatim color={light} size={15} style={shadow}>{s.pass}</T>
        </Tap>
       </View>
       <Entry p={p} small={compact}/>
       {md&&!p.feedback&&!cue&&<T color={light} size={15} verbatim style={{...shadow,marginTop:5}}>{s.goal}</T>}
      </>}
    </View>
   </View>
  </View>
  {details&&r&&<Details p={p} close={()=>setDetails(false)}/>}
 </View>
}
