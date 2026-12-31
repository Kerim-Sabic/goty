import React,{useEffect,useState} from 'react'
import {TextInput} from 'react-native'
import {T,CTA,Pic,white,ink,gold} from './ui'
import {Option,type Hub} from './Lodge'
import {translate} from './words'
import {backend,cloudBackup,configured,requireSession,confirmSave,removeAccount,requestSave,syncSave,type Backup} from './cloud'
import type {Journey} from './campaign'
import {publicBackup} from '../packages/game-core/backup'
import {reminder} from './reminder'
import {clearPendingPurchases} from './checkout'

type Intent='delete'|'upload'|'restore'|undefined
type Props=Pick<Hub,'save'>&{owner?:string,manage?:boolean,deleted:()=>void,restore:(j:Journey)=>void}
export function Account({save,restore,manage,owner,deleted}:Props){
 const [email,type]=useState(''),[code,enter]=useState(''),[sent,stage]=useState(false)
 const [msg,say]=useState(''),[intent,arm]=useState<Intent>()
 const [backup,review]=useState<Backup|null|undefined>(),[busy,pause]=useState(false)
 const field={borderRadius:12,fontFamily:'Onest',fontSize:18,padding:13,backgroundColor:white,color:ink}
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
  <Pic name="realm/0" size={156} style={{alignSelf:'center'}}/>
  <T title color={white} size={24}>{configured?owner?'Connected':'Keep your progress':'Saved on this device'}</T>
  {!configured?<T color="#BAD8F0">This playtest uses local saves. Cloud accounts are unavailable.</T>:
   <>
    {!owner&&<TextInput value={email} onChangeText={type} style={field} autoCapitalize="none" placeholder={translate(save.locale,'Email address')} keyboardType="email-address" editable={!sent&&!busy}/>}
    {sent&&!owner&&<TextInput value={code} onChangeText={enter} style={field} placeholder={translate(save.locale,'Email code')} keyboardType="numeric" textContentType="oneTimeCode"/>}
    {owner&&!!email&&<T color={gold} verbatim>{email}</T>}
    {(!owner||!manage&&backup===undefined&&!busy)&&<CTA disabled={busy} label={owner?'Retry':sent?'Verify email':'Email a code'} onPress={()=>void request(connect)}/>}
    {owner&&!manage&&backup===null&&<>
      <T color={white}>This account has no cloud save.</T>
      <T color={gold} size={21} title>{save.xp} XP</T>
      <Option label={intent==='upload'?'Confirm first save':'Save now'} note="Upload this device’s progress to the account above" action={()=>action('upload',async()=>{
        await syncSave(owner,null);review(await cloudBackup(owner));say('Land saved.')
      })}/>
    </>}
    {owner&&backup&&<>
      <T color={gold}>Cloud</T><T title color={white} size={22}>{backup.journey.save.xp} XP</T>
      <T color={gold}>This device</T><T title color={white} size={22}>{save.xp} XP</T>
      <Option label={intent==='restore'?'Replace this device’s progress':'Load from cloud'} action={()=>action('restore',async()=>{
        const current=await cloudBackup(owner)
        if(current?.revision!==backup.revision){review(current);say('Save changed. Review it again.');return}
        const data=publicBackup(current.journey)
        await reminder(false).catch(()=>false)
        await requireSession(owner)
        restore(data)
      })}/>
      <Option label={intent==='upload'?'Replace cloud save':'Save now'} action={()=>action('upload',async()=>{
        await syncSave(owner,backup.revision);review(await cloudBackup(owner));say('Land saved.')
      })}/>
    </>}
    {owner&&!manage&&<Option label="Sign out" action={()=>void request(async()=>{
      await requireSession(owner)
      const {error}=await backend().auth.signOut({scope:'local'})
      if(error)throw error
      stage(false);review(undefined)
    })}/>}
    {owner&&<Option label={intent==='delete'?'Permanently delete cloud account':'Delete account'} note={intent==='delete'?'This removes your cloud save and account. Your subscription is managed in the store.':'Review before deleting'} action={()=>action('delete',async()=>{
      await removeAccount(owner);clearPendingPurchases(owner);deleted()
    })}/>}
   </>}
  {!!msg&&<T color={gold}>{msg}</T>}
  <T color="#BEDAF0" size={16}>Game progress, preferences and answer reports stay on this device during local play. A shared challenge includes the round code and game settings.</T>
 </>
}
