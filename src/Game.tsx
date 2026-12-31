import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {View,ScrollView,AccessibilityInfo,AppState,Platform} from 'react-native'
import {dailySeed,seedFor,utcDate,ids,type GameId,type Mode} from '../packages/game-core/common'
import * as Linking from 'expo-linking'
import {goals,takeIsland,frontierScore} from '../packages/game-core/achievements'
import {reward,consumeDaily,type Save} from '../packages/game-core/progress'
import {attackTicket,defense,canAttack,type World} from '../packages/game-core/world'
import {prepareArt} from './prepareArt'
import {FlyInto,type Focus} from './Camera'
import {Recent} from './Recent'
import {newComparison,scale,chain,type ScaleRound} from '../packages/game-core/scale'
import {useScreen,Screen,Pic,T,CTA,Tap,fill,white,ink,row,center,gold,spread} from './ui'
import {ScaleView} from './ScaleView'
import {fx,warm,ambient,configureAudio,mix,audioForeground} from './sound'
import {Compass,Back,navy} from './Chrome'
import {Island,focusFor,type Plot} from './Island'
import {useTimeline,Tally,Frame} from './Motion'
import {games,titles,parseTicket,replayVariant,PlaySession,type Ticket,type Finished} from './Arcade'
import {Hero,Treasure,Collections,Character,heroPic} from './Lodge'
import {Play,Results} from './ArcadeHub'
import {TerraceClock} from './ArcadeDisplay'
import {Moment} from './Moment'
import {Siege} from './Siege'
import {finishRound} from '../packages/game-core/world'
import {Territory} from './Territory'
import {Crew} from './Crew'
import {translate} from './words'
import {Duels} from './Duels'
import {Rooms} from './Rooms'
import {RuleError,useService} from './service'
import type {Duel} from '../server/contract'
import {LiveSiege} from './LiveSiege'
import {refreshRights} from './checkout'
import {restoreBackup} from '../packages/game-core/backup'
import {mirrorRights} from '../packages/game-core/receipts'
import {Monthly} from './Monthly'
import {Plus} from './Plus'
import {archiveRound} from '../packages/game-core/plus'
import {Season} from './Season'
import {Settings,Store} from './Shop'
import {type Journey,discoveries,loadJourney,current,newWorld,worldOf,putWorld,local,conclude,storageKey,dispute,type Pending} from './campaign'
import {art} from './art'
import {SkyWorld,WorldTitle,realms} from './Realms'

