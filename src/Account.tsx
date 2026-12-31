import React,{useEffect,useState} from 'react'
import {TextInput} from 'react-native'
import {T,CTA,Pic,white,ink,gold} from './ui'
import {Option,type Hub} from './Lodge'
import {translate} from './words'
import {backend,cloudBackup,configured,confirmSave,removeAccount,requestSave,syncSave,type Backup} from './cloud'
import type {Journey} from './campaign'
import {mirrorRights} from '../packages/game-core/receipts'
import {publicBackup} from '../packages/game-core/backup'
import {reminder} from './reminder'

type Intent='delete'|'upload'|'restore'|undefined
type Props=Pick<Hub,'save'|'set'>&{manage?:boolean,restore:(j:Journey)=>void}
export function Account({save,set,restore,manage}:Props){
 const [email,type]=useState(''),[code,enter]=useState(''),[sent,stage]=useState(false)
 const [msg,say]=useState(''),[logged,user]=useState(false),[intent,arm]=useState<Intent>()
 const [backup,review]=useState<Backup|null|undefined>(),[busy,pause]=useState(false)
 const field={borderRadius:12,fontFamily:'Onest',fontSize:18,padding:13,backgroundColor:white,color:ink}
 async function request(fn:()=>Promise<void>){
   if(busy)return
   say('');pause(true)
   try{await fn()}catch(e){say((e as Error).message)}
   finally{pause(false);arm(undefined)}
 }
 useEffect(()=>{
  if(configured)void request(async()=>{
   const {data}=await backend().auth.getSession()
   if(data.session){user(true);if(!manage)review(await cloudBackup())}
  })
 },[])
 async function connect(){
   if(!logged&&!sent){await requestSave(email,!manage);stage(true);say('Check your email for your code.');return}
   if(!logged){await confirmSave(email,code);user(true);enter('')}
   if(manage)return
   const copy=await cloudBackup()
   review(copy)
   if(!manage&&!copy){await syncSave();review(await cloudBackup());say('Land saved.')}
 }
 function action(key:Intent,fn:()=>Promise<void>){
    if(busy)return
    if(intent!==key){arm(key);return}
    void request(fn)
 }
 return <>
  <Pic name="realm/0" size={156} style={{alignSelf:'center'}}/>
  <T title color={white} size={24}>{configured?logged?'Connected':'Keep your progress':'Saved on this device'}</T>
  {!configured?<T color="#BAD8F0">This playtest uses local saves. Cloud accounts are unavailable.</T>:
   <>
    {!logged&&<TextInput value={email} onChangeText={type} style={field} autoCapitalize="none" placeholder={translate(save.locale,'Email address')} keyboardType="email-address" editable={!sent&&!busy}/>}
    {sent&&!logged&&<TextInput value={code} onChangeText={enter} style={field} placeholder={translate(save.locale,'Email code')} keyboardType="numeric" textContentType="oneTimeCode"/>}
    {(!logged||!manage&&!backup)&&<CTA disabled={busy} label={logged?'Save now':sent?'Verify email':'Email a code'} onPress={()=>void request(connect)}/>}
    {logged&&backup&&<>
      <T color={gold}>Cloud</T><T title color={white} size={22}>{backup.journey.save.xp} XP</T>
      <T color={gold}>This device</T><T title color={white} size={22}>{save.xp} XP</T>
      <Option label={intent==='restore'?'Replace this device’s progress':'Load from cloud'} action={()=>action('restore',async()=>{
        const current=await cloudBackup()
        if(current?.revision!==backup.revision){review(current);say('Save changed. Review it again.');return}
        const data=publicBackup(current.journey)
        await reminder(false).catch(()=>false)
        restore(data)
      })}/>
      <Option label={intent==='upload'?'Replace cloud save':'Save now'} action={()=>action('upload',async()=>{
        await syncSave(backup.revision);review(await cloudBackup());say('Land saved.')
      })}/>
    </>}
    {logged&&!manage&&<Option label="Sign out" action={()=>void request(async()=>{
      const {error}=await backend().auth.signOut({scope:'local'})
      if(error)throw error
      user(false);stage(false);review(null);set(mirrorRights(save,[]))
    })}/>}
    {logged&&<Option label={intent==='delete'?'Permanently delete cloud account':'Delete account'} note={intent==='delete'?'This removes your cloud save and account. Your subscription is managed in the store.':'Review before deleting'} action={()=>action('delete',async()=>{
      await removeAccount();user(false);stage(false);review(null);set(mirrorRights(save,[]));say('Account deleted.')
    })}/>}
   </>}
  {!!msg&&<T color={gold}>{msg}</T>}
  <T color="#BEDAF0" size={16}>Game progress, preferences and answer reports stay on this device during local play. A shared challenge includes the round code and game settings.</T>
 </>
}
