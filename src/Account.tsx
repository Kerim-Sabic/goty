import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Platform,TextInput,View} from 'react-native'
import {T,Tap,CTA,Pic,white,ink,gold,center,useScreen} from './ui'
import {Option,type Hub} from './Lodge'
import {translate} from './words'
import {backend,cloudBackup,configured,requireSession,confirmSave,removeAccount,requestSave,syncSave,type Backup} from './cloud'
import type {Journey} from './campaign'
import {publicBackup} from '../packages/game-core/backup'
import {reminder} from './reminder'
import {clearPendingPurchases,detachForDeletion} from './checkout'

// A pending write outlives Back and remount. Never replay it on a deadline.
const writes=new Map<string,Promise<void>>()
const safeErrors=new Set(['Account changed','Could not check the cloud save.','This save needs a compatible version of Witlands.',
 'Save changed. Review it again.','Play a round before saving.','Cloud save changed or unavailable. Reopen this screen to check it.'])
type Intent='delete'|'upload'|'restore'|undefined
// The stored text behind the journey this tab shows, or the localized reason
// it cannot be used: another tab moved on, or the device did not keep it.
export type Device=()=>{ok:true,raw:string}|{ok:false,message:string}
class DeviceIssue extends Error{}
type Props=Pick<Hub,'save'>&{forgetRounds?:(id:string)=>void}&({owner?:string,manage?:boolean,connecting?:false,deleted:()=>void,
  restore:(j:Journey)=>string|undefined,device:Device}|
 {connecting:true,owner?:never,manage?:never,deleted?:never,restore?:never,device?:never})
