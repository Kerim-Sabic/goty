import React,{useEffect,useState} from 'react'
import {TextInput} from 'react-native'
import {T,Tap,CTA,Pic,white,ink,gold,center,useScreen} from './ui'
import {Option,type Hub} from './Lodge'
import {translate} from './words'
import {backend,cloudBackup,configured,requireSession,confirmSave,removeAccount,requestSave,syncSave,type Backup} from './cloud'
import type {Journey} from './campaign'
import {publicBackup} from '../packages/game-core/backup'
import {reminder} from './reminder'
import {clearPendingPurchases} from './checkout'

type Intent='delete'|'upload'|'restore'|undefined
type Props=Pick<Hub,'save'>&({owner?:string,manage?:boolean,connecting?:false,deleted:()=>void,restore:(j:Journey)=>void}|
 {connecting:true,owner?:never,manage?:never,deleted?:never,restore?:never})
export function Account({save,restore,manage,owner,deleted,connecting}:Props){
 const {h,large}=useScreen()
 const [focus,highlight]=useState<'email'|'code'>()
 const [email,type]=useState(''),[code,enter]=useState(''),[sent,stage]=useState(false)
 const [msg,say]=useState(''),[intent,arm]=useState<Intent>()
 const [backup,review]=useState<Backup|null|undefined>(),[busy,pause]=useState(false)
 const field=(name:'email'|'code')=>({borderRadius:14,fontFamily:'Onest',fontSize:large?21:18,minHeight:54,padding:12,
  backgroundColor:'#FFFAEF',color:ink,borderWidth:3,borderColor:focus===name?'#62D9FF':'#DCB269'})
 async function request(fn:()=>Promise<void>){
   if(busy)return
   say('');pause(true)
   try{await fn()}catch(e){say((e as Error).message)}
   finally{pause(false);arm(undefined)}
 }
 useEffect(()=>{
  if(!configured||!owner)return
  void request(async()=>{
   const {data}=await backend().auth.getSession()
   if(data.session?.user.id!==owner)throw Error('Account changed')
   type(data.session.user.email??'')
   if(!manage)review(await cloudBackup(owner))
  })
 },[owner,manage])
 async function connect(){
   if(owner){if(!manage)review(await cloudBackup(owner));return}
   if(!sent){await requestSave(email,!manage);stage(true);say('Check your email for your code.');return}
   await confirmSave(email,code)
   enter('')
   // The signed-in screen opens with a fresh account key. Verification never uploads.
 }
 function action(key:Intent,fn:()=>Promise<void>){
    if(busy)return
    if(intent!==key){arm(key);return}
    void request(fn)
 }
 return <>
  {!connecting&&<Pic name="realm/0" size={h<690?116:156} style={{alignSelf:'center'}}/>}
  <T title color={white} size={24}>{configured?owner?'Connected':connecting?'Connect your account':'Keep your progress':'Saved on this device'}</T>
  {connecting&&configured&&<T color="#CDE4F1">Sign in to see the store price. Nothing is purchased yet.</T>}
  {!configured?<T color="#BAD8F0">This playtest uses local saves. Cloud accounts are unavailable.</T>:
   <>
    {!owner&&<TextInput testID="account-email" accessibilityLabel={translate(save.locale,'Email address')} value={email} onChangeText={type} style={field('email')} onFocus={()=>highlight('email')} onBlur={()=>highlight(undefined)} placeholderTextColor="#49627C" autoCapitalize="none" autoCorrect={false} autoComplete="email" placeholder={translate(save.locale,'Email address')} keyboardType="email-address" editable={!sent&&!busy} onSubmitEditing={()=>{if(!busy&&!sent)void request(connect)}}/>}
    {sent&&!owner&&<TextInput testID="account-code" accessibilityLabel={translate(save.locale,'Email code')} value={code} onChangeText={enter} style={field('code')} onFocus={()=>highlight('code')} onBlur={()=>highlight(undefined)} placeholderTextColor="#49627C" placeholder={translate(save.locale,'Email code')} keyboardType="numeric" editable={!busy} textContentType="oneTimeCode" onSubmitEditing={()=>{if(!busy)void request(connect)}}/>}
    {owner&&!!email&&<T color={gold} verbatim>{email}</T>}
    {(!owner||!manage&&backup===undefined&&!busy)&&<CTA disabled={busy||!owner&&!(sent?code:email).trim()} label={owner?'Retry':sent?'Verify email':'Email a code'} onPress={()=>void request(connect)}/>}
    {sent&&!owner&&<Tap testID="account-change-email" label="Use another email" face="slate" style={{...center,minHeight:48,paddingHorizontal:14,paddingVertical:6}} disabled={busy} onPress={()=>{stage(false);enter('');say('')}}><T title color={white}>Use another email</T></Tap>}
    {owner&&!manage&&backup===null&&<>
      <T color={white}>This account has no cloud save.</T>
      <T color={gold} size={21} title>{save.xp} XP</T>
      <Option tone="blue" disabled={busy} label={intent==='upload'?'Confirm first save':'Save now'} note="Upload this device’s progress to the account above" action={()=>action('upload',async()=>{
        await syncSave(owner,null);review(await cloudBackup(owner));say('Land saved.')
      })}/>
    </>}
    {owner&&backup&&<>
      <T color={gold}>Cloud</T><T title color={white} size={22}>{backup.journey.save.xp} XP</T>
      <T color={gold}>This device</T><T title color={white} size={22}>{save.xp} XP</T>
      <Option tone={intent==='restore'?'danger':'blue'} disabled={busy} label={intent==='restore'?'Replace this device’s progress':'Load from cloud'} action={()=>action('restore',async()=>{
        const current=await cloudBackup(owner)
        if(current?.revision!==backup.revision){review(current);say('Save changed. Review it again.');return}
        const data=publicBackup(current.journey)
        await reminder(false).catch(()=>false)
        await requireSession(owner)
        restore?.(data)
      })}/>
      <Option tone={intent==='upload'?'danger':'blue'} disabled={busy} label={intent==='upload'?'Replace cloud save':'Save now'} action={()=>action('upload',async()=>{
        await syncSave(owner,backup.revision);review(await cloudBackup(owner));say('Land saved.')
      })}/>
    </>}
    {owner&&!manage&&<Option disabled={busy} label="Sign out" action={()=>void request(async()=>{
      await requireSession(owner)
      const {error}=await backend().auth.signOut({scope:'local'})
      if(error)throw error
      stage(false);review(undefined)
    })}/>}
    {owner&&<Option tone={intent==='delete'?'danger':'slate'} disabled={busy} label={intent==='delete'?'Permanently delete cloud account':'Delete account'} note={intent==='delete'?'This removes your cloud save and account. Your subscription is managed in the store.':'Review before deleting'} action={()=>action('delete',async()=>{
      await removeAccount(owner);clearPendingPurchases(owner);deleted?.()
    })}/>}
   </>}
  {!!msg&&<T color={gold}>{msg}</T>}
  {!connecting&&<T color="#BEDAF0" size={16}>Game progress, preferences and answer reports stay on this device during local play. A shared challenge includes the round code and game settings.</T>}
 </>
}
