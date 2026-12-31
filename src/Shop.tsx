import React,{useEffect,useRef,useState} from 'react'
import {Animated,View,Pressable,ScrollView,Platform,Linking} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {translate} from './words'
import type {Save} from '../packages/game-core/progress'
import {T,Tap,CTA,IconFace,spread,center,white,gold,ink,useScreen} from './ui'
import {navy} from './Chrome'
import {Titlebar,Option,type Hub} from './Lodge'
import {Account} from './Account'
import {Credits} from './Credits'
import {creditText} from './CreditCopy'
import type {Journey} from './campaign'
import {reminder,reminderLanguage} from './reminder'
import {getConsent,setConsent} from './analytics'

const pages=Platform.OS==='web'&&typeof location!=='undefined'?location.origin:process.env.EXPO_PUBLIC_WEB_URL
const privacy=pages&&/^https?:\/\//.test(pages)?new URL('/privacy.html',pages).href:undefined
const labels={sound:'Sound effects',music:'Ambience',score:'Music',haptics:'Vibration',calm:'Calm mode',alerts:'Daily reminder',reduced:'Reduced motion',large:'Large text'}
const languages={en:'English',bs:'Bosanski',hr:'Hrvatski',sr:'Српски'} as const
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
 change:(next:boolean)=>void,children?:React.ReactNode
}
function Setting({id,label,value,change,disabled=false,hint,children}:SettingProps){
 const {reduced,calm,tap}=useScreen(),still=reduced||calm
 const [focus,highlight]=useState(false)
 const slide=useRef<Animated.Value|null>(null)
 const offset=slide.current??(slide.current=new Animated.Value(value?29:0))
 useEffect(()=>{
  const toValue=value?29:0
  if(still){offset.setValue(toValue);return}
  const motion=Animated.spring(offset,{toValue,speed:36,bounciness:4,useNativeDriver:Platform.OS!=='web'})
  motion.start()
  return ()=>motion.stop()
 },[offset,still,value])
 const toggle=()=>{if(!disabled){tap();change(!value)}}
 // RN Web handles Enter on switches, but reserves Space for buttons.
 return <Pressable onKeyDown={event=>{
   if(Platform.OS==='web'&&event.nativeEvent.key===' '&&!event.defaultPrevented){
    event.preventDefault();if(!event.nativeEvent.repeat)toggle()
   }
  }} accessibilityRole="switch" accessibilityState={{checked:value,disabled}}
   aria-checked={value} testID={id} accessibilityLabel={label} accessibilityHint={hint}
   disabled={disabled} onFocus={()=>highlight(true)} onBlur={()=>highlight(false)} onPress={toggle}
   style={({pressed})=>({...spread,minHeight:49,paddingHorizontal:5,paddingVertical:3,gap:10,
    borderRadius:12,borderWidth:2,borderColor:focus?'#98E3FF':'transparent',
    backgroundColor:pressed?'#25466A':'transparent',opacity:disabled?.62:1})}>
  {({pressed})=><>
   <View style={{flex:1,minWidth:0,gap:2}}>
    <T verbatim color={white} size={18} style={{textAlign:'left'}}>{label}</T>
    {children}
   </View>
   <View pointerEvents="none" style={{width:65,height:36,justifyContent:'center'}}>
    <LinearGradient colors={value?['#07656C','#0EBC97']:['#07182D','#253F59']}
     style={{height:28,borderRadius:15,borderWidth:1.5,borderColor:value?'#89FFE3':'#6483A0'}}/>
    <Animated.View style={{position:'absolute',left:0,transform:[{translateX:offset},{scale:pressed&&!still?.91:1}]}}>
     <IconFace size={36} active={value}/>
    </Animated.View>
   </View>
  </>}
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
 return <View style={{borderTopWidth:1,borderColor:'#33506F',paddingVertical:6}}>
  <Setting id="toggle-analytics" label={copy.label} hint={copy.detail} value={enabled} change={toggle}/>
  <T verbatim color="#BAD8F0" size={15} style={{textAlign:'left'}}>{copy.detail}</T>
  {failed&&<View accessibilityLiveRegion="polite"><T verbatim color={gold}>{copy.error}</T></View>}
 </View>
}
export function Settings({save,set,patchSettings,go,back,restore,manage,initialAccount,accountId,forgetRounds}:Hub&{patchSettings:(patch:Partial<Save['settings']>)=>void,forgetRounds?:(id:string)=>void,accountId?:string,initialAccount?:boolean,manage?:boolean,back:()=>void,restore:(j:Journey)=>void}){
 const {h}=useScreen(),small=h<690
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
 return <View style={{flex:1,backgroundColor:navy}}>
  <Titlebar label={account?manage?'Manage account':'Save your land':'Settings'} back={()=>account&&!initialAccount&&!manage?open(false):back()}/>
  <ScrollView contentContainerStyle={{paddingHorizontal:small?12:17,paddingVertical:small?5:12,gap:account?10:6}} keyboardShouldPersistTaps="handled">
   {account?<Account key={accountId??'guest'} owner={accountId} forgetRounds={forgetRounds} deleted={()=>say('Account deleted.')} manage={manage} save={save} restore={restore}/>:<>
    <View>
     {(Object.keys(labels) as (keyof typeof labels)[]).map(k=><React.Fragment key={k}>
     <Setting
      label={translate(save.locale,labels[k])} id={'toggle-'+k} value={save.settings[k]||k==='alerts'&&enabling}
      disabled={k==='alerts'&&save.settings.calm} change={v=>change(k,v)}
      hint={k==='calm'?translate(save.locale,'No notifications, streaks or timers'):undefined}>
      {k==='calm'&&<T color="#BAD8F0" size={15} style={{textAlign:'left'}}>No notifications, streaks or timers</T>}
     </Setting>
     {k==='alerts'&&!!reminderNotice&&<View accessibilityRole="alert" accessibilityLiveRegion="polite" testID="reminder-notice">
       <T color={gold} size={15} style={{textAlign:'left',paddingHorizontal:7}}>{reminderNotice}</T>
     </View>}
    </React.Fragment>)}
    </View>
    <T title color={gold} size={20}>Puzzle language</T>
    <View style={{...spread,flexWrap:'wrap',rowGap:5,marginBottom:4}}>
     {(Object.keys(languages) as (keyof typeof languages)[]).map(k=>
      <Tap key={k} label={languages[k]} selected={k===save.locale} face={k===save.locale?'gold':'blue'}
       style={{...center,width:'49%',minHeight:48,paddingHorizontal:8}}
       onPress={()=>void chooseLanguage(k)}>
       <T verbatim title color={k===save.locale?ink:white}>{languages[k]}</T>
      </Tap>)}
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
  <CTA style={{margin:small?10:17}} size={small?21:24} label="Back to map" testID="back-map" onPress={()=>go('Map')}/>
 </View>
}
export {Store} from './Storefront'