export function Account({save,restore,device,manage,owner,deleted,connecting,forgetRounds}:Props){
 const {h,large}=useScreen()
 const [focus,highlight]=useState<'email'|'code'>()
 const [email,type]=useState(''),[code,enter]=useState(''),[sent,stage]=useState(false)
 const [message,setMessage]=useState({text:''}),[intent,arm]=useState<Intent>()
 const msg=message.text
 // A second refusal can have the same wording after the player has scrolled.
 const say=(text:string)=>setMessage({text})
 const [backup,review]=useState<Backup|null|undefined>(),[busy,pause]=useState(false)
 const field=(name:'email'|'code')=>({borderRadius:14,fontFamily:'Onest',fontSize:large?21:18,minHeight:54,padding:12,
  backgroundColor:'#FFFAEF',color:ink,borderWidth:3,borderColor:focus===name?'#62D9FF':'#DCB269'})
 const lang={en:0,bs:1,hr:2,sr:3}[save.locale]
 const copy=(en:string,bs:string,hr:string,sr:string)=>[en,bs,hr,sr][lang]
 const cancel=copy('Cancel','Odustani','Odustani','Одустани')
 const consent=copy('I understand','Razumijem','Razumijem','Разумем')
 const pending=copy('Still waiting. The request may complete. Check again before retrying.','Zahtjev se još obrađuje. Provjeri ishod prije novog pokušaja.','Zahtjev se još obrađuje. Provjeri ishod prije novog pokušaja.','Захтев се још обрађује. Провери исход пре новог покушаја.')
 const issue=copy('Could not verify. Check your details and connection.','Provjera nije uspjela. Provjeri podatke i vezu.','Provjera nije uspjela. Provjeri podatke i vezu.','Провера није успела. Провери податке и везу.')
 const [accepted,accept]=useState(false)
 const sequence=useRef(0),locked=useRef(false),previous=useRef<Intent>(undefined)
 const snapshot=useRef<{revision:number|null,local:string|null}>(undefined)
 const input=useRef<React.ComponentRef<typeof TextInput>>(null),otp=useRef<React.ComponentRef<typeof TextInput>>(null)
 function dismiss(){
   if(locked.current)return
   accept(false);arm(undefined);snapshot.current=undefined
 }
 useEffect(()=>{
  if(sent)otp.current?.focus()
 },[sent])
 useEffect(()=>{
  if(Platform.OS!=='web')return
  const target=intent?'cancel':msg&&backup===undefined&&!manage?'retry':previous.current
  previous.current=intent
  if(!target)return
  const el=document.querySelector<HTMLElement>('[data-testid="account-'+target+'"]')
  el?.focus()
  el?.scrollIntoView({block:'center'})
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&intent){e.preventDefault();dismiss()}}
  document.addEventListener('keydown',escape)
  return ()=>document.removeEventListener('keydown',escape)
 },[intent])
 // Return keyboard focus first. Centering that control can scroll the
 // explanation out of view in large type, especially on smaller phones.
 useEffect(()=>{
  if(Platform.OS!=='web'||!message.text||sent&&!owner)return
  document.querySelector<HTMLElement>('[data-testid="account-notice"]')?.scrollIntoView({block:'nearest'})
 },[message,busy,intent,owner,sent])
 async function request(fn:(active:()=>boolean)=>Promise<void>,kind?:Intent){
   if(locked.current)return
   const prior=owner?writes.get(owner):undefined
   if(prior&&fn!==connect){say(pending);return}
   const write=owner&&(kind==='upload'||kind==='delete')?owner:undefined
   let release:()=>void=()=>{}
   if(write)writes.set(write,new Promise<void>(resolve=>{release=resolve}))
   const token=++sequence.current
   const active=()=>sequence.current===token
   locked.current=true
   say('');pause(true)
   const finish=()=>{locked.current=false;pause(false);dismiss()}
   const timer=setTimeout(()=>{
    if(!active())return
    if(write||!owner||prior){say(pending);return}
    ++sequence.current
    review(undefined);say('Could not check the cloud save.');finish()
   },12000)
   try{
    if(prior){say(pending);await prior;if(!active())return;say('')}
    await fn(active)
   }catch(e){
    if(!active())return
    const reason=e instanceof Error?e.message:''
    // A device conflict says nothing about the cloud copy. Keep it on screen.
    const here=e instanceof DeviceIssue
    if(owner&&kind!=='delete'&&!here)review(undefined)
    say(kind==='delete'?'Could not confirm account deletion. Check your connection before trying again.':
      here||safeErrors.has(reason)?reason:issue)
   }finally{
    clearTimeout(timer)
    if(write){writes.delete(write);release()}
    if(active())finish()
   }
 }
 async function connect(active:()=>boolean){
   if(owner){
     const {data}=await backend().auth.getSession()
     if(!active())return
     if(data.session?.user.id!==owner)throw Error('Account changed')
     type(data.session.user.email??'')
     if(!manage){
       const result=await cloudBackup(owner)
       if(active())review(result)
     }
     return
   }
   if(!sent){
    await requestSave(email,!manage)
    if(active()){stage(true);say('Check your email for your code.')}
    return
   }
   await confirmSave(email,code)
   if(active())enter('')
 }
 useLayoutEffect(()=>{
   if(configured&&owner)void request(connect)
   return ()=>{++sequence.current;locked.current=false}
 },[owner,manage])
 function begin(key:NonNullable<Intent>){
  if(!owner||locked.current)return
  try{
   // Review exactly what this tab shows. A stale tab is told before any
   // confirmation, and nothing is uploaded or replaced.
   const shown=key==='delete'?undefined:device?.()
   if(key!=='delete'&&!shown){say(issue);return}
   if(shown&&!shown.ok){say(shown.message);return}
   snapshot.current={revision:backup?.revision??null,local:shown?.ok?shown.raw:null}
   say('');accept(false);arm(key)
  }catch{say(issue)}
 }
 function commit(){
  const expected=snapshot.current
  if(!owner||!intent||!accepted||!expected)return
  void request(async active=>{
   await requireSession(owner)
   if(!active())return
   if(intent==='delete'){
    await detachForDeletion(owner,()=>removeAccount(owner))
    forgetRounds?.(owner)
    clearPendingPurchases(owner)
    const current=(await backend().auth.getSession()).data.session
    if(!current||active()&&current.user.id===owner)deleted?.()
    return
   }
   const unchanged=()=>{
    const now=device?.()
    if(!now)throw Error(issue)
    if(!now.ok)throw new DeviceIssue(now.message)
    if(expected.local===null||now.raw!==expected.local)throw Error('Save changed. Review it again.')
    return now.raw
   }
   if(intent==='upload'){
    const reviewed=unchanged()
    await syncSave(owner,expected.revision,reviewed)
    if(!active())return
    const updated=await cloudBackup(owner)
    if(!active())return
    review(updated)
    say(updated?.revision===(expected.revision??0)+1?'Land saved.':'Save changed. Review it again.')
    return
   }
   unchanged()
   const current=await cloudBackup(owner)
   if(!active())return
   if(!current||current.revision!==expected.revision){review(current);say('Save changed. Review it again.');return}
   const data=publicBackup(current.journey)
   unchanged()
   await requireSession(owner)
   if(!active())return
   unchanged()
   // The device stores the restored journey before it is shown. A refusal
   // leaves this screen, the local save and the cloud copy as they were.
   if(!restore)throw Error(issue)
   const refused=restore(data)
   if(refused)throw new DeviceIssue(refused)
   // A failed restore must leave the existing device reminder intact.
   await reminder(false).catch(()=>false)
  },intent)
 }
 const summary=intent==='delete'?copy(
  'Your account and cloud save will be permanently deleted. Local progress stays. Cancel subscriptions separately in the store.',
  'Račun i napredak u oblaku trajno se brišu. Napredak na uređaju ostaje. Pretplatu otkaži zasebno u prodavnici.',
  'Račun i napredak u oblaku trajno se brišu. Napredak na uređaju ostaje. Pretplatu otkaži zasebno u trgovini.',
  'Налог и напредак у облаку трајно се бришу. Напредак на уређају остаје. Претплату откажи засебно у продавници.'):
  intent==='restore'?copy('Local progress and settings will be replaced. Reminders turn off. The cloud copy stays.',
  'Napredak i postavke uređaja bit će zamijenjeni. Podsjetnici se gase. Kopija u oblaku ostaje.',
  'Napredak i postavke uređaja bit će zamijenjeni. Podsjetnici se gase. Kopija u oblaku ostaje.',
  'Напредак и подешавања на уређају биће замењени. Подсетници се гасе. Копија у облаку остаје.'):
  backup?copy('This device keeps its progress and settings. They replace the cloud copy.',
  'Napredak i postavke ostaju na uređaju i zamjenjuju kopiju u oblaku.',
  'Napredak i postavke ostaju na uređaju i zamjenjuju kopiju u oblaku.',
  'Напредак и подешавања остају на уређају и замењују копију у облаку.'):'Upload this device’s progress to the account above'
 const notice=!!msg&&<View accessibilityLiveRegion="polite" testID="account-notice"><T color={gold}>{msg}</T></View>
 if(intent&&owner)return <>
   <T title color={white} size={22}>{intent==='delete'?'Delete account':intent==='upload'?'Save now':'Load from cloud'}</T>
   <T color={gold} verbatim>{email}</T>
   {intent!=='delete'&&<T color={white} verbatim>{translate(save.locale,'This device')} · {save.xp} XP{backup?'\n'+translate(save.locale,'Cloud')+' · '+backup.journey.save.xp+' XP':''}</T>}
   <T color={white} size={16}>{summary}</T>
   <Option tid="account-cancel" label={cancel} disabled={busy} action={dismiss}/>
   <Tap testID="account-ack" face={accepted?'blue':'slate'} label={consent} hint={translate(save.locale,summary)} selected={accepted} disabled={busy} style={{...center,minHeight:50,paddingHorizontal:10}} onPress={()=>accept(!accepted)}>
    <T title color={white}>{accepted?'✓  ':'○  '}{consent}</T>
   </Tap>
   <Option tid="account-confirm" tone={intent==='upload'&&!backup?'blue':'danger'} disabled={busy||!accepted}
    label={intent==='delete'?'Permanently delete cloud account':intent==='restore'?'Replace this device’s progress':backup?'Replace cloud save':'Confirm first save'} action={commit}/>
   {notice}
 </>
 return <>
  {!connecting&&<Pic name="realm/0" size={h<690?116:156} style={{alignSelf:'center'}}/>}
  <T title color={white} size={24}>{configured?owner?'Connected':connecting?'Connect your account':'Keep your progress':'Saved on this device'}</T>
  {connecting&&configured&&<T color="#CDE4F1">Sign in to see the store price. Nothing is purchased yet.</T>}
  {!configured?<T color="#BAD8F0">This playtest uses local saves. Cloud accounts are unavailable.</T>:
   <>
    {!owner&&<TextInput ref={input} testID="account-email" accessibilityLabel={translate(save.locale,'Email address')} value={email} onChangeText={type} style={field('email')} onFocus={()=>highlight('email')} onBlur={()=>highlight(undefined)} placeholderTextColor="#49627C" autoCapitalize="none" autoCorrect={false} autoComplete="email" placeholder={translate(save.locale,'Email address')} keyboardType="email-address" editable={!sent&&!busy} onSubmitEditing={()=>{if(!busy&&!sent&&email.trim())void request(connect)}}/>}
    {sent&&!owner&&<TextInput ref={otp} testID="account-code" accessibilityLabel={translate(save.locale,'Email code')} value={code} onChangeText={enter} style={field('code')} onFocus={()=>highlight('code')} onBlur={()=>highlight(undefined)} placeholderTextColor="#49627C" placeholder={translate(save.locale,'Email code')} keyboardType="numeric" editable={!busy} textContentType="oneTimeCode" onSubmitEditing={()=>{if(!busy&&code.trim())void request(connect)}}/>}
    {owner&&!!email&&<T color={gold} verbatim>{email}</T>}
    {owner&&notice}
    {(!owner||(!email||!manage&&backup===undefined)&&!busy)&&<CTA testID={owner?"account-retry":undefined} disabled={busy||!owner&&!(sent?code:email).trim()} label={owner?'Retry':sent?'Verify email':'Email a code'} onPress={()=>void request(connect)}/>}
    {sent&&!owner&&<Tap testID="account-change-email" label="Use another email" face="slate" style={{...center,minHeight:48,paddingHorizontal:14,paddingVertical:6}} disabled={busy} onPress={()=>{stage(false);enter('');say('');requestAnimationFrame(()=>input.current?.focus())}}><T title color={white}>Use another email</T></Tap>}
    {owner&&!manage&&backup===null&&<>
      <T color={white}>This account has no cloud save.</T>
      <T color={gold} size={21} title>{save.xp} XP</T>
    </>}
    {owner&&backup&&<>
      <T color={gold}>Cloud</T><T title color={white} size={22}>{backup.journey.save.xp} XP</T>
      <T color={gold}>This device</T><T title color={white} size={22}>{save.xp} XP</T>
      <Option tid="account-restore" tone="blue" disabled={busy} label="Load from cloud" action={()=>begin('restore')}/>
    </>}
    {owner&&!manage&&backup!==undefined&&<Option tid="account-upload" tone="blue" disabled={busy} label="Save now" action={()=>begin('upload')}/>}
    {owner&&!manage&&<Option disabled={busy} label="Sign out" action={()=>void request(async active=>{
      await requireSession(owner)
      if(!active())return
      const {error}=await backend().auth.signOut({scope:'local'})
      if(error)throw error
      if(active()){stage(false);review(undefined)}
    })}/>}
    {owner&&!!email&&<Option tid="account-delete" disabled={busy} label="Delete account" note="Review before deleting" action={()=>begin('delete')}/>}
   </>}
  {!owner&&notice}
  {!connecting&&<T color="#BEDAF0" size={16}>Game progress, preferences and answer reports stay on this device during local play. A shared challenge includes the round code and game settings.</T>}
 </>
}
