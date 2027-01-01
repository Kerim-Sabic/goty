import {readyEditions} from '../packages/game-core/currentPlay'
import {LASSO_RECEIPT} from '../packages/game-core/lassoReceipt'
import {Platform,AppState} from 'react-native'
import {useEffect,useRef,useState,useCallback} from 'react'
import type {Ask,Answers,Call,Realm,Ticket,Reply} from '../server/contract'
import {CLIENT_DAILY_REVS} from '../packages/game-core/dailyRevision'
import {CLIENT_SCALE_REVS} from '../packages/game-core/scaleRevision'
import {utcDate} from '../packages/game-core/common'
import {HOUR} from '../packages/game-core/world'
import {WIRE,topics} from '../server/contract'
import {backend,configured} from './cloud'
import {local} from './campaign'

export const hostedTest=Platform.OS==='web'&&typeof document!=='undefined'&&document.querySelector('meta[name="witlands-local"]')!==null
const development:Call=async ask=>{
 const res=await fetch('/_play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ask)})
 if(!res.ok)throw Error('Connection interrupted')
 return res.json()
}
const cloud:Call=async ask=>{
 const {data,error}=await backend().functions.invoke('play',{body:ask})
 if(error||!data)throw Error('Connection interrupted')
 return data
}
export class RuleError extends Error {
 fault:string
 startAt?:number
 current?:Realm
 constructor(response:{error:string,reason?:string,startAt?:number,current?:Realm}){
  const labels:Record<string,string>={upgrade:'Update Witlands to reconnect',limit:'Daily limit reached',invalid_moves:'Round rejected',expired:'Round expired',wait:'Waiting for both players',busy:'Finish the open round first',too_fast:'Moves arrived too early',auth:'Sign in through Save your land',duel:'Check your duel code',daily_used:'Daily already played',no_realm:'Join a crew first',conflict:'The world changed. Try again.',game:'Game unavailable'}
  super(labels[response.error]??response.reason??'Round unavailable')
  this.fault=response.error;this.startAt=response.startAt;this.current=response.current
 }
}
export type Request=<A extends Ask>(body:A)=>Promise<Answers[A['op']] & {ok:true,now:number}>
// Let the UI offer a manual retry with the original ticket if the connection
// disappears during a save. Do not replay writes on a timer.
export function withDeadline<T>(call:Promise<T>):Promise<T>{
 return new Promise<T>((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Connection interrupted')),12000)
   call.then(v=>{clearTimeout(timeout);resolve(v)},e=>{clearTimeout(timeout);reject(e)})
 })
}
export function useService(){
 const [user,identify]=useState<string|undefined>(hostedTest?'local':undefined)
 const [hello,welcome]=useState<Answers['hello']>()
 const [realm,keep]=useState<Realm>()
 const [status,remember]=useState<Answers['daily.status']>()
 // A failed refresh is one interruption until a successful sync. Keep it
 // separate from explicit errors so polling cannot hide a failed action.
 const [message,warn]=useState('')
 const [outage,network]=useState<'ok'|'notice'|'quiet'>('ok')
 const automatic=outage!=='ok'&&!message
 const problem=message||(outage==='notice'?'Connection interrupted':'')
 const dismiss=()=>{
   if(!message||message==='Connection interrupted')network(state=>state==='notice'?'quiet':state)
   warn('')
 }
 const [connected,reach]=useState(true)
 const [foreground,visible]=useState(true)
 const generation=useRef(0)
 const revision=useRef(0)
 // The hosted guest uses an HttpOnly cookie. It can change while the UI is
 // mounted even though the hook's local transport name stays the same.
 const sessionUser=useRef<string|undefined>(undefined)
 const changeWar=useCallback((war?:Answers['hello']['war'])=>{
   ++revision.current
   welcome(prev=>prev&&{...prev,war})
 },[])
 const call=hostedTest?development:cloud
 const request:Request=useCallback(async <A extends Ask>(body:A)=>{
    const id=generation.current
    const supported=body.op==='round.start'||body.op==='war.attack'||body.op==='war.raid'||body.op.startsWith('duel.')
    // Fetch rejection text differs by browser and is not a localized game
    // error. Preserve rule errors in a successful response below.
    const result=await withDeadline(call(supported?{...body,supports:{editions:[...readyEditions],scale:[...CLIENT_SCALE_REVS],...(body.op!=='round.start'||body.game==='lasso'?{lasso:LASSO_RECEIPT}:{}),...(body.op==='round.start'&&body.game==='nobody'&&body.mode==='daily'?{daily:[...CLIENT_DAILY_REVS]}:{})}}:body))
      .catch(()=>{throw Error(id===generation.current?'Connection interrupted':'Account changed')})
    if(id!==generation.current)throw Error('Account changed')
    if(!result.ok)throw new RuleError(result)
    return result
 },[call])
 const update=useCallback((v:Realm)=>{
    if(!v.world?.players?.[local])return
    keep(p=>p&&p.realm===v.realm&&(p.v>v.v||p.v===v.v&&p.world.now>v.world.now)?p:v)
 },[])
 const refresh=useCallback(async()=>{
    const res=await request({op:'war.state',as:local})
    if(!('same' in res)){update(res);return res}
 },[request,update])
 const daily=useCallback(async()=>{remember(await request({op:'daily.status'}))},[request])
 const bootstrap=useCallback(async()=>{
   if(!user)return
   let id=generation.current
   const version=++revision.current
   try{
    const info=await request({op:'hello'})
    if(version!==revision.current||id!==generation.current)return
    if(sessionUser.current!==undefined&&sessionUser.current!==info.user){
      id=++generation.current
      keep(undefined);remember(undefined);network('ok');warn('')
    }
    sessionUser.current=info.user
    if(info.wire!==WIRE){
      welcome(undefined);keep(undefined);remember(undefined)
      reach(false);network('ok');warn('Update Witlands to reconnect')
      return
    }
    welcome(info)
    if(!info.realm)keep(undefined)
    await Promise.all([daily(),info.realm?refresh():null])
    if(id===generation.current&&version===revision.current){
      reach(true);network('ok')
      warn(previous=>previous==='Connection interrupted'||previous==='Update Witlands to reconnect'?'':previous)
    }
   }catch{
    if(id===generation.current&&version===revision.current){
      reach(false);network(state=>state==='ok'?'notice':state)
    }
   }
 },[request,user,daily,refresh])
 useEffect(()=>{
    if(hostedTest||!configured)return
    const auth=backend().auth
    let version=0
    const sub=auth.onAuthStateChange((_event,session)=>{version++;identify(session?.user.id)})
    // A second tab may have signed out even when BroadcastChannel is absent.
    // Never infer authentication from another tab's event payload.
    const reconcile=()=>{
      const check=++version
      void auth.getSession().then(({data,error})=>{
        if(check===version)identify(error?undefined:data.session?.user.id)
      }).catch(()=>{if(check===version)identify(undefined)})
    }
    if(Platform.OS==='web'){
      window.addEventListener('storage',reconcile)
      window.addEventListener('focus',reconcile)
    }
    return ()=>{
      version++;sub.data.subscription.unsubscribe()
      if(Platform.OS==='web'){
        window.removeEventListener('storage',reconcile)
        window.removeEventListener('focus',reconcile)
      }
    }
 },[])
 useEffect(()=>{
    const handle=AppState.addEventListener('change',state=>visible(state==='active'))
    return ()=>handle.remove()
 },[])
 useEffect(()=>{
   generation.current++
   welcome(undefined);keep(undefined);remember(undefined)
   sessionUser.current=undefined
   network('ok');warn('')
   if(user)void bootstrap()
   return ()=>{generation.current++}
 },[user,bootstrap])
 useEffect(()=>{
   if(!user||!foreground)return
   if(!hello){const retry=setInterval(bootstrap,13000);return ()=>clearInterval(retry)}
   const sync=()=>void bootstrap()
   const interval=setInterval(sync,hostedTest?12000:30000)
   if(hostedTest)return ()=>clearInterval(interval)
   const client=backend()
   let live=true,channel:ReturnType<typeof client.channel>|undefined
   void client.realtime.setAuth().then(()=>{
    if(live)channel=client.channel(topics.user(hello.user),{config:{private:true}})
      .on('broadcast',{event:'war'},()=>void refresh().catch(()=>reach(false)))
      .on('broadcast',{event:'duel'},sync).on('broadcast',{event:'siege'},sync).subscribe()
   }).catch(()=>{})
   return ()=>{live=false;clearInterval(interval);if(channel)void client.removeChannel(channel)}
 },[foreground,user,!!hello,hello?.user,refresh,bootstrap])
 useEffect(()=>{
   const key=realm?.realm
   if(!key||!foreground)return
   const timer=setInterval(async()=>{
     try{
       const r=await request({op:'war.state',as:local,v:realm.v,day:utcDate(realm.world.now),hour:Math.floor(realm.world.now/HOUR)})
       if(!('same' in r)&&r.realm===key)update(r)
       reach(true)
     }catch{reach(false)}
   },hostedTest?1300:5000)
   return ()=>clearInterval(timer)
 },[realm?.realm,realm?.v,realm?.world.now,foreground,request,update])
 return {call,request,user,realm,hello,hostedTest,connected,status,refresh,daily,bootstrap,update,changeWar,problem,warn,automatic,dismiss}
}
export type Connection=ReturnType<typeof useService>
