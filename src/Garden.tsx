import React,{useEffect,useRef,useState} from 'react'
import {View,ScrollView,Pressable,TextInput,Platform,Keyboard,Animated,AppState,type PointerEvent,type GestureResponderEvent} from 'react-native'
import {canal,channel,festivalAnswer,ornaments,validCanal,type Ornament} from '../packages/game-core/garden'
import {clearPath,undoStep,extendPathToCell,stepDirection,nextWaypointIndex,solveLine,type ExtendResult} from '../packages/game-core/line'
import type {BridgeBook} from '../packages/game-core/expedition'
import type {Locale} from '../packages/game-core/common'
import {StageSky,MarketGift} from './Expedition'
import {Back,navy} from './Chrome'
import {PetalStage} from './PetalStage'
import {useScreen,Tap,Pic,T,CTA,white,ink,gold,center,spread,row,fill} from './ui'
import {wordsFor} from './bridgeCopy'
import {fx} from './sound'

type Props={locale:Locale,book:BridgeBook,save:(book:BridgeBook)=>void,go:(page:string)=>void}
const web=Platform.OS==='web'
const foam='#97FFED',snow='#DAECFF'
const light={textShadowColor:'#101B39',textShadowOffset:{width:0,height:1},textShadowRadius:4}
const directions:Record<string,[number,number]>={
 ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]
}
const cells=Array.from({length:25},(_,i)=>i)
const position=(n:number,size:number)=>({top:Math.floor(n/5)*size,left:(n%5)*size})
const getCell=(x:number,y:number,s:number)=>x>=0&&y>=0&&x<5*s&&y<5*s?Math.floor(y/s)*5+Math.floor(x/s):-1

