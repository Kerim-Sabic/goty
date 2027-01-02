import React,{useRef,useState} from 'react'
import {Animated,Modal,Platform,ScrollView,TextInput,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {useArenaHeight} from './Arena'
import {center,fill,Pic,row,spread,T,Tap,useScreen,white} from './ui'
import {oddity,type Oddity} from '../packages/game-core/oddity'
import {SeaFind,Stars,useArrival} from './SeaFind'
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
 tiered:boolean,finds:readonly (Oddity|null)[],picks:readonly {hands:number}[],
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
     {!!r.pick&&<T verbatim testID="arena-split" color={white} size={18}>{p.tiered?
       r.pick.name+'   '+p.finds[p.index]!.name[p.locale]+' · '+r.score+(p.locale==='sr'?' м':' m'):
       r.pick.name+'   100 − '+r.pick.hands+' = '+r.score}</T>}
     {r.missed.map((x,i)=>{
       const find=oddity(100-x.hands,p.picks)!
       return <View key={x.qid} testID={'missed-'+i} style={{...spread,gap:10,minHeight:43}}>
        <Pic name={'dive/'+find.id} size={48} style={{height:36}}/>
        <View style={{flex:1}}>
         <T size={16} verbatim color={white} style={{textAlign:'left'}}>{x.name}</T>
         <T size={15} verbatim color={find.color} style={{textAlign:'left'}}>{find.name[p.locale]}</T>
        </View>
        <T title size={17} color={find.color}>{100-x.hands+(p.locale==='sr'?' м':' m')}</T>
       </View>
     })}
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

// Keep the submarine and depth counter live behind the encounter. The
// creature gets the open water between the headline and the answer.
function Drop({p,small,side,width,find}:{p:Props,small:boolean,side:boolean,width:number,find:Oddity|null}){
 const {calm,reduced,large}=useScreen(),still=calm||reduced
 const s=showCopy[p.locale],r=p.result!,a=r.pick
 const phase=useArrival(still||!a,720)
 const [space,measure]=useState(0)
 const size=Math.min(small?22:width>500?38:30,Math.max(small?16:19,width*2.56/Math.max(1,a?.name.length??0)))
 const tier=find?.name[p.locale]??''
 const type=Math.floor(Math.min(side?34:small?38:width>500?75:57,width*1.48/Math.max(1,tier.length)))
 const gain=small?27:width>500?45:36
 const color=find?.color??light
 const rise=phase.interpolate({inputRange:[0,.28,.51,1],outputRange:[.75,1.07,1,1]})
 const caption={...shadow,fontSize:Math.round(size*(large?1.05:1)),lineHeight:Math.ceil(size*(large?1.2:1.15))}
 return <View accessibilityLiveRegion="polite" style={{width:'100%',flex:1,...center,paddingBottom:small?4:10}}>
  {find&&<Animated.View style={{...center,transform:[{scale:rise}],zIndex:2}}>
   <Stars find={find} size={side?15:small?20:26} phase={phase}/>
   <T testID="discovery-tier" verbatim color={color} title size={type} lines={1}
     style={{fontSize:type,lineHeight:Math.ceil(type*1.16),letterSpacing:-type*.028,textShadowColor:find.glow+'8C',
       textShadowOffset:{width:0,height:1},textShadowRadius:Math.round(type*.28)}}>{tier}</T>
  </Animated.View>}
  {find&&!side&&<View pointerEvents="none" style={{width:'100%',flex:1,...center}} onLayout={e=>measure(e.nativeEvent.layout.height)}>
   {space>0&&<View style={{marginRight:Math.min(37,width*.1)}}>
    <SeaFind find={find} width={width*.91} height={space} still={still}/>
   </View>}
  </View>}
  <View style={{width:'100%',...center,marginTop:side?2:0}}>
    {p.matched&&a&&!small&&<T color={light} verbatim size={15} style={shadow}>{s.matched}</T>}
    <T verbatim testID="arena-answer" color={white} title size={size} style={caption}>{a?.name??(calm||p.seconds>1?s.skip:s.time)}</T>
    <Animated.View style={{...row,transform:[{scale:phase.interpolate({inputRange:[0,.27,.55,.83,1],outputRange:[.85,.85,1.12,1,1]})}]}}>
     <T verbatim title size={gain} color={color} style={shadow}>+</T>
     <T title testID="rare-points" size={gain} color={color} style={shadow}>{r.score}</T>
     <T title verbatim size={Math.round(gain*.74)} color={color} style={shadow}>{p.locale==='sr'?' м':' m'}</T>
    </Animated.View>
  </View>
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
 const find=r?.pick?p.finds[p.index]:null
 return <View testID="oddsea" style={{width:w,height,overflow:'hidden',backgroundColor:'#011B37'}}>
  <Ocean width={w} height={height} depth={p.depth} still={calm||reduced} short={side} sonar={sonar} find={find}/>
  {side&&find&&<View pointerEvents="none" style={{position:'absolute',top:52,left:0,width:w*.345,height:height-72,...center}}>
   <SeaFind key={p.index} find={find} width={w*.322} height={Math.max(60,height-93)} still={calm||reduced}/>
  </View>}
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
       {Array.from({length:p.total},(_,i)=>{
        const earned=p.finds[i],active=i===p.index
        const color=earned?.color??(i<p.finds.length?'#94A8B8':active?gold:'#BDEFFF45')
        return <View key={i} style={{width:active?19:12,height:9,borderRadius:4,
          backgroundColor:color,borderWidth:1,borderColor:earned?.color??(active?'#FFFAD0':'#B7F0FF87'),
          ...(earned?{boxShadow:'0 0 7px '+earned.glow}:{})}}/>
       })}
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
     <View style={{position:'absolute',top:0,width:'100%',...center,height:side||find?'100%':tiny?'75%':height*.245}}>
      {r?<Drop p={p} width={width} small={compact} side={side} find={find} key={p.index}/>:<>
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
       {md&&!p.feedback&&!cue&&<T color={light} size={15} verbatim style={{...shadow,marginTop:5}}>{p.tiered?s.target:s.goal}</T>}
      </>}
    </View>
   </View>
  </View>
  {details&&r&&<Details p={p} close={()=>setDetails(false)}/>}
 </View>
}
