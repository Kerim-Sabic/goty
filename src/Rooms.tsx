import React,{useEffect,useRef,useState} from 'react'
import {AppState,Platform,ScrollView,Share,TextInput,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ids,type GameId,type Locale} from '../packages/game-core/common'
import {fallbackLook,lookOf,type PublicLook} from '../packages/game-core/publicLook'
import {useInviteAttempt} from './inviteAttempt'
import {CLIENT_SCALE_REVS} from '../packages/game-core/scaleRevision'
import type {RoomAsk,RoomReply,RoomError,RoomView,RoomTicket} from '../server/rooms'
import {games,PlaySession,titles} from './Arcade'
import {Character,type Hub} from './Lodge'
import {SkyWorld} from './Realms'
import {backend,configured} from './cloud'
import {hostedTest,withDeadline} from './service'
import {roomReceipts,type RoomFinish} from './roomReceipts'
import {translate} from './words'
import {Face,heroName,outfitName,useLookSheet} from './PublicLook'
import {T,Tap,Pic,CTA,ArrowFace,row,center,spread,fill,white,ink,gold,useScreen,Screen} from './ui'

type Props=Hub&{initial:GameId,code?:string,owner:string}
const night='#091C37',cream='#FFF0BD',mist='#C2DCF7'
type Line=[string,string,string,string]
const copy={
 rooms:['Private rooms','Privatne sobe','Privatne sobe','Приватне собе'],
 invite:['Invite friends','Pozovi prijatelje','Pozovi prijatelje','Позови пријатеље'],
 board:['Standings','Poredak','Poredak','Поредак'],
 final:['Final standings','Konačni poredak','Konačni poredak','Коначни поредак'],
 single:['One round each. Faster time breaks a tie.','Svako igra jednom. Kod istog broja bodova odlučuje vrijeme.','Svatko igra jednom. Kod istog broja bodova odlučuje vrijeme.','Свако игра једном. Код истог броја поена одлучује време.'],
 rules:['Friendly only · No rewards','Prijateljska igra · Bez nagrada','Prijateljska igra · Bez nagrada','Пријатељска игра · Без награда'],
 create:['Create room','Napravi sobu','Otvori sobu','Направи собу'],
 host:['Host','Domaćin','Domaćin','Домаћин'],
 free:['Free','Besplatno','Besplatno','Бесплатно'],
 seats:['seats','mjesta','mjesta','места'],
 guests:['Guests always play free.','Gosti uvijek igraju besplatno.','Gosti uvijek igraju besplatno.','Гости увек играју бесплатно.'],
 join:['Join','Uđi','Uđi','Уђи'],
 code:['Room code','Kod sobe','Kod sobe','Код собе'],
 share:['Share invite','Podijeli poziv','Podijeli poziv','Подели позив'],
 copied:['Link copied','Link je kopiran','Poveznica je kopirana','Линк је копиран'],
 start:['Close invites & start','Zaključi prijave i počni','Zaključi prijave i počni','Закључи пријаве и почни'],
 waiting:['Waiting for the host','Čekamo domaćina','Čekamo domaćina','Чекамо домаћина'],
 play:['Play my round','Igraj rundu','Igraj rundu','Играј рунду'],
 resume:['Replay from start','Počni ispočetka','Počni ispočetka','Почни испочетка'],
 timing:['Your clock keeps running if you leave.','Vrijeme teče i ako izađeš.','Vrijeme teče i ako izađeš.','Време тече и ако изађеш.'],
 recent:['My rooms','Moje sobe','Moje sobe','Моје собе'],
 expiry:['Closes','Zatvara se','Zatvara se','Затвара се'],
 ttl:['Rooms close after 24 hours.','Sobe se zatvaraju nakon 24 sata.','Sobe se zatvaraju nakon 24 sata.','Собе се затварају после 24 сата.'],
 me:['You','Ti','Ti','Ти'],
 playing:['Playing','Igra','Igra','Игра'],
 ready:['Ready','Spremno','Spremno','Спремно'],
 sent:['Checking moves…','Provjera poteza…','Provjera poteza…','Провера потеза…'],
 check:['Check result','Provjeri rezultat','Provjeri rezultat','Провери резултат'],
 held:['Your answer is on this device. Send it again to finish.','Odgovor je na ovom uređaju. Pošalji ga ponovo za kraj runde.','Odgovor je na ovom uređaju. Pošalji ga ponovno za kraj runde.','Одговор је на овом уређају. Пошаљи га поново за крај рунде.'],
 temporary:['Keep this screen open to retry.','Ne zatvaraj ovaj ekran prije ponovnog pokušaja.','Ne zatvaraj ovaj zaslon prije ponovnog pokušaja.','Не затварај овај екран пре поновног покушаја.'],
 retry:['Retry','Pokušaj ponovo','Pokušaj ponovno','Покушај поново'],
 local:['Local multiplayer','Lokalna igra za više igrača','Lokalna igra za više igrača','Локална игра за више играча'],
 online:['Online','Na mreži','Na mreži','На мрежи'],
 yourCode:['Use the code above','Koristi kod iznad','Upotrijebi gornji kod','Користи горњи код'],
 unavailable:['Rooms need an online connection.','Za sobe je potrebna veza s internetom.','Za sobe je potrebna internetska veza.','За собе је потребна интернет веза.'],
} satisfies Record<string,Line>
const errors:Record<RoomError,Line>={
 upgrade:['Update Witlands to join this round.','Ažuriraj Witlands za ovu rundu.','Ažuriraj Witlands za ovu rundu.','Ажурирај Witlands за ову рунду.'],
 auth:['Sign in to play with friends.','Prijavi se za igru s prijateljima.','Prijavi se za igru s prijateljima.','Пријави се за игру с пријатељима.'],
 invalid:['Check the eight-character code.','Provjeri kod od osam znakova.','Provjeri kod od osam znakova.','Провери код од осам знакова.'],
 expired:['Room closed or code not found.','Soba je zatvorena ili kod ne postoji.','Soba je zatvorena ili kod ne postoji.','Соба је затворена или код не постоји.'],
 full:['Room full.','Soba je puna.','Soba je puna.','Соба је пуна.'],
 closed:['Invites closed.','Prijave su završene.','Prijave su završene.','Пријаве су завршене.'],
 host:['Only the host can start.','Samo domaćin može početi.','Samo domaćin može početi.','Само домаћин може да покрене игру.'],
 invite:['Invite at least one friend.','Pozovi barem jednog prijatelja.','Pozovi barem jednog prijatelja.','Позови бар једног пријатеља.'],
 wait:['Wait for the host.','Sačekaj domaćina.','Pričekaj domaćina.','Сачекај домаћина.'],
 moves:['Moves not accepted.','Potezi nisu prihvaćeni.','Potezi nisu prihvaćeni.','Потези нису прихваћени.'],
 early:['Too soon. Retry.','Prerano. Pokušaj ponovo.','Prerano. Pokušaj ponovno.','Прерано. Покушај поново.'],
 plus:['20 seats need verified Plus. You can host 5 for free.','Za 20 mjesta treba potvrđen Plus. Pet mjesta je besplatno.','Za 20 mjesta treba potvrđen Plus. Pet mjesta je besplatno.','За 20 места треба потврђен Plus. Пет места је бесплатно.'],
 busy:['Room changed. Retry.','Soba se promijenila. Pokušaj ponovo.','Soba se promijenila. Pokušaj ponovno.','Соба се променила. Покушај поново.'],
 network:['Connection interrupted','Veza je prekinuta','Veza je prekinuta','Веза је прекинута'],
}