function Heading({title,back,icon}:{title:string,back:()=>void,icon:Ornament}){
 const {w,h}=useScreen()
 return <View style={{...spread,paddingHorizontal:12,paddingTop:h<675?1:10}}>
  <Back testID="garden-back" onPress={back}/>
  <T verbatim title size={w<365?17:21} color={white} style={{...light,flex:1}}>{title}</T>
  <Pic name={'crossing/market-'+icon} size={48}/>
 </View>
}
export function Garden({book,locale,go,save}:Props){
 const {w,h,large,calm,reduced}=useScreen(),t=wordsFor(locale)
 const short=h<720||large
 const unit=Math.floor(Math.min(84,(w-38)/5,Math.max(44,(h-(short?271:333))/5))),span=unit*5
 const [path,display]=useState(()=>book.water??clearPath(canal))
 const [complete,finish]=useState(!!book.water),[help,mark]=useState(-1)
 const [notice,say]=useState<'blocked'|'order'|'backtrack'|'spring'>()
 const [flow,setFlow]=useState(false)
 const [focus,setFocus]=useState(-1)
 const cursor=useRef(path),settled=useRef(!!book.water)
 const board=useRef<React.ElementRef<typeof View>>(null)
 const origin=useRef<{x:number,y:number}>({x:0,y:0})
 const stroke=useRef<{id:number,x:number,y:number,before:number[],last:number,dragged:boolean}|null>(null)
 const pulse=useRef(new Animated.Value(25)).current
 const end=path[path.length-1],next=nextWaypointIndex(canal,path)
 const still=calm||reduced
 useEffect(()=>{
   if(!flow||still){pulse.setValue(25);if(flow)setFlow(false);return}
   pulse.setValue(0)
   const wave=Animated.timing(pulse,{toValue:25,duration:1010,useNativeDriver:!web})
   wave.start(({finished})=>{if(finished)setFlow(false)})
   return ()=>wave.stop()
 },[flow,still])
 function replace(value:number[]){
   mark(-1);say(undefined)
   cursor.current=value;display(value)
 }
 function act(result:ExtendResult){
   if(settled.current||result.action==='noop')return
   if(result.action==='blocked'){say(result.blockedReason==='order'?'order':'blocked');return}
   replace(result.path)
   const gate=canal.waypoints.includes(result.path[result.path.length-1])
   fx(result.action==='backtrack'?'back':gate?'dial-locks':'score-tick',.83+result.path.length*.012)
 }
 function commit(){
   const route=cursor.current
   if(settled.current||!validCanal(route))return
   settled.current=true
   save({...book,water:route})
   finish(true);setFlow(!still);fx('territory-ripple')
 }
 function tap(cell:number){
   if(stroke.current||settled.current)return
   act(extendPathToCell(canal,cursor.current,cell));commit()
 }
 function cancel(){
   const g=stroke.current
   if(g&&g.dragged&&!settled.current)replace(g.before)
   stroke.current=null
 }
 function begin(id:number,x:number,y:number){
   if(stroke.current||settled.current)return
   stroke.current={id,x,y,dragged:false,before:cursor.current,last:getCell(x,y,unit)}
 }
 function move(id:number,x:number,y:number){
   const g=stroke.current
   if(!g||g.id!==id)return
   const cell=getCell(x,y,unit)
   if(cell<0||cell===g.last)return
   // Rest the fingertip inside a tile before turning a corner.
   if(Math.abs(x%unit-unit/2)>unit*.45||Math.abs(y%unit-unit/2)>unit*.45)return
   if(!g.dragged){
     g.dragged=true
     if(g.last>=0)act(extendPathToCell(canal,cursor.current,g.last))
   }
   g.last=cell
   act(extendPathToCell(canal,cursor.current,cell))
 }
 function lift(id:number,x:number,y:number){
   const g=stroke.current
   if(!g||g.id!==id)return
   move(id,x,y)
   stroke.current=null
   if(!g.dragged&&getCell(x,y,unit)===g.last)tap(g.last)
   else commit()
 }
 const webPoint=(e:PointerEvent,op:typeof move)=>{
   const el=e.currentTarget as unknown as HTMLElement,r=el.getBoundingClientRect()
   const {clientX,clientY,pointerId}=e.nativeEvent
   op(pointerId,clientX-r.left,clientY-r.top)
 }
 const nativePoint=(e:GestureResponderEvent,op:typeof move)=>{
   const {identifier,pageX,pageY}=e.nativeEvent
   op(Number(identifier),pageX-origin.current.x,pageY-origin.current.y)
 }
 const handlers=web?{
   onPointerDown:(e:PointerEvent)=>{
    if(e.nativeEvent.button!==0||stroke.current||settled.current)return
    const el=e.currentTarget as unknown as HTMLElement
    el.setPointerCapture(e.nativeEvent.pointerId)
    webPoint(e,begin)
   },
   onPointerMove:(e:PointerEvent)=>webPoint(e,move),
   onPointerUp:(e:PointerEvent)=>webPoint(e,lift),
   onPointerCancel:(e:PointerEvent)=>{if(stroke.current?.id===e.nativeEvent.pointerId)cancel()},
   onLostPointerCapture:(e:PointerEvent)=>{if(stroke.current?.id===e.nativeEvent.pointerId)cancel()}
 }:{
   onStartShouldSetResponderCapture:()=>!settled.current,
   onResponderGrant:(e:GestureResponderEvent)=>nativePoint(e,begin),
   onResponderMove:(e:GestureResponderEvent)=>nativePoint(e,move),
   onResponderRelease:(e:GestureResponderEvent)=>nativePoint(e,lift),onResponderTerminate:cancel
 }
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if(settled.current||stroke.current||e.altKey||e.ctrlKey||e.metaKey)return
   const d=directions[e.key]
   if(d){e.preventDefault();act(stepDirection(canal,cursor.current,...d));commit()}
   if(e.key==='Backspace'){e.preventDefault();replace(undoStep(canal,cursor.current))}
  }
  const sub=AppState.addEventListener('change',state=>{if(state!=='active'){cancel();setFlow(false)}})
  if(web){window.addEventListener('keydown',key);window.addEventListener('blur',cancel)}
  return ()=>{sub.remove();if(web){window.removeEventListener('keydown',key);window.removeEventListener('blur',cancel)}}
 },[book,still,unit])
 function hint(){
   const answer=solveLine(canal)
   if(!answer)return
   let i=0
   while(i<path.length&&path[i]===answer[i])i++
   mark(i<path.length?answer[i-1]:answer[i])
   say(i<path.length?'backtrack':'spring')
 }
 function restart(){
   settled.current=false;finish(false);setFlow(false)
   replace(clearPath(canal))
 }
 const label=(cell:number)=>{
   const gate=canal.waypoints.indexOf(cell)
   return [t('tile')+' '+(Math.floor(cell/5)+1)+', '+(cell%5+1),gate>=0?t('point')+' '+(gate+1):'',path.includes(cell)?t('filled'):'',help===cell?t('spring'):''].filter(Boolean).join(' · ')
 }
 return <View testID="garden" style={{flex:1,backgroundColor:navy}}>
  <StageSky/>
  <Heading title={t('water')} back={()=>go('Expedition')} icon="lotus"/>
  <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',gap:short?7:12,paddingHorizontal:16,paddingBottom:10}}>
   <View accessibilityLiveRegion="polite" style={{...center,gap:4}}>
    <T title verbatim size={short?18:24} style={light} color={gold} testID="garden-count">{complete?t('grow'):path.length+' / 25   ·   '+t('point')+' '+(next+1)}</T>
    <T verbatim color={notice?gold:white} style={light} size={short?15:18}>{complete?'Petalreach   ·   25 / 25':notice?t(notice):t('flow')}</T>
   </View>
   <View style={{alignSelf:'center',backgroundColor:'#062139',borderRadius:13,borderWidth:2,borderColor:'#EBB453',padding:1}}>
    <View ref={board} collapsable={false} onLayout={()=>{if(!web)board.current?.measureInWindow((x,y)=>{origin.current={x,y}})}} testID="garden-board" {...handlers} style={{height:span,width:span,...(web?{touchAction:'none' as const}:{})}}>
     {cells.map(cell=>{
       const i=path.indexOf(cell),piece=i<0?undefined:channel(path,i)
       const n=canal.waypoints.indexOf(cell),goal=canal.waypoints[next]===cell
       const head=cell===end,ring=cell===help||focus===cell
       const size=Math.round(unit*.61)
       return <Pressable key={cell} testID={'pool-'+cell} accessibilityLabel={label(cell)} accessibilityRole="button" android_disableSound
        disabled={complete} accessibilityState={{selected:head,disabled:complete}} onPress={()=>tap(cell)} onFocus={()=>setFocus(cell)} onBlur={()=>setFocus(-1)}
        style={{...center,...position(cell,unit),position:'absolute',width:unit,height:unit}}>
        <View pointerEvents="none" style={{...fill,...center}}>
         <Pic name="crossing/pool" size={unit}/>
         {piece&&<Pic name={'crossing/canal-'+piece.art} size={unit} style={{position:'absolute',transform:[{rotate:(piece.turn*90)+'deg'}]}}/>}
         {n>=0&&<View style={{...center,position:'absolute',height:size,width:size,borderRadius:size/2,borderWidth:2,
          backgroundColor:i>=0?'#87FFF1':goal?'#FFCA50':'#082C49',borderColor:i>=0?'#008F97':goal?'#FFF4BA':'#76A7BD'}}>
           <T verbatim title size={Math.min(23,size*.57)} color={i>=0||goal?ink:white}>{n+1}</T>
         </View>}
         {head&&n===-1&&<View style={{position:'absolute',backgroundColor:white,borderRadius:8,width:15,height:15,borderWidth:3,borderColor:ink}}/>}
         {flow&&<Animated.View style={{...fill,backgroundColor:'#CBFFEF',borderRadius:unit*.28,opacity:pulse.interpolate({inputRange:[i-.5,i+.5,i+2.4],outputRange:[0,.86,0],extrapolate:'clamp'})}}/>}
         {complete&&cell===22&&<View style={{position:'absolute'}}><Pic name="crossing/market-lotus" size={unit}/></View>}
         {(ring||!complete&&head)&&<View style={{...fill,borderWidth:ring?4:2,borderColor:ring?'#FFF189':white,borderRadius:9}}/>}
        </View>
       </Pressable>
     })}
     {canal.walls.map(([a,b])=>{
       const p=position(a,unit),vertical=b===a+1
       return <View pointerEvents="none" key={a} style={{position:'absolute',left:p.left+(vertical?unit*.5:0),top:p.top+(vertical?0:unit*.5),transform:[{rotate:vertical?'0deg':'90deg'}]}}>
         <Pic name="crossing/dam" size={unit}/>
       </View>
     })}
    </View>
   </View>
   {complete?<View style={{gap:6}}>
    <CTA testID="garden-market" label={t('festival')} size={short?18:24} onPress={()=>go('Market')}/>
    <Tap testID="garden-redraw" label={t('reroute')} face="slate" onPress={restart}><T title verbatim color={snow}>{t('reroute')}</T></Tap>
   </View>:<View style={{...row,gap:6}}>
    {(['undo','clue','reset'] as const).map(action=><Tap key={action} testID={'garden-'+action} disabled={action!=='clue'&&path.length<2} face={action==='clue'?'blue':'slate'} label={t(action)}
      style={{flex:1,minHeight:50}} onPress={()=>action==='undo'?replace(undoStep(canal,path)):action==='clue'?hint():restart()}>
     <T title verbatim size={short?15:18} color={white}>{t(action)}</T>
    </Tap>)}
   </View>}
  </ScrollView>
 </View>
}

