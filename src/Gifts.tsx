import {wornKeeper} from '../packages/game-core/expedition'
import React,{useEffect,useRef,useState} from 'react'
import {AppState,Keyboard,KeyboardAvoidingView,Platform,ScrollView,TextInput,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {giftCode,giftKinds,salutations,validCode,type GiftAsk,type GiftCard,type GiftFault,type GiftKind,type GiftReply,type GiftState} from '../packages/game-core/gifts'
import {Back,navy} from './Chrome'
import {Character,type Hub} from './Lodge'
import {ShopButton} from './StorefrontStage'
import {giftWords,type GiftLine} from './GiftsCopy'
import {Frame,useTimeline} from './Motion'
import {hostedTest} from './service'
import {fx} from './sound'
import {T,Pic,CTA,Tap,ArrowFace,center,fill,row,spread,useScreen,gold,white,ink} from './ui'

// No network fallback, store hooks or calls to set(). The host owns even the
// selected badge. It can't replace a profile pin, affect play or survive a reset.
export const localGifts=hostedTest&&typeof location!=='undefined'&&location.hostname==='127.0.0.1'
const blue='#C7E6FF'
type Tab='send'|'join'|'album'
type Props=Hub&{code?:string}
const pairs=(s:string)=>s.slice(0,4)+' '+s.slice(4)
const end=(n:number)=>new Date(n).toISOString().slice(0,16).replace('T',' ')+' UTC'

function Crest({kind,size}:{kind:GiftKind,size:number}){
 return <View pointerEvents="none" style={{...center,width:size,height:size}}>
  <Pic name="icons/seal" size={size} style={{position:'absolute'}}/>
  <Pic name={kind==='festival'?'icons/banner':'icons/medal'} size={size*(kind==='festival'?.69:.88)}/>
 </View>
}
function Showcase({save,kind,wearing,celebrate,compact,portrait}:{save:Hub['save'],kind:GiftKind,wearing?:GiftKind,celebrate:boolean,compact:boolean,portrait:boolean}){
 const {w,h,reduced,calm}=useScreen()
 const size=Math.min(w*.53,h*(compact?.205:.277),232)
 const t=useTimeline(1250,celebrate&&!calm&&!reduced,false,24)
 const frame=Math.min(26,Math.floor(t*30))
 const eased=calm||reduced||!celebrate?1:Math.max(0,Math.min(1,(t-.36)/.33))
 const badge=size*.51
 return <View style={{...center,width:w,height:size,overflow:'hidden'}} pointerEvents="none">
  <Pic name={kind==='festival'?'realm/sky/meridian':'realm/sky/petalreach'} fit="cover" size={w} style={{position:'absolute',top:0,height:w*1.28}}/>
  <LinearGradient colors={['#10233B77','#10233B00','#10233B11',navy]} locations={[0,.3,.65,1]} style={fill}/>
  {portrait?<View>
    <Character custom={wornKeeper(save)?.art} portrait role={save.role} skin={save.skin} width={size*.95} cheer={celebrate}/>
    {wearing&&<View style={{position:'absolute',right:0,bottom:size*.05}}><Crest kind={wearing} size={badge*.81}/></View>}
   </View>:<>
    {celebrate&&!calm&&!reduced?<Frame size={size} name={'treasure/reveal-'+Math.floor(frame/9)} columns={3} rows={3} index={frame%9}/>:
     <Pic size={size} name="treasure/open"/>}
    <View testID={celebrate&&eased===1?'gift-revealed':undefined} style={{position:'absolute',top:size*.052,opacity:eased,transform:[{translateY:(1-eased)*size*.32},{scale:.45+.55*eased+.12*Math.sin(Math.PI*eased)}]}}>
     <Crest kind={kind} size={badge}/>
    </View>
   </>}
 </View>
}

export function Gifts({save,go,code}:Props){
 const {w,h,large}=useScreen(),small=h<680||w<350
 const t=giftWords(save.locale)
 const [tab,switchTab]=useState<Tab>(code?'join':'send')
 const [kind,choose]=useState<GiftKind>('medal'),[note,message]=useState(0)
 const [value,type]=useState(()=>giftCode(code??''))
 const [state,show]=useState<GiftState>(),[preview,inspect]=useState<GiftCard>()
 const [undo,askUndo]=useState<GiftCard>(),[sent,afterSend]=useState<string>()
 const [busy,lock]=useState(false),[fault,error]=useState<GiftFault|'withdrawn'|'reversed'>()
 const previous=useRef<GiftState|undefined>(undefined)
 const [focused,focus]=useState(false)
 const inFlight=useRef<AbortController|undefined>(undefined),working=useRef(false)
 const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null)
 function top(){Keyboard.dismiss();scroll.current?.scrollTo({y:0,animated:false})}
 function navigate(page:Tab){
  inspect(undefined);askUndo(undefined);afterSend(undefined);error(undefined)
  switchTab(page);top()
 }
 async function request(a:GiftAsk,quiet=false){
  if(!localGifts||working.current||quiet&&inFlight.current)return
  inFlight.current?.abort()
  const controller=new AbortController()
  inFlight.current=controller
  if(!quiet){working.current=true;lock(true);error(undefined);Keyboard.dismiss()}
  const deadline=setTimeout(()=>controller.abort(),9000)
  try{
   const res=await fetch('/_gifts',{method:'POST',credentials:'same-origin',redirect:'error',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(a),signal:controller.signal})
   if(!res.ok)throw Error()
   const r:GiftReply=await res.json()
   if(inFlight.current!==controller)return
   if(!r.ok){
    error(r.error)
    if(a.op==='accept')inspect(undefined)
    return
   }
   if(!r.test||!r.state)throw Error()
   // A reply may disappear after a successful send. Recover the receipt
   // from server state, never resubmit the last action automatically.
   const prior=previous.current
   previous.current=r.state
   show(r.state)
   if(a.op==='state'){
    const closed=r.state.recent.find(c=>c.code===prior?.active?.code)
    if(r.state.active||r.state.reveal)inspect(undefined)
    const revoked=prior?.badges.some(b=>!r.state.badges.some(c=>c.code===b.code))
    if(closed?.stage==='delivered'&&closed.sender)afterSend(closed.code)
    if(closed?.stage==='withdrawn'||closed?.stage==='expired')error(closed.stage)
    else if(revoked)error('reversed')
    else if(quiet)error(old=>old==='offline'?undefined:old)
    return
   }
   inspect(r.preview);askUndo(undefined);top()
   if(a.op==='send')afterSend(a.code)
   if(a.op==='seen'||a.op==='wear'||a.op==='reverse'||a.op==='withdraw')switchTab('album')
   if(a.op==='wear'&&a.enabled)fx('level-up')
  }catch{
   if(inFlight.current===controller)error('offline')
  }finally{
   clearTimeout(deadline)
   if(inFlight.current===controller){
    inFlight.current=undefined
    if(!quiet){working.current=false;lock(false)}
   }
  }
 }
 useEffect(()=>{
  if(!localGifts)return
  const sync=()=>void request({op:'state'},true)
  sync()
  const clock=setInterval(()=>{if(AppState.currentState==='active')sync()},3000)
  const listener=AppState.addEventListener('change',s=>{if(s==='active')sync()})
  return ()=>{
   clearInterval(clock);listener.remove()
   inFlight.current?.abort();inFlight.current=undefined
  }
 },[])
 const pending=state?.active
 const sentCard=sent?state?.recent.find(c=>c.code===sent&&c.stage==='delivered'):undefined
 const reveal=state?.reveal??sentCard
 const worn=state?.badges.find(c=>c.code===state.worn)
 const reversal=undo&&state?.recent.find(c=>c.code===undo.code&&c.stage==='delivered'&&c.sender)
 const view=reveal??pending??reversal??preview
 const stage=[view?.code,view?.stage,tab].join(':')
 useEffect(()=>{top()},[stage])
 useEffect(()=>{if(reveal)fx('good-hit')},[reveal?.code])
 const back=()=>{
  if(working.current)return
  if(reversal||sentCard)navigate('album')
  else if(preview)navigate('join')
  else go('Shop/crew')
 }
 const press=(a:GiftAsk)=>()=>void request(a)
 const check=()=>validCode(value)?void request({op:'inspect',code:value}):error('invalid')
 const line=(s:string,color=blue)=><T verbatim color={color} size={small?15:17}>{s}</T>
 const title=(s:string)=><T verbatim title color={white} size={small?22:27}>{s}</T>
 const button=(id:string,label:GiftLine,action:()=>void)=><ShopButton id={'gift-'+id} label={t(label)} onPress={action} disabled={busy}/>
 const main=(id:string,label:GiftLine,action:()=>void,disabled=false)=><CTA testID={'gift-'+id} label={t(label)} size={small?19:21} onPress={action} disabled={busy||disabled}/>
 const speak=(c:GiftCard)=><T verbatim title color={gold} size={small?18:21}>“{t(c.message)}”</T>
 const showcase=(k:GiftKind,equip?:GiftKind,celebrate=false)=><Showcase key={stage+(equip??'')} save={save} kind={k} compact={small} wearing={equip} portrait={tab==='album'&&!view} celebrate={celebrate}/>
 const actions=(c:GiftCard,shown:boolean)=><ShopButton id={'gift-wear-'+c.kind} disabled={busy} label={t(shown?'remove':'wear')+' · '+t(c.kind)}
  selected={shown} onPress={press({op:'wear',code:c.code,enabled:!shown})}>
  <View style={{...row,gap:10,width:'100%'}}>
   <Crest kind={c.kind} size={54}/>
   <View style={{flex:1,minWidth:0}}>
    <T title verbatim color={white} size={17}>{t(c.kind)}</T>
    <T verbatim color={gold} size={15}>{shown?t('shown')+' · '+t('remove'):t('wear')}</T>
   </View>
  </View>
 </ShopButton>
 const tabs:Tab[]=['send','join','album']
 let body:React.ReactNode,action:React.ReactNode,art:React.ReactNode
 if(!localGifts||!state){
  art=showcase('medal')
  body=line(t(localGifts?'opening':'login'))
  if(localGifts&&fault)action=main('retry','refresh',press({op:'state'}))
 }else if(reveal){
  const c=reveal
  art=showcase(c.kind,undefined,true)
  body=<>{title(t(c.sender?'delivered':'arrived'))}{speak(c)}{line(t(c.kind),white)}
    {!c.sender&&button('keep','keep',press({op:'seen',code:c.code}))}
    {line(t('scope'))}</>
  action=c.sender?main('album-done','album',()=>navigate('album')):
    main('wear','wear',press({op:'wear',code:c.code,enabled:true}))
 }else if(pending){
  const c=pending
  art=showcase(c.kind)
  body=<>{title(t(c.kind))}{speak(c)}
   {c.stage==='invite'?<>
    <View style={{...center,backgroundColor:'#07162F',padding:6,borderRadius:15,borderWidth:2,borderColor:'#BE8F32'}}>
     <T testID="gift-code" verbatim title color={white} size={small?28:35} style={{letterSpacing:2}}>{pairs(c.code)}</T>
    </View>
    {line(t('tell'),white)}
   </>:<View accessibilityLiveRegion="polite" testID="gift-accepted">{line(t(c.sender?'accepted':'pending'),white)}</View>}
   {line(t('expires')+' '+end(c.expires))}
   {button('withdraw','withdraw',press({op:'withdraw',code:c.code}))}</>
  if(c.stage==='accepted'&&c.sender)action=main('send','confirm',press({op:'send',code:c.code}))
  else action=button('refresh','refresh',press({op:'state'}))
 }else if(reversal){
  art=showcase(reversal.kind)
  body=<>{title(t(reversal.kind))}{line(t('code')+' · '+pairs(reversal.code),gold)}{speak(reversal)}{line(t('undo'),white)}{button('cancel-undo','decline',()=>askUndo(undefined))}</>
  action=<Tap face="danger" testID="gift-confirm-undo" label={t('reverse')} onPress={press({op:'reverse',code:reversal.code})}
   style={{minHeight:55,paddingHorizontal:16,paddingVertical:8}} disabled={busy}>
   <T verbatim title size={small?19:21} color={white}>{t('reverse')}</T>
  </Tap>
 }else if(preview){
  const c=preview
  art=showcase(c.kind)
  body=<>{title(t(c.kind))}{speak(c)}{line(t('expires')+' '+end(c.expires))}
   {line(t('scope'))}{button('decline','decline',()=>navigate('join'))}</>
  action=main('accept','accept',press({op:'accept',code:c.code}))
 }else if(tab==='send'){
  const festival=kind==='festival',needsCrew=festival&&!state.crew
  const have=festival&&state.badges.some(c=>c.kind===kind)
  art=showcase(kind)
  body=<><View style={{...row,gap:6,alignItems:'stretch'}}>
   {giftKinds.map(k=><ShopButton key={k} style={{flex:1,paddingHorizontal:7,paddingTop:8,paddingBottom:10}} id={'gift-kind-'+k} label={t(k)} disabled={busy}
    selected={kind===k} onPress={()=>{choose(k);error(undefined)}}>
     <T verbatim title size={small?15:16} color={kind===k?gold:white}>{t(k)}</T>
    </ShopButton>)}
   </View>
   {line(t(needsCrew?'crew':have?'duplicate':festival?'forCrew':'forFriend'),white)}
   {!needsCrew&&!have&&<View style={{...row,gap:3}}>
    {([-1,0,1] as const).map(d=>d===0?<View style={{flex:1}} key={0}>
      <T testID="gift-note" verbatim title size={small?17:21} color={gold}>“{t(salutations[note])}”</T>
     </View>:<Tap key={d} testID={d<0?'gift-prev':'gift-next'} label={t(d<0?'previous':'next')} style={center} disabled={busy}
       onPress={()=>message(n=>(n+d+salutations.length)%salutations.length)}>
      <ArrowFace forward={d>0}/>
     </Tap>)}
   </View>}
   {line(t('scope'))}</>
  action=needsCrew?main('crew','goCrew',()=>go('Crew')):have?main('my','album',()=>navigate('album')):
   main('invite','invite',press({op:'create',kind,message:salutations[note],attempt:state.next}))
 }else if(tab==='join'){
  art=!focused&&showcase('medal')
  body=<>{title(t('code'))}
   <TextInput testID="gift-input" accessibilityLabel={t('code')} autoCapitalize="characters" autoCorrect={false}
    value={value} editable={!busy} onFocus={()=>focus(true)} onBlur={()=>focus(false)}
    onChangeText={v=>{type(giftCode(v));error(undefined);inspect(undefined)}} maxLength={12}
    returnKeyType="go" onSubmitEditing={check} placeholder="XXXX XXXX" placeholderTextColor="#637290"
    style={{backgroundColor:'#FFF5DF',borderWidth:3,borderColor:focused?'#54CEFF':'#D7A43D',minHeight:58,
     borderRadius:16,color:ink,fontFamily:'Bricolage',textAlign:'center',fontSize:large?28:25,letterSpacing:2}}/>
   {line(t('scope'))}</>
  action=main('check','check',check,!validCode(value))
 }else{
  art=showcase(worn?.kind??state.badges[0]?.kind??'medal',worn?.kind)
  body=<>
   {state.badges.map(c=><React.Fragment key={c.code}>{actions(c,worn?.code===c.code)}</React.Fragment>)}
   {!state.badges.length&&!state.recent.length&&line(t('noGifts'),white)}
   {state.crew&&<>
    {title(t('board'))}
    <View style={{...row,gap:12}} testID="gift-board">
     {giftKinds.map(k=><View style={{...row,gap:3}} key={k}><Crest kind={k} size={42}/>
      <T testID={'gift-count-'+k} title size={22} color={gold}>{state.board[k]}</T></View>)}
    </View>
    {line(t('privacy'))}
    {worn&&button('publish',state.published?'hide':'publish',press({op:'publish',code:worn.code,enabled:!state.published}))}
   </>}
   {line(t('scope'))}
   {!!state.recent.length&&title(t('recent'))}
   {state.recent.map((c,i)=><View key={c.code} testID={'gift-history-'+i} style={{gap:4,paddingVertical:6,borderTopColor:'#36618B',borderTopWidth:1}}>
     {line(t(c.kind)+' · '+t(c.stage==='delivered'?c.sender?'sent':'received':c.stage==='expired'?'expired':c.stage==='withdrawn'?'withdrawn':'reversed'),white)}
     {c.stage==='delivered'&&line(pairs(c.code),gold)}
     {c.sender&&c.stage==='delivered'&&<ShopButton id={'gift-undo-'+i} disabled={busy} label={t('reverse')+' · '+pairs(c.code)} onPress={()=>{askUndo(c);top()}}>
      <T verbatim title color={white} size={16}>{t('reverse')}</T>
     </ShopButton>}
   </View>)}
  </>
 }
 return <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1,backgroundColor:navy}} testID="gifts">
  <LinearGradient colors={['#11233C','#213D60','#0F233D']} style={{paddingHorizontal:9,paddingBottom:6,borderBottomWidth:2,borderBottomColor:'#C68A34'}}>
   <View style={{...spread,paddingVertical:small?3:8}}>
    <Back testID="gifts-back" onPress={back} disabled={busy}/>
    <View style={{flex:1}}>
     <T title verbatim color={white} size={small?21:25}>{t('title')}</T>
     <T verbatim color={gold} size={15}>{small&&large?t('local').replace(' · ','\n'):t('local')}</T>
    </View>
    <View style={{width:44}}/>
   </View>
   {localGifts&&state&&!view&&<View style={{...row,gap:5}}>
    {tabs.map(k=><ShopButton id={'gift-tab-'+k} label={t(k)} selected={tab===k} kind="tab" key={k} size={15}
     style={{flex:k==='join'?1.2:1}} disabled={busy} onPress={()=>navigate(k)}/>)}
   </View>}
  </LinearGradient>
  <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,paddingBottom:10}}>
   {art}
   <View style={{flexGrow:1,justifyContent:'space-evenly',gap:small?7:12,paddingHorizontal:small?12:18,paddingTop:small?6:13}}>
    {body}
   </View>
  </ScrollView>
  {(!!action||!!fault)&&<View style={{paddingHorizontal:13,paddingVertical:small?7:12,gap:7,backgroundColor:'#091B30',borderTopWidth:1,borderTopColor:'#375776'}}>
   {!!fault&&<View accessibilityLiveRegion="polite"><T testID="gift-error" title verbatim size={16} color={gold}>{t(fault)}</T></View>}
   {action}
  </View>}
 </KeyboardAvoidingView>
}