async function dispatch(body:RoomAsk,owner:string):Promise<RoomReply>{
 const ask={...body,supports:{scale:[...CLIENT_SCALE_REVS]}}
 try{
  if(hostedTest){
   const response=await fetch('/_rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ask)})
   if(response.ok)return await response.json()
   return {ok:false,error:response.status===401?'auth':'network'}
  }
  if(!configured)return {ok:false,error:'auth'}
  const client=backend()
  if((await client.auth.getSession()).data.session?.user.id!==owner)return {ok:false,error:'auth'}
  const {data,error}=await client.functions.invoke('rooms',{body:ask})
  if(!error&&data)return data
  if(error?.context?.status===401)return {ok:false,error:'auth'}
 }catch{/* Keep the pending moves until the player can retry. */}
 return {ok:false,error:'network'}
}

function Control({id,label,press,disabled,secondary}:{id:string,label:string,press:()=>void,disabled?:boolean,secondary?:boolean}){
 const props={testID:'room-'+id,label,disabled,onPress:press}
 if(!secondary&&id!=='join')return <CTA {...props} size={20} style={{minHeight:58}}/>
 return <Tap {...props} face={id.startsWith('recent-')?'slate':'blue'} style={{minHeight:50,minWidth:84}}>
  <View style={{...row,gap:7,paddingHorizontal:14,paddingVertical:7}}>
   {id==='share'&&<Pic name="icons/banner" size={30}/>}
   <T verbatim title size={18} color={white} style={{flexShrink:1}}>{label}</T>
  </View>
 </Tap>
}
const clean=(code:string)=>code.toUpperCase().replace(/[\s-]/g,'')
// The room a player was looking at when an outfit took them to the shop. It opens again on the way back.
let reopen:{code:string,owner:string}|undefined
const locales:Locale[]=['en','bs','hr','sr']
const names=['English','Bosanski','Hrvatski','Српски']
export function Rooms({save,go,code,initial,owner}:Props){
 async function request(body:RoomAsk):Promise<RoomReply>{
  try{return await withDeadline(dispatch(body,owner))}
  catch{return {ok:false,error:'network'}}
 }
 const attempts=useInviteAttempt()
 const screen=useScreen(),{w,h}=screen,short=h<700
 const locale=save.locale,i=locales.indexOf(locale)
 const t=(k:keyof typeof copy)=>copy[k][i]
 const tr=(s:string)=>translate(locale,s)
 const available=ids.filter(id=>games[id])
 const [game,pick]=useState(games[initial]?initial:available[0])
 const [capacity,choose]=useState<5|20>(5)
 const [entry,type]=useState(clean(code??''))
 const [room,update]=useState<RoomView>()
 const [ticket,launch]=useState<RoomTicket>()
 const [recent,list]=useState<string[]>([])
 const [checks,mark]=useState<string[]>([])
 const showRecent=(codes:string[])=>{list(codes);mark(roomReceipts.waiting(owner,codes))}
 const [busy,block]=useState(false),[problemCode,problem]=useState<RoomError>()
 const [interrupted,remember]=useState<Extract<RoomAsk,{op:'create'}>>()
 // A successful background list refresh tells us nothing about a lost creation
 // reply. Keep its retry visible on the same game and room size.
 const retryCreate=!room&&interrupted?.game===game&&interrupted.locale===locale&&interrupted.capacity===capacity
 const error=problemCode??(retryCreate?'network':undefined)
 const [notice,say]=useState('')
 const [pending,hold]=useState<RoomFinish>()
 const [temporary,setTemporary]=useState(false)
 const [foreground,visible]=useState(true)
 const lock=useRef(false),generation=useRef(0)
 const back=()=>{generation.current++;go('Play')}
 async function send(ask:RoomAsk){
  if(lock.current)return
  const n=++generation.current
  lock.current=true;block(true);problem(undefined);say('')
  const reply=await request(ask.op==='create'?{...ask,attempt:attempts.id(ask)}:ask)
  if(ask.op==='create'&&(reply.ok||reply.error!=='network'))attempts.clear(ask)
  if(n!==generation.current)return
  lock.current=false;block(false)
  if(!reply.ok){
   if(ask.op==='create'&&reply.error==='network')remember(ask)
   else {
    if(ask.op==='create')remember(undefined)
    problem(reply.error)
   }
   if('code' in ask&&(reply.error==='expired'||ask.op==='finish'&&reply.error==='moves')){
     roomReceipts.forget(owner,ask.code)
     mark(old=>old.filter(c=>c!==ask.code))
     hold(undefined)
     if(reply.error==='expired')update(undefined)
   }
   return
  }
  if('room' in reply){
   remember(undefined)
   const saved=roomReceipts.restore(owner,reply.room)
   update(reply.room);launch(saved?undefined:reply.ticket);hold(saved);setTemporary(false)
  }else showRecent(reply.recent)
 }
 useEffect(()=>{
  const sub=AppState.addEventListener('change',s=>visible(s==='active'))
  return ()=>{sub.remove();generation.current++;lock.current=false}
 },[])
 useEffect(()=>{
  const last=reopen
  reopen=undefined
  if(last?.owner===owner)void send({op:'state',code:last.code})
 },[])
 const {sheet,inspect}=useLookSheet(locale,page=>{reopen=room?{code:room.code,owner}:undefined;go(page)})
 useEffect(()=>{
  if(!foreground||ticket||pending||room?.phase==='done')return
  let live=true,polling=false
  const poll=async()=>{
   if(!live||polling||lock.current)return
   const n=generation.current
   polling=true
   const reply=await request(room?{op:'state',code:room.code}:{op:'recent'})
   polling=false
   if(!live||generation.current!==n)return
   if(!reply.ok){
    if(room&&reply.error==='expired'){
     roomReceipts.forget(owner,room.code)
     update(undefined)
    }
    problem(reply.error);return
   }
   problem(e=>e==='network'||e==='auth'?undefined:e)
   if('room' in reply)update(reply.room)
   else showRecent(reply.recent)
  }
  if(!room)void poll()
  const timer=setInterval(poll,room?2000:15000)
  return ()=>{live=false;clearInterval(timer)}
 },[foreground,ticket,pending,room?.code,room?.phase,busy])
 async function share(){
  if(!room)return
  const root=Platform.OS==='web'?location.origin+location.pathname:process.env.EXPO_PUBLIC_WEB_URL||'witlands://play'
  const url=root+'?room='+room.code
  try{
   if(Platform.OS!=='web')await Share.share({message:'Witlands · '+tr(titles[room.game])+' '+url})
   else if(navigator.share)await navigator.share({title:'Witlands',url})
   else {await navigator.clipboard.writeText(url);say(t('copied'))}
  }catch(e){if((e as Error).name!=='AbortError')say(t('yourCode'))}
 }
 if(ticket&&room&&games[ticket.id])return <Screen.Provider value={{...screen,locale:ticket.id==='scale'?ticket.locale:undefined}}>
  <PlaySession ticket={ticket} exit={()=>launch(undefined)} complete={result=>{
   // Commit before dispatch, including when the user reloads mid-request.
   const {ask,stored}=roomReceipts.remember(owner,room,result)
   launch(undefined);hold(ask);setTemporary(!stored);void send(ask)
  }}/>
 </Screen.Provider>
 const move=(n:number)=>pick(available[(available.indexOf(game)+n+available.length)%available.length])
 const invite=room?.phase==='invite',done=room?.phase==='done'
 const self=room?.standings.find(s=>s.seat===room.me)
 const heading=t(!room?'rooms':invite?'invite':done?'final':'board')
 const size=Math.min(w*.44,h*.212)
 const offline=!hostedTest&&!configured
 const unavailable=offline||error==='auth'
 const join=(code:string)=>void send({op:'join',code})
 const scoreTime=(ms:number)=>(ms/1000).toFixed(3).replace('.',locale==='en'?'.':',')+(locale==='sr'?' с':' s')
 // Every seat shows the hero and outfit its player chose, as the server checked them. A seat without one
 // (an older app, or a server that keeps no looks) gets the hero of its number, as before.
 type Standing=RoomView['standings'][number]
 const lookAt=(s:Standing):PublicLook=>s.look??(s.seat===room?.me?lookOf(save):fallbackLook(s.seat-1))
 const seatName=(s:Standing)=>heroName(lookAt(s),locale)+' '+s.seat
 const open=(s:Standing)=>inspect(lookAt(s),seatName(s)+(s.seat===room?.me?' · '+t('me'):''),s.seat!==room?.me)
 const top=room?.standings[0]
 return <View testID="rooms" style={{flex:1,backgroundColor:night}}>
  <SkyWorld world={save.world} flight={false}/>
  <LinearGradient colors={['#071831CC','#07183155',night,night]} locations={[0,.15,.43,1]} style={fill}/>
  <View style={{...spread,paddingHorizontal:8,paddingVertical:5}}>
   <Tap label={tr('Back')} testID="room-back" feedback="back" style={center} onPress={back}><ArrowFace/></Tap>
   <T verbatim title color={white} size={w<360&&screen.large?18:22} style={{flexShrink:1}}>{heading}</T>
   <View style={{width:44}}/>
  </View>
  <ScrollView key={room?.phase??'home'} keyboardShouldPersistTaps="handled"
   contentContainerStyle={{paddingHorizontal:short?14:20,paddingBottom:22,flexGrow:1,gap:short?8:13}}>
   {!room?<View style={{...spread,gap:4}}>
    <Tap label={tr('Previous game')} testID="room-prev" feedback="carousel" style={center} onPress={()=>move(-1)}>
     <ArrowFace/>
    </Tap>
    <View style={{...center,flex:1}}>
     <Pic name={'realm/'+ids.indexOf(game)} size={size}/>
     <T verbatim title color={white} size={23}>{tr(titles[game])}</T>
    </View>
    <Tap label={tr('Next game')} testID="room-next" feedback="carousel" style={center} onPress={()=>move(1)}>
     <ArrowFace forward/>
    </Tap>
   </View>:<View style={{...center,gap:3}}>
    {done&&top?<Tap testID="room-winner" label={seatName(top)+' · '+outfitName(lookAt(top),locale)} onPress={()=>open(top)}>
      <Character portrait role={lookAt(top).role} skin={lookAt(top).skin} width={size*.8} cheer/>
     </Tap>:<Pic name={'realm/'+ids.indexOf(room.game)} size={size*.74}/>}
    <T verbatim title color={white} size={22}>{tr(titles[room.game])}</T>
    <T verbatim color={cream} size={15}>{names[locales.indexOf(room.locale)]} · {room.standings.length} / {room.capacity}</T>
   </View>}
   <T verbatim color={cream} size={15}>{hostedTest?t('local'):offline?t('unavailable'):t('online')}</T>
   {!!error&&!offline&&<T verbatim color="#FFDA94" testID="room-error">{errors[error][i]}</T>}
   {error==='auth'&&!offline&&<Control id="signin" label={tr('Save your land')} press={()=>go('Connect')}/>}
   {!room?<>
    <View style={{...row,gap:8}}>
     <TextInput accessibilityLabel={t('code')} testID="room-code-input" autoCapitalize="characters" autoCorrect={false} maxLength={14}
      placeholder={t('code')} placeholderTextColor="#546479" value={entry} onChangeText={v=>type(clean(v))}
      onSubmitEditing={()=>{if(entry.length===8&&!busy&&!unavailable)join(entry)}}
      style={{flex:1,width:0,minWidth:0,paddingHorizontal:12,height:50,borderRadius:15,fontFamily:'Onest',fontSize:18,backgroundColor:white,color:ink}}/>
     <Control id="join" label={t('join')} disabled={busy||unavailable||entry.length!==8} press={()=>join(entry)}/>
    </View>
    <View style={{...row,marginTop:6,gap:9}}>
     {([5,20] as const).map(n=><Tap key={n} label={(n===5?t('free'):'Plus')+' · '+n+' '+t('seats')} testID={'room-cap-'+n}
      selected={capacity===n} face={capacity===n?'blue':'slate'} style={{flex:1,minHeight:68,paddingVertical:9}} onPress={()=>choose(n)}>
      <T verbatim title color={white} size={18}>{n===5?t('free'):'Plus'}</T>
      <View style={{...row,gap:3}}>
       {capacity===n&&<Pic name="icons/banner" size={20}/>}
       <T verbatim color={cream} size={16}>{n} {t('seats')}</T>
      </View>
     </Tap>)}
    </View>
    <Control id="create" label={t(retryCreate?'retry':'create')} disabled={busy||unavailable}
     press={()=>void send({op:'create',game,locale,capacity})}/>
    {error==='plus'&&<Control secondary id="plus" label="Witlands Plus" press={()=>go('Plus')}/>}
    <T verbatim size={16} color={white}>{t('single')} {t('guests')}</T>
    <T verbatim size={15} color={mist}>{t('rules')} · {t('ttl')}</T>
    {!!recent.length&&<T verbatim title color={white}>{t('recent')}</T>}
    {recent.map(k=><Control key={k} secondary id={'recent-'+k} label={checks.includes(k)?t('check')+' · '+k:k} disabled={busy} press={()=>join(k)}/>)}
   </>:<>
    {invite&&<View style={{...center,backgroundColor:'#123659',borderRadius:17,padding:9,gap:2}}>
     <T verbatim color={mist} size={15}>{t('code')}</T>
     <T verbatim title testID="room-code" color={gold} size={31} style={{letterSpacing:2}}>{room.code}</T>
    </View>}
    {invite&&<Control id="share" label={t('share')} press={share} secondary/>}
    {!!notice&&<T verbatim color={cream}>{notice}</T>}
    {invite&&room.me===1&&<Control id="start" label={t('start')} disabled={busy||room.standings.length<2} press={()=>void send({op:'start',code:room.code})}/>}
    {invite&&<T verbatim size={16} color={white}>{room.me===1?(room.standings.length<2?errors.invite[i]:t('single')):t('waiting')}</T>}
    {pending?(busy?<T verbatim color={gold}>{t('sent')}</T>:<>
      <T verbatim size={16} color={cream} testID="room-held">{t(temporary?'temporary':'held')}</T>
      <Control id="retry" label={t('retry')} press={()=>void send(pending)}/>
      <T verbatim size={15} color={mist}>{t('timing')}</T>
    </>):
     !invite&&self?.score===null&&<>
      <Control id="play" disabled={busy||!games[room.game]} label={self.started?t('resume'):t('play')}
       press={()=>void send({op:'play',code:room.code})}/>
      <T verbatim size={15} color={mist}>{t('timing')}</T>
     </>}
    {!invite&&<T verbatim size={15} color={mist}>{t('single')}</T>}
    {room.standings.map((s,j)=>{
     const mine=s.seat===room.me,leader=j===0&&s.score!==null
     return <View key={s.seat} style={{...spread,borderRadius:15,gap:7,paddingHorizontal:9,paddingVertical:8,backgroundColor:mine?'#204976':'#132E50',borderWidth:1.5,borderColor:leader?gold:mine?'#67C9FF':'#274460'}}>
      {leader?<Pic name="icons/crown" size={30}/>:!invite&&s.score!==null?<T verbatim title color={mist}>#{j+1}</T>:null}
      <Face look={lookAt(s)} size={short?44:50} who={seatName(s)} locale={locale} id={'room-face-'+s.seat} press={()=>open(s)}/>
      <View style={{flex:1}}>
       <T verbatim title color={white} size={17} style={{textAlign:'left'}} testID={'room-name-'+s.seat}>{seatName(s)}</T>
       {(mine||s.seat===1)&&<T verbatim color={cream} size={15} style={{textAlign:'left'}}>{[mine?t('me'):'',s.seat===1?t('host'):''].filter(Boolean).join(' · ')}</T>}
      </View>
      {s.score===null?<T verbatim size={15} color={mist}>{s.started?t('playing'):t('ready')}</T>:
       <View><T verbatim title size={22} testID={'room-score-'+s.seat} color={gold}>{s.score}</T><T verbatim size={15} color={mist}>{scoreTime(s.ms!)}</T></View>}
     </View>
    })}
    {!invite&&<T verbatim size={15} color={cream}>{t('code')} · {room.code}</T>}
    <T verbatim color={mist} size={15}>{t('expiry')} · {new Date(room.expires).toISOString().slice(0,16).replace('T',' ')} UTC</T>
    <T verbatim color={mist} size={15}>{t('rules')}</T>
   </>}
  </ScrollView>
  {sheet}
 </View>
}