function challenge(ticket:Ticket){
 const base=Platform.OS==='web'?window.location.origin+window.location.pathname:process.env.EXPO_PUBLIC_WEB_URL||'witlands://play'
 const q=new URLSearchParams({game:ticket.id,mode:ticket.mode,locale:ticket.locale,difficulty:ticket.difficulty,seed:String(ticket.seed)})
 if(ticket.variant)q.set('variant',ticket.variant)
 if(ticket.mode==='daily'&&ticket.day)q.set('day',ticket.day)
 return base+'?'+q
}
export function Game(){
 const screen=useScreen()
 const [boot]=useState(loadJourney)
 const [j,saveJourney]=useState<Journey>(()=>({...boot,save:mirrorRights(boot.save,[])})),{save}=j,world=worldOf(j)
 const priorChoice=useRef<Save|undefined>(boot.save)
 const inventoryRequest=useRef(0)
 const verifiedAt=useRef(0)
 const net=useService()
 const [shared,selectMap]=useState(false),liveRealm=shared?net.realm:undefined
 const [room,selectRoom]=useState<Duel>(),[invite,inviteTo]=useState<string|undefined>(()=>Platform.OS==='web'?new URLSearchParams(window.location.search).get('duel')?.slice(0,32):undefined)
 const [resume,resumeMatch]=useState<string>()
 const [crewSiege,setCrewSiege]=useState(false),[practice,markPractice]=useState(true)
 const [waiting,busy]=useState(false),lock=useRef(false),[retry,hold]=useState<Finished>()
 const [osReduced,reduce]=useState(false)
 const [ticket,enter]=useState<Ticket|undefined>(()=>parseTicket(new URLSearchParams(Platform.OS==='web'?window.location.search:'')))
 const [returnTo,returnAfterSharing]=useState('Results')
 const [result,showResult]=useState<Finished>()
 const url=new URLSearchParams(Platform.OS==='web'?window.location.search:'')
 const [size,players]=useState<1|5>(url.get('size')==='5'?5:1)
 const [siegeSeed,startSiege]=useState(()=>Number(url.get('seed'))||Date.now()%2**31)
 const [practiceLocale,clearPracticeLocale]=useState(()=>url.get('game')==='siege'?
   (['en','bs','hr','sr'] as const).find(l=>l===url.get('locale')):undefined)
 const [outcome,mark]=useState('')
 const [groupCode,group]=useState<string|undefined>(()=>url.get('room')?.slice(0,16))
 const [page,setPage]=useState(url.get('account')==='delete'?'Manage':url.has('room')?'Rooms':url.has('duel')?'Duels':url.get('game')==='siege'?'SiegeMatch':ticket?'Session':save.started?'Map':'Round')
 const [intro,first]=useState(!save.started)
 const [round,setRound]=useState<ScaleRound>(()=>scale.generate(0,'easy'))
 const [nonce,rerun]=useState(0)
 const [score,setScore]=useState<number|null>(null)
 const [replay,runCapture]=useState(false)
 const [selectedPlot,choosePlot]=useState(7)
 const claimed=useRef<number|undefined>(undefined)
 const [warning,warn]=useState(false)
 const [preference,prefer]=useState<GameId>()
 const [target,focus]=useState<number>()
 const [notice,announce]=useState('')
 const [initial,pick]=useState<GameId>(ticket?.id??'scale')
 const [whileAway,since]=useState<number>()
 const [back,previous]=useState('Map')
 const origin=useRef<Focus|undefined>(undefined)
 const pending=useRef<Pending|undefined>(undefined),started=useRef(Date.now()),marker=useRef<number|undefined>(undefined)
 const {settings}=save,reduced=osReduced||settings.reduced||settings.calm
 function set(p:Partial<Save>){saveJourney(j=>({...j,save:{...j.save,...p}}))}
 function update(w:World){saveJourney(j=>putWorld(j,w))}
 function go(where:string){
   origin.current=undefined
   if(where==='Islands'){selectMap(false);choosePlot(7)}
   if(where==='Islands'||where==='War'||where==='Golden')claimed.current=undefined
   if(where==='Share'){returnAfterSharing(page);runCapture(false);setPage(where);return}
   runCapture(false);focus(undefined);prefer(undefined);announce('');setScore(null)
   if(where==='Rooms')group(undefined)
   if(where==='Settings'||where==='Manage'||where==='Connect'){previous(page);setPage(where);return}
   if(where==='War'||where==='Golden'||where==='Islands'){
     if(where==='Golden')focus((liveRealm?.world??world).golden)
     saveJourney(j=>({...j,territory:where!=='Islands'}))
     where='Map'
   }
   if(where==='Map')saveJourney(j=>putWorld(j,current(worldOf(j))))
   if(where==='Map'&&!j.territory&&claimed.current!==undefined){
     choosePlot(claimed.current);claimed.current=undefined;runCapture(true)
   }
   setPage(where)
 }
 const hub={save,set,go}
 const inbound=useRef(url.has('room')||url.has('account')?null:url.get('duel'))
 useEffect(()=>{
   if(!net.user){selectMap(false);selectRoom(undefined)}
   verifiedAt.current=0
   // Never let an old response grant inventory to the next signed-in player.
   saveJourney(v=>v.save.owned.length?{...v,save:mirrorRights(v.save,[])}:v)
   if(net.hostedTest||!net.user)return
   const user=net.user
   const check=()=>{
    const seq=++inventoryRequest.current
    // A failed refresh must not prolong an offline subscription indefinitely.
    if(verifiedAt.current&&Date.now()-verifiedAt.current>=86400000){
      verifiedAt.current=0
      saveJourney(v=>({...v,save:mirrorRights(v.save,[])}))
    }
    void refreshRights(user).then(ids=>{
     if(seq!==inventoryRequest.current)return
     verifiedAt.current=Date.now()
     const old=priorChoice.current
     priorChoice.current=undefined
     saveJourney(v=>{
       const profile=old&&old.role===v.save.role?{...v.save,
        skin:old.skin>=4&&!v.save.skin?old.skin:v.save.skin,
        landmark:v.save.landmark??old.landmark}:v.save
       return {...v,save:mirrorRights(profile,ids)}
     })
    }).catch(()=>{})
   }
   check()
   const foreground=AppState.addEventListener('change',s=>{if(s==='active')check()})
   const refresh=setInterval(()=>{if(AppState.currentState==='active')check()},30*60*1000)
   return ()=>{inventoryRequest.current++;priorChoice.current=undefined;foreground.remove();clearInterval(refresh)}
 },[net.user])
 useEffect(()=>{
   if(net.hello&&inbound.current){
     inviteTo(inbound.current.slice(0,32));inbound.current=null;selectRoom(undefined);setPage('Duels')
   }
 },[net.hello])
 async function transact(action:()=>Promise<void>){
   if(lock.current)return
   lock.current=true;busy(true);net.warn('')
   try{await action()}catch(e){
     if(e instanceof RuleError&&(e.fault==='busy'||e.fault==='expired'))void net.bootstrap()
     net.warn((e as Error).message||'Connection interrupted')
   }
   finally{lock.current=false;busy(false)}
 }
 const startShared=(n:number)=>void transact(async()=>{
    if(!net.realm)net.update(await net.request({op:'war.join',crew:n,as:local}))
    selectMap(true);go('War');fx('level-up');void net.bootstrap()
 })
 async function settle(r:Finished){
   hold(r);setPage('Verify')
   const response=await net.request({op:'round.finish',key:r.ticket.key!,moves:r.moves})
   const {score,elapsedMs,raid,war,duel,daily}=response
   const checked={...r,score,elapsedMs},t=r.ticket
   const day=daily?.day??utcDate(response.now)
   saveJourney(j=>{
     if(j.lastSettlement===t.key)return j
     const s=t.mode==='daily'?{...j.save,daily:{...j.save.daily,[day+'/'+t.id]:-1}}:j.save
     const newSave=reward(s,{game:t.id,score,ms:elapsedMs,mode:t.mode,day,seed:t.seed},discoveries(checked))
     if(daily&&!newSave.settings.calm)newSave.streak=daily.streak
     // Server settlement already awards its own crew a scout. The personal
     // campaign has its own world ledger. Keep the displayed reward there too.
     const w=current(worldOf(j))
     return putWorld({...j,lastSettlement:t.key,save:newSave},finishRound(w,local,w.now))
   })
   hold(undefined);showResult(checked)
   if(war||raid){
      net.changeWar()
      const taken=war?.captured??raid?.cleared??false
      const v=war??raid!
      net.update(v)
      void net.refresh().catch(()=>net.warn('Connection interrupted'))
      focus(v.hex);runCapture(taken)
      announce((war?(war.stale?'Territory changed':taken?'Hex captured':'Defended'):taken?'Ruins cleared':'Boss defended')+' · '+score)
      fx(taken?'camera-out':'miss');setPage('Map')
   }else if(duel){selectRoom(duel);setPage('Duels')}
   else setPage('Results')
   void net.bootstrap()
 }
 useEffect(()=>{
   try{localStorage.setItem(storageKey,JSON.stringify(j));warn(false)}catch{warn(true)}
 },[j])
 useEffect(()=>{prepareArt(save,page)},[page,save.world,save.role,save.skin])
 useEffect(()=>{
   warm()
   const w=worldOf(j),v=current(w)
   if(v.events.some(e=>e.at>w.now))since(w.now)
   update(v)
   void AccessibilityInfo.isReduceMotionEnabled().then(reduce)
   const a=AccessibilityInfo.addEventListener('reduceMotionChanged',reduce)
   return ()=>{a.remove();ambient('')}
 },[])
 useLayoutEffect(()=>{
   configureAudio(settings.sound,settings.haptics)
   mix(.78,settings.music?.73:0)
 },[settings.sound,settings.haptics,settings.music])
 useLayoutEffect(()=>{
   if(page==='SiegeMatch'||page==='LiveSiege')ambient('')
 },[page])
 useEffect(()=>{
   const sky=new Date().getHours()
   const bed=page==='Round'?'land-scale':page==='Session'?'land-'+ticket?.id:sky<5||sky>=21?'night':'sky'
   if(!['LiveSiege','SiegeMatch'].includes(page))ambient(bed)
   const sync=()=>{if(page==='Map'||page==='Crew'||page==='Capital')saveJourney(j=>putWorld({...j,save:mirrorRights(j.save,j.save.owned)},current(worldOf(j))))}
   const b=AppState.addEventListener('change',s=>{
     audioForeground(s==='active')
     if(s==='active')sync()
   })
   const clock=setInterval(sync,60000)
   return ()=>{b.remove();clearInterval(clock)}
 },[page,ticket])
 function join(n:number|null,small=true){
   selectMap(false)
   const reserves={...j.reserves}
   const slot=(crew:number,small:boolean)=>String(crew)+(small?'-91':'-169')
   if(j.realm)reserves[slot(j.realm.players[local].crew,j.realm.small)]=j.realm
   const key=n==null?'':slot(n,small)
   const realm=n==null?undefined:reserves[key]?current(reserves[key]):newWorld(n,small)
   if(key)delete reserves[key]
   const v={...j,reserves,realm,save:{...save,crew:n},territory:true}
   saveJourney(putWorld(v,current(worldOf(v))))
   setPage('Map');fx('level-up')
 }
 function session(t:Ticket,p?:Pending){
    pending.current=p;started.current=Date.now()
    first(false);runCapture(false);fx('camera-dive')
    enter(t);pick(t.id);rerun(n=>n+1);setPage('Session')
 }
 useEffect(()=>{
   if(Platform.OS==='web')return
   let mounted=true
   const open=(url:string|null)=>{
     if(!mounted||!url||!url.includes('?')||url.length>2048)return
     const q=new URLSearchParams(url.slice(url.indexOf('?')+1).split('#')[0])
     if(q.get('room')){group(q.get('room')!.slice(0,16));setPage('Rooms');return}
     if(q.get('duel')){
       inviteTo(q.get('duel')!.slice(0,32));selectRoom(undefined);setPage('Duels');return
     }
     const next=parseTicket(q)
     if(next){marker.current=undefined;session(next)}
   }
   void Linking.getInitialURL().then(open).catch(()=>{})
   const listen=Linking.addEventListener('url',e=>open(e.url))
   return ()=>{mounted=false;listen.remove()}
 },[])
 function launch(id:GameId,mode:Mode,variant?:string){
   if(mode==='war'){go('War');prefer(id);return}
   variant=mode==='endless'?replayVariant(id,variant):undefined
   if(settings.calm&&['line','perfect','lasso'].includes(id)&&mode==='endless')variant='calm'
   if(net.hello&&(mode!=='endless'||net.connected)){
     if(mode==='duel'){pick(id);selectRoom(undefined);inviteTo(undefined);setPage('Duels');return}
     const appearance=id==='nobody'?variant:undefined
     void transact(async()=>{
       const {ticket:t}=await net.request({op:'round.start',game:id,mode,locale:save.locale,difficulty:mode==='daily'?'medium':'easy',variant:id==='nobody'?undefined:variant})
       session(appearance?{...t,variant:appearance}:t)
       if(mode==='daily')void net.daily().catch(()=>{})
     })
     return
   }
   const day=utcDate()
   if(mode==='daily'){
     if(save.daily[day+'/'+id]!=null)return
     set(consumeDaily(save,id,day))
   }
   session({id,mode,variant,locale:save.locale,day:mode==='daily'?day:undefined,difficulty:mode==='endless'?'easy':'medium',
    seed:mode==='daily'?dailySeed(id,day):seedFor(Date.now(),nonce,id)})
 }
 function battle(id:number,kind:'attack'|'boss'|'practice',from?:Focus){
   origin.current=from
   if(liveRealm){
     if(kind==='practice'){launch(liveRealm.world.tiles[id].game,'endless');return}
     void transact(async()=>{
       const {ticket}=await net.request({op:kind==='boss'?'war.raid':'war.attack',hex:id,locale:save.locale})
       net.changeWar({hex:id,kind:kind==='boss'?'raid':'war',expiresAt:ticket.expiresAt})
       session(ticket)
     })
     return
   }
   const w=current(world)
   if(kind==='practice'){launch(w.tiles[id].game,'endless');return}
   if(!w.tiles[id]||kind==='attack'&&!canAttack(w,local,id)){
     update(w);announce('Territory changed');focus(undefined);setPage('Map');return
   }
   const issued=kind==='attack'?attackTicket(w,local,id,w.now):undefined
   session({id:w.tiles[id].game,seed:issued?.seed??seedFor(w.now,id),difficulty:issued?'medium':'hard',locale:save.locale,mode:'war',hex:id,target:issued?defense(w,id,w.now):65},{id,kind,issued})
 }
 function complete(r:Finished){
   if(r.ticket.key){void transact(()=>settle(r));return}
   if(r.ticket.archive){showResult(r);setPage('Results');return}
   const p=pending.current
   const end=conclude(j,r,p,utcDate(started.current))
   let v=end.journey
   if(marker.current!=null){
    const id=marker.current
    const next=takeIsland(id,v.preview,r.score)
    if(next!==v.preview){
     claimed.current=id
     // Keep a lasting record of the territory earned on this round, including
     // when the player shares it or plays again before returning to the map.
     r={...r,captured:true}
    }
    v={...v,preview:next}
    marker.current=undefined
   }
   saveJourney(v);showResult(r)
   if(p){
    pending.current=undefined;announce(end.message+' · '+r.score);focus(p.id);runCapture(end.taken)
    fx(end.taken?'camera-out':'miss');setPage('Map')
   }else setPage('Results')
 }
 function start(piece=1){
    choosePlot(7);claimed.current=undefined
    if(!chain[piece]||!art['scale/'+chain[piece].id])piece=0
    first(false);runCapture(false);fx('camera-dive')
    started.current=Date.now()
    setRound(newComparison(piece,piece===0?0:started.current>>>0,'easy','endless'))
    setScore(null);rerun(n=>n+1);setPage('Round')
 }
 function finish(guess:number){
    const now=Date.now()
    const input={round,moves:{guess},elapsedMs:Math.max(0,now-started.current)}
    if(!scale.validate(input))return
    const n=scale.score(input),win=n>42
    const id=world.crews[world.players[local].crew].visible[7]
    const firstAttack=!save.started&&win&&canAttack(world,local,id)
    const issued=firstAttack?attackTicket(world,local,id,world.now):undefined
    const r:Finished={...input,score:n,ticket:{id:'scale',variant:'step-'+round.piece,seed:round.piece===0?0:started.current>>>0,difficulty:'easy',mode:'endless',locale:save.locale}}
    const end=conclude(j,r,issued?{kind:'attack',issued,id}:undefined,utcDate(now),now)
    const v=end.journey
    saveJourney({...v,save:{...v.save,started:save.started||win}})
    setScore(n);showResult(r)
    if(round.piece>0&&round.piece<6){start(round.piece+1);return}
    if(round.piece===6){setPage('Results');return}
    if(win||save.started){fx('camera-out');runCapture(firstAttack&&end.taken);setPage('Map')}
    else{fx('miss');setPage('Miss')}
 }
 function quit(){
  const war=!!pending.current||!!ticket?.key&&ticket.mode==='war'
   const fromIsland=marker.current!=null
   marker.current=undefined;pending.current=undefined;hold(undefined);go(war||fromIsland?'Map':ticket?.duel?'Duels':ticket?.archive?'Plus':'Play')
   if(war&&ticket?.key&&ticket.hex!=null){focus(ticket.hex);void net.bootstrap()}
 }
 const view=()=>{
  if(page==='Verify')return <View style={{...center,flex:1,paddingHorizontal:20,gap:18,backgroundColor:navy}}>
    <Pic name="icons/seal" size={95}/>
    <T title size={24} color={white}>{waiting?'Checking round':net.problem||'Connection interrupted'}</T>
    {!waiting&&retry&&<><CTA label="Retry" testID="retry-finish" onPress={()=>void transact(()=>settle(retry))}/><Tap label="Back" onPress={()=>{net.warn('');quit()}}><T color={gold}>Back</T></Tap></>}
  </View>
  if((page==='Duels'||page==='Rooms')&&net.user&&!net.hello&&net.connected)return <View style={{...center,flex:1,backgroundColor:navy}}><Pic name="icons/crew" size={120}/><T color={gold} title>Connecting…</T></View>
  if(page==='Rooms'&&net.hello)return <Rooms key={groupCode} {...hub} initial={initial} code={groupCode}/>
  if(page==='Duels'||page==='Rooms')return net.hello?<Duels {...hub} game={initial} net={net} duel={room} code={invite} select={selectRoom} start={t=>session(t)}/>:<View style={{...center,flex:1,gap:20,backgroundColor:navy}}><T color={white}>Sign in through Save your land</T><CTA label="Save your land" onPress={()=>go('Connect')}/><CTA label="Back" onPress={()=>go('Play')}/></View>
  if(page==='Session'&&ticket)return <FlyInto key={nonce} from={origin.current}><PlaySession key={nonce} ticket={ticket} progress={ticket.duel?count=>{void net.request({op:'duel.progress',duel:ticket.duel!,count}).catch(()=>{})}:undefined} report={ticket.id==='nobody'?(prompt,text)=>{const store=()=>{try{dispute(ticket,prompt,text)}catch{warn(true)}};if(ticket.key)void net.request({op:'round.report',prompt,text,locale:ticket.locale}).catch(()=>{store();net.warn('Report saved on this device')});else store()}:undefined} exit={quit} complete={r=>{origin.current=undefined;complete(r)}}/></FlyInto>
  if(page==='Results'&&result)return <Results {...hub} result={result} again={()=>result.ticket.archive?go('Plus'):launch(result.ticket.id,'endless',result.ticket.variant)} share={()=>go('Share')}/>
  if(page==='Share'&&result)return <Moment title={translate(result.ticket.locale,titles[result.ticket.id])} game={result.ticket.id} score={result.score} day={result.ticket.day} mode={result.ticket.mode} href={challenge(result.ticket)} world={save.world} hero={heroPic(save.role,save.skin)} locale={result.ticket.locale} exit={()=>setPage(returnTo)}/>
  if(page==='Round')return <Dive key={nonce} active={!intro}><ScaleView world={save.world} intro={intro} step={round.piece} round={round} finish={finish} exit={()=>go('Map')}/></Dive>
  if(page==='LiveSiege')return <LiveSiege call={net.call} active={resume} size={size} crew={crewSiege} locale={save.locale} exit={()=>{go('Siege');void net.bootstrap()}} finish={res=>{
    markPractice(false);mark(res??'');go('Siege');void net.bootstrap()
  }}/>
  if(page==='SiegeMatch')return <Siege size={size} seed={siegeSeed} locale={practiceLocale??save.locale} exit={()=>{clearPracticeLocale(undefined);go('Siege')}} finish={res=>{
    clearPracticeLocale(undefined);markPractice(true);mark(res);const w=current(world);update(finishRound(w,local,w.now));go('Siege')
  }}/>
  if(page==='Siege')return <View testID="siege-lobby" style={{flex:1,justifyContent:'space-between',backgroundColor:navy,paddingVertical:15}}>
   <View style={{...spread,paddingHorizontal:14}}><Back onPress={()=>go('Crew')}/><T title size={34} color={white}>Siege</T><View style={{width:44}}/></View>
   <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',gap:12,paddingBottom:6}}>
   <Pic name="siege/battle" size={screen.w} style={{height:Math.min(screen.w*.9,screen.h*(net.hello?.34:.43))}}/>
   <View style={{gap:9,paddingHorizontal:18}}>
    <T title color={gold} size={23}>{outcome?({win:'Victory',loss:'Wall fell',draw:'Draw'} as Record<string,string>)[outcome]+(practice?' · +1 scout':''):'Hold the line'}</T>
    {net.hello&&<>
     <T color={white}>{net.hostedTest?'Local multiplayer':'Online'}</T>
     {net.hello.siege?<CTA label="Return to battle" testID="live-resume" onPress={()=>{resumeMatch(net.hello!.siege!);setPage('LiveSiege')}}/>:
       <View style={{...row,gap:9}}>{([1,5] as const).map(n=><View style={{flex:1}} key={n}><CTA testID={'live-'+n} label={n+'v'+n} onPress={()=>{players(n);setCrewSiege(false);resumeMatch(undefined);setPage('LiveSiege')}}/></View>)}</View>}
     {liveRealm&&!net.hello.siege&&<Tap label="Crew battle" onPress={()=>{players(5);setCrewSiege(true);resumeMatch(undefined);setPage('LiveSiege')}}><T title color={gold}>Crew battle</T></Tap>}
    </>}
    <T color={white}>{settings.calm?'Untimed practice':'60 seconds'} · Bot opponents</T>
    {([1,5] as const).map(n=><CTA key={n} label={n+'v'+n+' practice'} testID={'siege-'+n} onPress={()=>{players(n);startSiege(seedFor('siege',Date.now()));setPage('SiegeMatch')}}/>)}
   </View>
   </ScrollView>
  </View>
  if(page==='Play')return <Play {...hub} live={!!net.hello} friends={id=>{pick(id);go('Rooms')}} status={net.status} initial={initial} launch={launch}/>
  if(page==='Hero'||page==='Pick')return <Hero {...hub} picking={page==='Pick'}/>
  if(page==='Treasure')return <Treasure {...hub}/>
  if(page==='Ranks'||page==='Atlas')return <Collections {...hub} ranks={page==='Ranks'}/>
  if(page==='Settings'||page==='Manage'||page==='Connect')return <Settings key={page} {...hub} accountId={net.hostedTest?undefined:net.user} initialAccount={page==='Connect'} manage={page==='Manage'} restore={copy=>{
    priorChoice.current=undefined
    saveJourney(currentState=>restoreBackup(putWorld(copy,current(worldOf(copy))),currentState.save.owned))
    go('Map')
  }} back={()=>go(back)}/>
  if(page==='Monthly')return <Monthly {...hub}/>
  if(page==='Plus')return <Plus {...hub} archive={(id,day)=>{
    const t=archiveRound(save,id,day)
    if(t&&games[id])session(t)
  }}/>
  if(page==='Pass')return <Season {...hub}/>
  if(page==='Shop'||page.startsWith('Shop/'))return <Store key={net.user} accountId={net.hostedTest?undefined:net.user} {...hub} verified={ids=>{
    inventoryRequest.current++;verifiedAt.current=Date.now();priorChoice.current=undefined
    saveJourney(v=>({...v,save:mirrorRights(v.save,ids)}))
  }} focus={page.split('/')[1]}/>
  if(page==='Crew'||page==='Capital')return <Crew key={page} {...hub} state={liveRealm?.world??world} online={net.hello?{
    active:!!liveRealm,joined:!!net.realm,localTest:net.hostedTest,enter:startShared,exit:()=>{selectMap(false);join(null)},
    construct:(building,region)=>void transact(async()=>{net.update(await net.request({op:'war.build',as:local,building,region}));fx('hex-flips')}),
    chat:code=>void transact(async()=>net.update(await net.request({op:'war.chat',as:local,code})))
  }:undefined} capital={page==='Capital'} join={join} update={update}/>
  if(page==='Miss')return <View style={{flex:1,backgroundColor:navy,padding:18}}>
    <View style={spread}><Back onPress={()=>go('Map')}/><T title size={28} color={white}>A whisker off</T><View style={{width:44}}/></View>
    <View style={{...center,flex:1,gap:14}}>
      <Pic name="scale/cat" size={220}/><Tally end={score??0} quiet/><T color={white}>Pip is 30 cm tall. Beat 42 to claim the grove.</T>
    </View>
    <CTA label="Retry" testID="retry" onPress={()=>start(0)}/>
  </View>
  const props={state:liveRealm?.world??world,go,world:save.world,setWorld:(id:number)=>set({world:id}),skin:save.landmark}
  if(j.territory)return <Territory key={liveRealm?.realm??'local'} {...props} unfinished={liveRealm?net.hello?.war:undefined} liveScout={liveRealm?id=>void transact(async()=>{
     net.update(await net.request({op:'war.scout',hex:id,as:local}));fx('cloud-clears')
  }):undefined} update={update} share={notice&&result?()=>go('Share'):undefined} start={battle} victory={replay} highlight={target} preference={preference} notice={notice}/>
  return <FirstMap {...props} traveller={save} selection={selectedPlot} choose={choosePlot} best={save.started?(save.stats.scale?.best??0):0} score={score} replay={replay} start={()=>start(round.piece===0?1:0)} preview={j.preview}
    play={(n,id,from)=>{choosePlot(n);origin.current=from;marker.current=n;session({id,mode:'endless',difficulty:'easy',locale:save.locale,seed:seedFor(Date.now(),n),target:frontierScore(n,j.preview)})}}/>
 }
 return <Screen.Provider value={{...screen,locale:page==='SiegeMatch'||page==='LiveSiege'||page==='Share'||(page==='Session'&&ticket?.id!=='scale')?undefined:page==='Session'?ticket?.locale:save.locale,tap:fx,calm:settings.calm,large:settings.large||screen.large,reduced}}>
  <View style={{flex:1}}>{view()}
   {waiting&&page!=='Verify'&&<View style={{...fill,...center,backgroundColor:'#03122740'}}><T color={white} title>Connecting…</T></View>}
   {net.problem!==''&&page!=='Verify'&&<Tap label={translate(save.locale,'Dismiss')} onPress={()=>net.warn('')} style={{position:'absolute',top:8,alignSelf:'center',backgroundColor:navy,borderColor:gold,borderWidth:1,padding:12,borderRadius:12}}><T verbatim color={gold}>{translate(save.locale,net.problem)}  ×</T></Tap>}
   {page==='Map'&&!liveRealm&&whileAway!=null&&<Recent w={world} since={whileAway} close={()=>since(undefined)} choose={id=>{since(undefined);go('War');battle(id,'attack')}}/>}
   {warning&&<View style={{position:'absolute',bottom:0,backgroundColor:ink,width:'100%'}}><T color={gold}>Storage unavailable. Session only.</T></View>}
  </View>
 </Screen.Provider>
}
function Dive({active,children}:{active:boolean,children:React.ReactNode}){
 const {reduced}=useScreen(),motion=useTimeline(280,active)
 return <View style={{flex:1,opacity:active?.65+motion*.35:1,transform:[{scale:active&&!reduced?.77+.23*(1-(1-motion)**3):1}]}}>{children}</View>
}
// Place the player's actual outfit on the highest terrace. Keep its animation
// separate from the Skia board so idle frames never redraw the island.
function Lookout({traveller,width}:{traveller:Save,width:number}){
 const {calm,reduced}=useScreen()
 const idle=!calm&&!reduced&&traveller.skin===0&&(traveller.role==='knight'||traveller.role==='mage')
 const t=useTimeline(1067,idle,true,24)
 return idle?<Frame name={'realm/heroes/'+traveller.role+'-idle'} index={Math.min(11,Math.floor(t*12))} size={width}/>:<Character role={traveller.role} skin={traveller.skin} width={width}/>
}
function Terrace({tile,side,traveller}:{tile:Plot,side:number,traveller:Save}){
 const {h}=useScreen()
 const size=Math.round(side*(tile.id===0?(h<715?.52:.65):.49))
 const feet=tile.y-(tile.lift??0)-side*.005
 return <View pointerEvents="none" style={{position:'absolute',left:tile.x-size/2,top:feet-size*.92,width:size,height:size}}>
   <View style={{position:'absolute',width:size*.58,height:size*.136,borderRadius:size,left:size*.21,top:size*.83,backgroundColor:'#2718464A'}}/>
   {tile.id===0?<Lookout traveller={traveller} width={size}/>:tile.id===10?<TerraceClock size={size}/>:<Pic name="games/rope" size={size}/>}
 </View>
}
function FirstMap({best,replay,score,start,go,state,world,setWorld,preview,play,skin,traveller,selection,choose}:{traveller:Save,state:World,world:number,setWorld:(n:number)=>void,skin?:string,preview:Record<number,number>,play:(n:number,id:GameId,from:Focus)=>void,best:number,replay:boolean,score:number|null,start:()=>void,go:(v:string)=>void,selection:number,choose:(n:number)=>void}){
 const {w,h,large,reduced}=useScreen(),t=useTimeline(1150,replay),phase=t*1150,short=h<740
 const me=state.players[local],team=state.crews[me.crew]
 const captured=useRef(selection).current
 const side=Math.max(56,Math.min(w*.343,(h-(short?294:349)-(large?22:0))/3.61))
 const base=useMemo(()=>{
 const terraces:Record<number,number>=world?{0:0,2:2,3:3,10:1,11:0,12:2}:{0:0}
 const rows=[[2],[6,3],[1,7,4],[5,2],[0,3,6],[4,7],[1]],tiles:Plot[]=[]
 for (const [r,arr] of rows.entries())for(const [c,land] of arr.entries()){
   const id=tiles.length,home=id===7
   const x=w*.5+(c-(arr.length-1)/2)*side*.887,y=h*.5-(h<800?19:5)+(r-3)*side*.412
   tiles.push({id,x,y,land,name:titles[ids[land]],reach:!id?side*.38:0,plain:terraces[id]===undefined?undefined:world*4+terraces[id],skin:id===8?skin:undefined,score:home?Math.max(best,42):frontierScore(id,preview),
    variant:world>0?realms[world].page:[1,0,0,0,2,1,0,0,0,2,2,2,0,1][id],active:id===selection,owner:home&&best>42||id===8||preview[id]>goals[id]?me.crew:undefined,capital:id===8,
    lift:0,flip:1})
 }
 return tiles
 },[world,w,h,side,best,preview,selection,me.crew,skin])
 const tiles=base.slice()
 // Timing comes from the same list as the visual ripple. A new owner should
 // never see the opposite side of the island jump before its nearer tiles.
 const source=tiles[captured]
 const distance=(tile:Plot)=>(tile.x-source.x)**2+(tile.y-source.y)**2
 const ripple=tiles.filter(tile=>tile.id!==captured&&tile.owner===me.crew).sort((a,b)=>distance(a)-distance(b))
 if(replay&&!reduced&&phase<1150){
   const flip=Math.max(0,Math.min(1,(phase-240)/385))
   if(flip>0&&flip<1)tiles[captured]={...source,lift:Math.sin(Math.PI*flip)*27,flip:Math.abs(Math.cos(flip*Math.PI))}
   ripple.forEach((tile,i)=>{
     const step=Math.max(0,Math.min(1,(phase-545-i*35)/180))
     if(step>0&&step<1)tiles[tile.id]={...tile,lift:Math.sin(Math.PI*step)*10}
   })
 }
 useEffect(()=>{
  if(!replay)return
  const timers=[setTimeout(()=>fx('hex-flips'),reduced?0:410),...ripple.map((_,i)=>setTimeout(()=>fx('territory-ripple',1+i*.058),545+i*35))]
  return ()=>timers.forEach(clearTimeout)
 },[replay])
 const zoom=1+3.5*(1-Math.min(1,phase/645))**3
 const game=ids[tiles[selection].land],atHome=selection===7
 const pick=(n:number)=>{const id=ids[tiles[n].land];if(!games[id]){go('War');return}
   if(n===7)start()
   else play(n,id,focusFor(tiles[n],side))
 }
 const details=atHome?(score==null?'Best '+best:replay?'Grove captured  ·  '+score:'Score '+score):preview[selection]>goals[selection]?'Best '+preview[selection]:'Beat '+tiles[selection].score
 return <View style={{flex:1}} testID="map"><Compass name={realms[world].name} sky={<SkyWorld world={world}/>}
  heading={<WorldTitle world={world} set={setWorld}/>} phase="noon" tiles={tiles} size={side} banners={me.banners} scouts={me.scouts} coins={team.gold}
  land={titles[game]} score={tiles[selection].score??best} details={details} primary={atHome?'Play again':'Play '+titles[game]} start={()=>pick(selection)} go={go}
  content={<View style={{...fill,transform:replay&&!reduced?[{translateX:(w/2-tiles[captured].x)*(zoom-1)},{translateY:(h/2-tiles[captured].y)*(zoom-1)},{scale:zoom}]:[],opacity:1}}>
   <Island tiles={tiles} side={side} select={p=>{if(selection===p.id)pick(p.id);else{choose(p.id);fx('button')}}}>
    {(world?[0,10,11]:[0]).map(id=><Terrace key={id} traveller={traveller} tile={tiles[id]} side={side}/>)}
   </Island>
  </View>}>
   <View style={{...spread,paddingHorizontal:w<360?7:14}}>
   <Tap label="Lockpick" testID="first-lock" onPress={()=>pick(13)} style={center}><View style={{...row,backgroundColor:navy,borderColor:'#FFECB5',borderWidth:1.5,borderRadius:12,paddingVertical:5,paddingHorizontal:9,gap:4}}>{w>=360&&<Pic name="games/locked" size={25}/>}<T color={white} title size={16}>Lockpick</T></View></Tap>
   {score!=null&&<Tap label="Share" testID="share-win" onPress={()=>go('Share')} style={center}><View style={{...center,backgroundColor:navy,borderColor:'#FFECB5',borderWidth:1.5,borderRadius:12,paddingVertical:7,paddingHorizontal:10}}><T color={white} title size={16}>Share</T></View></Tap>}
   <Tap testID="war-map" label="War map" style={{...center,alignSelf:'center'}} onPress={()=>go('War')}>
    <View style={{...row,borderWidth:1.5,borderColor:'#FFECB5',borderRadius:12,backgroundColor:navy,paddingVertical:5,paddingHorizontal:9,gap:4}}>
     {w>=360&&<Pic name="icons/map" size={25}/>}<T title color={white} size={16}>War map</T>
    </View>
   </Tap></View>
  </Compass></View>
}
