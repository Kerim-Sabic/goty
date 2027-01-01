import React,{useEffect,useRef,useState} from 'react'
import {Animated,View,Pressable,ScrollView,Platform,Linking} from 'react-native'
import {translate} from './words'
import type {Save} from '../packages/game-core/progress'
import {T,Tap,CTA,spread,center,row,fill,gold,useScreen,webPressFeedback} from './ui'
import {navy} from './Chrome'
import {Titlebar,Option,type Hub} from './Lodge'
import {Account,type Device} from './Account'
import {Credits} from './Credits'
import {creditText} from './CreditCopy'
import type {Journey} from './campaign'
import {reminder,reminderLanguage} from './reminder'
import {getConsent,setConsent} from './analytics'

const pages=Platform.OS==='web'&&typeof location!=='undefined'?location.origin:process.env.EXPO_PUBLIC_WEB_URL
const privacy=pages&&/^https?:\/\//.test(pages)?new URL('/privacy.html',pages).href:undefined
const labels={sound:'Sound effects',music:'Ambience',score:'Music',haptics:'Vibration',calm:'Calm mode',alerts:'Daily reminder',reduced:'Reduced motion',large:'Large text'}
const languages={en:'English',bs:'Bosanski',hr:'Hrvatski',sr:'Српски'} as const
const ivory='#FFF9EB',slate='#BDD1E9',mint='#66E4CE'
const group={backgroundColor:'#1A2F4D',borderRadius:18}
const sections=[
 {heading:{en:'Sound & vibration',bs:'Zvuk i vibracija',hr:'Zvuk i vibracija',sr:'Звук и вибрација'},keys:['sound','music','score','haptics']},
 {heading:{en:'Play & accessibility',bs:'Igra i pristupačnost',hr:'Igra i pristupačnost',sr:'Игра и приступачност'},keys:['calm','alerts','reduced','large']},
] as const
function Heading({label}:{label:string}){
 return <View accessibilityRole="header" style={{alignSelf:'flex-start',paddingLeft:4}}>
  <T verbatim title color={slate} size={18}>{label}</T>
 </View>
}
const consentCopy={
 en:{label:'Optional analytics',detail:'Off by default. Records game and shop activity on this device only. Turning it off deletes this log and keeps your progress.',error:'Couldn’t save this change. Try again.'},
 bs:{label:'Neobavezna analitika',detail:'U početku je isključena. Aktivnosti u igri i prodavnici bilježe se samo na ovom uređaju. Isključivanjem se briše zapis, a napredak ostaje.',error:'Promjena nije sačuvana. Pokušaj ponovo.'},
 hr:{label:'Neobavezna analitika',detail:'U početku je isključena. Aktivnosti u igri i trgovini bilježe se samo na ovom uređaju. Isključivanjem se briše zapis, a napredak ostaje.',error:'Promjena nije spremljena. Pokušaj ponovno.'},
 sr:{label:'Необавезна аналитика',detail:'У почетку је искључена. Активности у игри и продавници бележе се само на овом уређају. Искључивањем се брише запис, а напредак остаје.',error:'Измена није сачувана. Покушај поново.'},
}
// One switch per row. The label and the knob share a single hit target,
// checked state, focus stop and accessibility announcement.
type SettingProps={
 id:string,label:string,value:boolean,disabled?:boolean,hint?:string,
 silent?:boolean,change:(next:boolean)=>void,children?:React.ReactNode
}
function Setting({id,label,value,change,disabled=false,silent=false,hint,children}:SettingProps){
 const {reduced,calm,tap}=useScreen(),still=reduced||calm
 const [focus,highlight]=useState(false)
 const [pressed,hold]=useState(false)
 const lift=()=>hold(false)
 const slide=useRef<Animated.Value|null>(null)
 const offset=slide.current??(slide.current=new Animated.Value(value?24:0))
 useEffect(()=>{
  const toValue=value?24:0
  if(still){offset.setValue(toValue);return}
  const motion=Animated.timing(offset,{toValue,duration:140,useNativeDriver:Platform.OS!=='web'})
  motion.start()
  return ()=>motion.stop()
 },[offset,still,value])
 const toggle=()=>{if(!disabled){if(!silent)tap('key-toggle');change(!value)}}
 // RN Web handles Enter on switches, but reserves Space for buttons.
 return <Pressable {...webPressFeedback(()=>pressed,lift)} android_disableSound
   onPressIn={()=>hold(true)} onPressOut={lift} onKeyDown={event=>{
   if(Platform.OS==='web'&&event.nativeEvent.key===' '&&!event.defaultPrevented){
    event.preventDefault();if(!event.nativeEvent.repeat)toggle()
   }
  }} accessibilityRole="switch" accessibilityState={{checked:value,disabled}}
   aria-checked={value} testID={id} accessibilityLabel={label} accessibilityHint={hint}
   disabled={disabled} onFocus={()=>highlight(true)} onBlur={()=>highlight(false)} onPress={toggle}
   style={{...spread,minHeight:49,paddingHorizontal:11,paddingVertical:6,gap:8,
    borderRadius:15,borderWidth:2,borderColor:focus&&Platform.OS!=='web'?mint:'transparent',
    backgroundColor:pressed?'#284364':focus?'#233859':'transparent',opacity:disabled?.65:1}}>
   <View style={{flex:1,minWidth:0,gap:2}}>
    <T verbatim color={ivory} size={17} style={{textAlign:'left'}}>{label}</T>
    {children}
   </View>
   <View pointerEvents="none" style={{width:56,height:32,borderRadius:16,justifyContent:'center',backgroundColor:disabled?'#152741':value?mint:'#516989'}}>
    {disabled?<View style={{...fill,borderRadius:16,borderWidth:1,borderStyle:'dashed',borderColor:'#AAC3DA'}}/>:value?<View style={{marginLeft:13,width:2,height:10,borderRadius:1,backgroundColor:'#142038'}}/>:
      <View style={{alignSelf:'flex-end',marginRight:9,width:10,height:10,borderRadius:5,borderWidth:2,borderColor:ivory}}/>}
    <Animated.View style={{position:'absolute',left:4,width:24,height:24,borderRadius:12,backgroundColor:disabled?'#91A7BD':value?'#142038':ivory,
      transform:[{translateX:still?(value?24:0):offset},{scale:pressed&&!still?.91:1}]}}/>
   </View>
 </Pressable>
}
function AnalyticsSwitch({locale}:{locale:Save['locale']}){
 const copy=consentCopy[locale]
 const [enabled,show]=useState(getConsent),[failed,warn]=useState(false)
 function toggle(value:boolean){
  const written=setConsent(value)
  const stored=getConsent()
  show(stored)
  warn(written===false||stored!==value)
 }
 return <View style={{...group,paddingBottom:13}}>
  <Setting id="toggle-analytics" label={copy.label} hint={copy.detail} value={enabled} change={toggle}/>
  <T verbatim color={slate} size={15} style={{textAlign:'left',paddingHorizontal:13}}>{copy.detail}</T>
  {failed&&<View accessibilityLiveRegion="polite"><T verbatim color={gold}>{copy.error}</T></View>}
 </View>
}
export function Settings({save,set,patchSettings,go,back,restore,device,manage,initialAccount,accountId,forgetRounds}:Hub&{patchSettings:(patch:Partial<Save['settings']>)=>void,forgetRounds?:(id:string)=>void,accountId?:string,initialAccount?:boolean,manage?:boolean,back:()=>void,restore:(j:Journey)=>string|undefined,device:Device}){
 const {w,h}=useScreen(),small=h<690,wide=!manage&&!initialAccount&&w>=550&&h<530
 const [account,open]=useState(!!manage||!!initialAccount),[msg,say]=useState('')
 const [credits,showCredits]=useState(false)
 useEffect(()=>{if(accountId)say('')},[accountId])
 const [reminderNotice,notice]=useState('')
 const [enabling,starting]=useState(false)
 async function change(k:keyof typeof labels,v:boolean){
   if(k==='alerts'&&v){
     if(save.settings.calm)return
     starting(true)
     notice('')
     const active=await reminder(true,save.locale).catch(()=>false)
     if(active===undefined)return
     starting(false)
     patchSettings({alerts:active})
     if(!active)notice('Daily reminders need a phone with notifications enabled.')
     return
   }
   if(k==='alerts'||k==='calm'&&v){
     starting(false)
     patchSettings(k==='calm'?{calm:true,alerts:false}:{alerts:false})
     notice('')
     try{await reminder(false)}
     catch{notice('Could not stop the reminder. Check notifications on your phone.')}
     return
   }
   patchSettings({[k]:v})
 }
 async function chooseLanguage(k:Save['locale']){
   set({locale:k})
   const enabled=await reminderLanguage(save.settings.alerts,k).catch(()=>false)
   if(enabled===false){
     patchSettings({alerts:false})
     notice('Daily reminders need a phone with notifications enabled.')
   }
 }
 const mapStyle=wide?{minHeight:44}:account?{margin:small?10:17}:{marginHorizontal:small?12:17,marginVertical:10}
 const mapAction=<CTA feedback="back" style={mapStyle} size={wide?17:small?21:24} label="Back to map" testID="back-map" onPress={()=>go('Map')}/>
 return <View style={{flex:1,backgroundColor:account?navy:'#101E39'}}>
  <Titlebar label={account?manage?'Manage account':'Save your land':'Settings'} back={()=>account&&!initialAccount&&!manage?open(false):back()} tail={wide?mapAction:undefined}/>
  <ScrollView contentContainerStyle={{paddingHorizontal:small?12:17,paddingVertical:account&&!small?12:5,gap:10}} keyboardShouldPersistTaps="handled">
   {account?<Account key={accountId??'guest'} owner={accountId} forgetRounds={forgetRounds} deleted={()=>say('Account deleted.')} manage={manage} save={save} restore={restore} device={device}/>:<>
    {sections.map(({heading,keys})=><View key={keys[0]} style={{gap:6}}>
     <Heading label={heading[save.locale]}/>
     <View style={group}>
       {keys.map((k,i)=><React.Fragment key={k}>
       {i>0&&<View style={{height:1,marginHorizontal:13,backgroundColor:'#BDD1E91F'}}/>}
       <Setting
        silent={k==='sound'} label={translate(save.locale,labels[k])} id={'toggle-'+k} value={save.settings[k]||k==='alerts'&&enabling}
        disabled={k==='alerts'&&save.settings.calm} change={v=>change(k,v)}
        hint={k==='calm'?translate(save.locale,'No notifications, streaks or timers'):undefined}>
        {k==='calm'&&<T color={slate} size={15} style={{textAlign:'left'}}>No notifications, streaks or timers</T>}
       </Setting>
       {k==='alerts'&&!!reminderNotice&&<View accessibilityRole="alert" accessibilityLiveRegion="polite" testID="reminder-notice">
         <T color={gold} size={15} style={{textAlign:'left',paddingHorizontal:13,paddingBottom:8}}>{reminderNotice}</T>
       </View>}
      </React.Fragment>)}
     </View>
    </View>)}
    <View style={{gap:6}}>
     <Heading label={translate(save.locale,'Puzzle language')}/>
     <View style={{...spread,flexWrap:'wrap',rowGap:7}}>
      {(Object.keys(languages) as (keyof typeof languages)[]).map(k=>
       <Tap key={k} feedback="mode" quiet={k===save.locale} verbatim label={languages[k]} selected={k===save.locale} face={k===save.locale?'blue':'slate'}
        style={{...center,width:'49%',minHeight:48,paddingHorizontal:6}}
        onPress={()=>void chooseLanguage(k)}>
        <View style={{...row,gap:6}}>
         {k===save.locale&&<View style={{width:8,height:14,marginBottom:4,borderBottomWidth:2.5,borderRightWidth:2.5,borderColor:mint,transform:[{rotate:'45deg'}]}}/>}
         <T verbatim size={16} color={k===save.locale?mint:ivory}>{languages[k]}</T>
        </View>
       </Tap>)}
     </View>
    </View>
    {!save.settings.calm&&save.streak>0&&<T color={gold}>Daily streak · {save.streak} · two rest days included</T>}
    <Option label="Save your land" action={()=>open(true)} icon="realm/0" tone="blue"/>
    <AnalyticsSwitch locale={save.locale}/>
    {privacy&&<Option label="Privacy and data" action={()=>void Linking.openURL(privacy).catch(()=>say('Connection interrupted'))}/>}
    <Option label="Shop" action={()=>go('Shop')} icon="icons/crown"/>
    <Option tid="credits" label={creditText(save.locale).entry} action={()=>showCredits(true)}/>
    {credits&&<Credits locale={save.locale} close={()=>showCredits(false)}/>}
   </>}
   {!!msg&&<T color={gold}>{msg}</T>}
  </ScrollView>
  {!wide&&mapAction}
 </View>
}
export {Store} from './Storefront'