export function Market({locale,book,save,go}:Props){
 const {w,h,large}=useScreen(),t=wordsFor(locale)
 const [draft,type]=useState('')
 const [picked,select]=useState<Ornament|undefined>(book.flower)
 const [posted,open]=useState(!!book.flower)
 const [answer,matched]=useState('')
 const [error,fail]=useState(false)
 const short=h<720||large
 const width=Math.min(w-36,short?Math.max(206,(h-366)/.68):w-36,h*.59)
 function preview(ornament:Ornament,label=''){
   Keyboard.dismiss();select(ornament);fail(false);type('');matched(label)
   fx('dial-locks')
 }
 function check(){
   if(posted||!draft.trim())return
   const entry=festivalAnswer(draft,locale)
   if(entry)preview(entry.ornament,entry.label)
   else fail(true)
 }
 function decorate(){
   if(!picked||posted)return
   save({...book,flower:picked});open(true);fx('pin-lands')
 }
 return <View testID="market" style={{flex:1,backgroundColor:navy}}>
  <StageSky/>
  <Heading title={t(posted?'finished':'inviteGift')} icon={picked??'lantern'} back={()=>go('Garden')}/>
  <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{flexGrow:1,paddingHorizontal:16,paddingBottom:10,gap:posted?(short?16:32):short?6:10,justifyContent:posted?'center':'space-evenly'}}>
   <View style={{...center,alignSelf:'center',borderColor:'#EFBE61',borderWidth:2,borderRadius:16,overflow:'hidden'}}>
    <PetalStage width={width} progress={3} finish={book.finish}/>
    {!!(picked||book.flower)&&<MarketGift item={(picked??book.flower)!} size={width}/>}
   </View>
   {posted&&picked?<View style={{gap:10}}>
    <T testID="market-result" title verbatim size={24} color={foam} style={light}>{t(picked)} · Petalreach</T>
    <CTA label={t('done')} testID="market-done" onPress={()=>go('Expedition')}/>
    <Tap face="blue" label={t('edit')} testID="market-change" onPress={()=>{open(false);matched('')}}><T verbatim title color={white}>{t('edit')}</T></Tap>
   </View>:<>
    <T verbatim title color={white} size={short?16:20} style={light}>{t('animals')}</T>
    <View style={{...row,gap:6}}>
     <TextInput testID="market-word" accessibilityLabel={t('answer')} placeholder={t('answer')} placeholderTextColor="#BFDEEE"
      returnKeyType="done" maxLength={48} autoCorrect={false} autoComplete="off" spellCheck={false} value={draft}
      onSubmitEditing={check} onChangeText={value=>{type(value);select(undefined);matched('');fail(false)}}
      style={{minWidth:0,flex:1,minHeight:50,fontSize:large?19:17,fontFamily:'Onest',paddingHorizontal:10,borderRadius:13,backgroundColor:'#071C35',color:white,borderWidth:2,borderColor:error?gold:'#83D3E0'}}/>
     <Tap testID="market-check" face="blue" disabled={!draft.trim()} label={t('gift')} style={{paddingHorizontal:12,minHeight:50}} onPress={check}>
      <T verbatim title color={white} size={short?15:17}>{t('gift')}</T>
     </Tap>
    </View>
    <View accessibilityLiveRegion="polite">
     <T testID="market-message" verbatim color={error?gold:foam} size={short?15:18} style={light}>{error?t('tryWord'):answer&&picked?answer+'  →  '+t(picked):t('orPick')}</T>
    </View>
    <View style={{...row,gap:5}}>
     {ornaments.map(item=>{
       const active=picked===item
       return <Tap key={item} label={t(item)} testID={'gift-'+item} selected={active} quiet style={{flex:1,...center,borderRadius:14,
         backgroundColor:active?'#115A68':'#0B2445',borderWidth:2,borderColor:active?gold:'#477398',paddingBottom:4}} onPress={()=>preview(item)}>
        <Pic name={'crossing/market-'+item} size={Math.min((w-60)/3,short?48:79)}/>
        <T verbatim title size={short?15:17} color={active?gold:white}>{(active?'✓ ':'')+t(item)}</T>
       </Tap>
     })}
    </View>
    <CTA testID="market-place" disabled={!picked} label={t('place')} size={short?19:23} onPress={decorate}/>
   </>}
  </ScrollView>
 </View>
}
