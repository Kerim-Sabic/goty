import {nextMeasure,recentMeasures} from '../packages/game-core/scaleVisits'
import {returnHints,pickReturnSeed} from '../packages/game-core/returnDeals'
import {ScaleSequence} from './ScaleSequence'
import {wordEdition,spacedWord} from '../packages/game-core/wordEdition'
import {instinctScores,instruments,type Instrument} from '../packages/game-core/instinct'
import {InstinctStudio} from './Instinct'
import {freshDive,isDive} from '../packages/game-core/fieldVariant'
import {freshEdition,localSchedule,localScaleSchedule} from '../packages/game-core/currentPlay'
import {spacedDiscovery,discoveryIds} from '../packages/game-core/rare'
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {Animated,View,ScrollView,AccessibilityInfo,AppState,BackHandler,Platform} from 'react-native'
import {dailySeed,seedFor,utcDate,ids,type GameId,type Mode,type Difficulty} from '../packages/game-core/common'
import * as Linking from 'expo-linking'
import {createEndlessSpacing} from '../packages/game-core/endlessSpacing'
import {goals,takeIsland,frontierScore} from '../packages/game-core/achievements'
import {sharedBoard,creditSharedHonors} from './sharedHonors'
import {reward,consumeDaily,type Save} from '../packages/game-core/progress'
import {attackTicket,inspectHex,canAttack,type World} from '../packages/game-core/world'
import {prepareArt} from './prepareArt'
import {FlyInto,type Focus} from './Camera'
import {Recent} from './Recent'
import {newComparison,scale,chain,type ScaleRound} from '../packages/game-core/scale'
import {useScreen,Screen,Pic,T,CTA,Tap,fill,white,ink,row,center,gold,spread} from './ui'
import {revisionOn} from '../packages/game-core/scaleRevision'
import {setScaleLink} from '../packages/game-core/scalePresentation'
import {ScaleView} from './ScaleView'
import {wardrobeWorld,type Family} from '../packages/game-core/realmWardrobe'
import {addSection,built,newBook,routeRound,routeSeed,stepOf,keepersEarned,wornKeeper,wearLook,earnedCollections,awardedCollections} from '../packages/game-core/expedition'
import {wordsFor} from './bridgeCopy'
import {bridgeGuide} from './bridgeGuide'
import {Expedition,MarketGift} from './Expedition'
import {bankOf} from '../packages/game-core/canalRoutes'
import {crossing,crossingToken} from '../packages/game-core/crossing'
import {CrossingInvite,CrossingArrival,localCrossings,type CrossingChallenge} from './CrossingInvite'
import {Garden,Market} from './Garden'
import {Survey} from './Survey'
import {PetalWardrobe} from './PetalWardrobe'
import {PetalStage} from './PetalStage'
import {scoreScene,finishOpening,GARDEN_THEME,OPENING,FESTIVAL} from './score'
import {useDayPhase} from './daylight'
import {grove,earnedPetal} from '../packages/game-core/grove'
import {GroveBadge} from './GroveBadge'
import {personalLayout} from './personalLayout'
import {warmIsland,releaseIslandTextures} from './textureCache'
import {fx,warm,ambient,configureAudio,mix,audioForeground,landscape,landmarkView,prepareContacts} from './sound'
import {Compass,Back,navy} from './Chrome'
import {IslandMark,VaultMark} from './ResourceMark'
import {Island,MapScores,FlightOnMap,focusFor,type Plot} from './Island'
import {plotSuggestion} from './plotSuggestion'
import {pairSuggestion} from './pairSuggestion'
import {useTimeline,Tally,Frame} from './Motion'
import {addFinish,forgetFinishes,nextFinish,ownsFinish,rememberFinish,removeFinish,type Unconfirmed} from './finishQueue'
import {games,titles,parseTicket,replayVariant,resumeSubmission,PlaySession,type Ticket,type Finished} from './Arcade'
import {Visit} from './Visit'
import {Gifts} from './Gifts'
import {Events,EventCrest} from './Events'
import {readIsland,heldTiles,islandChallenge,type IslandCard} from '../packages/game-core/postcard'
import {Hero,Treasure,Collections,Character,heroPic} from './Lodge'
import {StaffTrial} from './StaffTrial'
import {Discovery} from './Discovery'
import {LassoWorkshop} from './LassoWorkshop'
import {LockpickStudy} from './LockpickStudy'
import {wordPractice,type LockVisit} from './wordPractice'
import {NextFlight} from './NextFlight'
import {Cluefall} from './Cluefall'
import {clueBook} from '../packages/game-core/cluefall'
import {TopGap} from './TopGap'
import type {GapPrior} from '../packages/game-core/topGap'
import {startFriend,type FriendOwner} from '../packages/game-core/nobodyFriend'
import {PrecisionPractice} from './PrecisionPractice'
import {Play,Results} from './ArcadeHub'
import {TerraceClock,gameProps} from './ArcadeDisplay'
import {Moment} from './Moment'
import {Siege} from './Siege'
import {LastVolley,volleyRule,volleyTitle} from './LastVolley'
import {finishRound} from '../packages/game-core/world'
import {Territory} from './Territory'
import {Crew} from './Crew'
import {practiceKey} from './practiceBalance'
import {translate} from './words'
import {Duels} from './Duels'
import {Rooms} from './Rooms'
import {roomReceipts} from './roomReceipts'
import {RuleError,useService} from './service'
import type {Duel} from '../server/contract'
import {useLookSync} from './PublicLook'
import {LiveSiege,Castles,CrewBattles} from './LiveSiege'
import {claimMonthly,refreshRights,dominionQuote} from './checkout'
import {track} from './analytics'
import {Dominion} from './Dominion'
import {products,hasDominion,dominionParts} from '../packages/game-core/catalog'
import {Account} from './Account'
import {restoreBackup} from '../packages/game-core/backup'
import {mirrorRights} from '../packages/game-core/receipts'
import {Monthly} from './Monthly'
import {Plus} from './Plus'
import {archiveRound} from '../packages/game-core/plus'
import {Season} from './Season'
import {Settings,Store} from './Shop'
import {Stage as StoreStage} from './StorefrontStage'
import {type Journey,discoveries,loadJourney,current,newWorld,worldOf,putWorld,local,crewNames,conclude,dispute,disputeDetails,type Pending} from './campaign'
import {reminder} from './reminder'
import type {SaveNotice} from './saveSlot'
import {art} from './art'
import {SkyWorld,WorldTitle,realms,WideSky,horizonSource} from './Realms'

const saveNotices:Record<SaveNotice,string>={
 recovered:'Restored your land from the last good save.',
 damaged:'The old save could not open. A copy was kept on this device.',
 changed:'Progress changed in another tab. Reload to keep saving.',
 newer:'Newer save found. Update Witlands to keep saving.',
 blocked:'Storage unavailable. Session only.'
}
function localRules(game:GameId):Pick<Ticket,'edition'|'scaleRev'>{
 const edition=freshEdition(game)
 return edition?{edition}:game==='scale'?{scaleRev:revisionOn(localScaleSchedule,utcDate())}:{}
}
function shareChallengeLink(ticket:Ticket){
 const base=Platform.OS==='web'?window.location.origin+window.location.pathname:process.env.EXPO_PUBLIC_WEB_URL||'witlands://play'
 const q=new URLSearchParams({game:ticket.id,mode:ticket.mode,locale:ticket.locale,difficulty:ticket.difficulty,seed:String(ticket.seed)})
 if(ticket.variant)q.set('variant',ticket.variant)
 if(ticket.edition)q.set('edition',ticket.edition)
 // Shared copies are always private attempts. A room or Daily key never leaves the device.
 if(!setScaleLink(q,ticket)&&ticket.mode==='daily'&&ticket.day){
   q.set('day',ticket.day)
   if(ticket.dailyRev)q.set('dailyRev',ticket.dailyRev)
 }
 return base+'?'+q
}
export function Game({availableWidth}:{availableWidth?:number}={}){
 const screen=useScreen()
 const [dockPosition]=useState(()=>new Animated.Value(0))
 const [spaceEndless]=useState(createEndlessSpacing)
 const [slot]=useState(loadJourney),boot=slot.journey
 // A previous process could have closed between saving Calm and
 // cancelling its local reminder. Reconcile without requesting permission.
 useEffect(()=>{
   if(Platform.OS!=='web'&&boot.save.settings.calm)void reminder(false).catch(()=>false)
 },[])
 const [j,saveJourney]=useState<Journey>(()=>({...boot,save:mirrorRights(boot.save,[])})),{save}=j,world=worldOf(j)
 const priorChoice=useRef<Save|undefined>(boot.save)
 const inventoryRequest=useRef(0)
 const verifiedAt=useRef(0)
 const net=useService()
 useLookSync(net,save)
 const [shared,selectMap]=useState(false),liveRealm=shared?net.realm:undefined
 const [room,selectRoom]=useState<Duel>(),[invite,inviteTo]=useState<string|undefined>(()=>Platform.OS==='web'?new URLSearchParams(window.location.search).get('duel')?.slice(0,32):undefined)
 const [resume,resumeMatch]=useState<{owner:string,match?:string,opponent?:number}>()
 const [seenBattle,readBattle]=useState<{owner:string,match:string}>()
 const [practice,markPractice]=useState(true)
 const [waiting,busy]=useState(false),lock=useRef(false),[retry,hold]=useState<Finished>()
 const owner=net.hostedTest||net.hello?.user===net.user?net.hello?.user:undefined
 const joinedBoard=sharedBoard(owner,net.hello,net.realm,local)
 const seasonBoard=shared||save.crew==null?joinedBoard:undefined
 useEffect(()=>{
    if(!joinedBoard)return
    saveJourney(j=>{
      const credited=creditSharedHonors(j.save,joinedBoard,local)
      return credited===j.save?j:{...j,save:credited}
    })
 },[joinedBoard,owner,save.keepsakes])
 const waitingFor=(matches?:(t:Unconfirmed['ticket'])=>boolean)=>nextFinish(j.unconfirmed,owner,Date.now(),matches)
 // A receipt from another Lasso layout stays pending for a compatible
 // build. Keep other recoverable rounds reachable without changing FIFO
 // order on disk or inspecting anyone else's plays.
 const incompatibleBoards=useMemo(()=>new Set(j.unconfirmed?.filter(r=>
   r.ticket.id==='lasso'&&ownsFinish(r,owner)&&!resumeSubmission(r)
 ).map(r=>r.ticket.key)),[j.unconfirmed,owner])
 const unconfirmed=waitingFor(t=>!incompatibleBoards.has(t.key))??waitingFor()
 const duelFinish=room?waitingFor(t=>t.kind==='duel'&&t.duel===room.id):undefined
 const roundOwner=useRef<string|undefined>(undefined)
 const offered=useRef(false)
 const [recovering,recover]=useState(false)
 // Keep a round's own refusal visible across background service refreshes.
 const [finishError,setFinishError]=useState<{message:string,ended:boolean}>()
 const [osReduced,reduce]=useState(false)
 const [ticket,enter]=useState<Ticket|undefined>(()=>parseTicket(new URLSearchParams(Platform.OS==='web'?window.location.search:'')))
 const [returnTo,returnAfterSharing]=useState('Results')
 const [result,showResult]=useState<Finished&{petals?:number,priorCollections?:Family[],plot?:number,plotBest?:boolean,scoutMap?:string}>()
 const url=new URLSearchParams(Platform.OS==='web'?window.location.search:'')
 const [arrivalToken,acceptLink]=useState(()=>crossingToken(url.get('crossing')))
 const [challenge,playCanal]=useState<CrossingChallenge>()
 const [sent,remember]=useState(()=>{
   if(localCrossings)try{return crossingToken(sessionStorage.getItem('witlands.crossing'))}catch{}
 })
 function keepLink(token?:string){
   remember(token)
   if(localCrossings)try{
     if(token)sessionStorage.setItem('witlands.crossing',token)
     else sessionStorage.removeItem('witlands.crossing')
   }catch{}
 }
 function openCanal(next:CrossingChallenge){
   if(next.round>0)track('crossing_rematch_started',{game:'scale',mode:'practice'})
   playCanal(next);acceptLink(next.token)
   if(localCrossings)try{window.history.replaceState(null,'','?crossing='+next.token)}catch{}
   go('Survey')
 }
 function closeCanal(){
   if(localCrossings)try{window.history.replaceState(null,'',window.location.pathname)}catch{}
   playCanal(undefined);acceptLink(undefined)
   go(save.started||save.bridge?'Map':'Round')
 }
 const [direct]=useState(()=>url.get('expedition'))
 const extraSeed=useRef(0)
 const [clues]=useState(()=>{
   if(url.get('lab')!=='cluefall'||url.has('game')||direct!==null||
      !['127.0.0.1','localhost','[::1]'].includes(window.location.hostname))return
   const raw=url.get('seed')??''
   const seed=/^\d{1,10}$/.test(raw)&&Number(raw)<=0xffffffff?Number(raw):Math.floor(Math.random()*0x100000000)
   const locale=(['en','bs','hr','sr'] as const).find(l=>l===url.get('locale'))
   return {seed,locale}
 })
 const welcome=direct==='1'||direct==='relative'
 const [arrival,arrive]=useState(false)
 const fromGrove=useRef(false)
 const [crossSeed,freshCrossing]=useState(save.bridge?.last?.seed??0)
 const petalOrigin=useRef('Expedition')
 const [collection,setCollection]=useState<Family>(1)
 const petalPreview=useRef<number|undefined>(undefined)
 const intentional=useRef(false)
 const lockedRoute=useRef<number|undefined>(undefined)
 const [island,visit]=useState(()=>readIsland(url.get('visit')))
 const replayOwner=useRef<string|undefined>(undefined)
 const [size,players]=useState<1|5>(url.get('size')==='5'?5:1)
 const [siegeSeed,startSiege]=useState(()=>Number(url.get('seed'))||Date.now()%2**31)
 const [practiceLocale,clearPracticeLocale]=useState(()=>url.get('game')==='siege'?
   (['en','bs','hr','sr'] as const).find(l=>l===url.get('locale')):undefined)
 const [outcome,mark]=useState('')
 const liveSeat=net.hello?.siege||net.hello?.siegeResult
 const review=owner&&liveSeat&&!(seenBattle?.owner===owner&&seenBattle.match===liveSeat)?liveSeat:undefined
 const activeBattle=!!(review&&net.hello?.siege)
 const [giftCode,gift]=useState<string|undefined>(()=>url.get('gift')?.slice(0,36))
 const [groupCode,group]=useState<string|undefined>(()=>url.get('room')?.slice(0,16))
 const directSkill=instruments.find(k=>k===url.get('instinct'))
 const [skill,study]=useState<Instrument|undefined>(directSkill)
 const [page,setPage]=useState(url.get('account')==='delete'?'Manage':arrivalToken?'CanalArrival':island?'Visit':giftCode?'Gifts':url.has('room')?'Rooms':url.has('duel')?'Duels':url.get('game')==='siege'?'SiegeMatch':ticket?'Session':directSkill?'Instinct':clues?'Cluefall':direct==='survey'?'Survey':welcome?save.bridge?'Expedition':'RouteRound':save.started||save.bridge?'Map':'Round')
 const [intro,first]=useState(!save.started)
 const [round,setRound]=useState<ScaleRound>(()=>scale.generate(0,'easy'))
 const [nonce,rerun]=useState(0)
 const [score,setScore]=useState<number|null>(null)
 const [replay,runCapture]=useState(false)
 const [selectedPlot,choosePlot]=useState(7)
 const [allScores,toggleScores]=useState(false)
 const claimed=useRef<number|undefined>(undefined)
 const openedCanal=useRef<string|undefined>(undefined)
 useEffect(()=>{
   if(arrivalToken&&page==='CanalArrival'&&openedCanal.current!==arrivalToken){
     openedCanal.current=arrivalToken
     track('crossing_invite_opened',{game:'scale',mode:'practice'})
   }
 },[arrivalToken,page])
 const [warning,showWarning]=useState<SaveNotice|undefined>(slot.notice)
 const lastWarning=useRef(slot.notice)
 const [preference,prefer]=useState<GameId>()
 const [target,focus]=useState<number>()
 const [notice,announce]=useState('')
 const [initial,pick]=useState<GameId>(ticket?.id??'scale')
 const [whileAway,since]=useState<number>()
 const [back,previous]=useState('Map')
 const shopOrigin=useRef('Hero'),beforeSet=useRef('Hero')
 const [pair,setPair]=useState<{role:Save['role'],capital:'sun'|'moon'}>()
 const [quote,quoted]=useState<{owner:string,price?:string,total?:string,saving?:string}>()
 useEffect(()=>{
   if(page!=='Dominion')return
   const owner=net.user
   let open=true
   track('cosmetic_previewed',{product:'dominion'})
   quoted(undefined)
   if(owner&&!net.hostedTest)void dominionQuote(owner,save.locale).then(rate=>{
     if(open)quoted({owner,...rate})
   }).catch(()=>{})
   return ()=>{open=false}
 },[page,net.user,save.locale])
 const [checkoutItem,connectTo]=useState<string>()
 const firstChest=useRef<Save['role']|undefined>(undefined)
 const lastRound=useRef(save.rounds)
 // First arrivals hear the overture. Vary the opening for returning players
 // without changing the music mid-visit when a new score is saved.
 const overture=useRef(save.rounds<2||save.rounds%2===1)
 const musicSwitchOff=useRef(false)
 const sawCapture=useRef(save.started)
 const firstReplay=useRef(save.rounds>1)
 useEffect(()=>{
   const latest=save.history[0]
   if(lastRound.current===0&&save.rounds===1&&latest)track('first_round_completed',{game:latest.game,mode:latest.mode})
   if(!sawCapture.current&&replay){
     track('first_capture',{game:latest?.game,mode:latest?.mode})
     sawCapture.current=true
   }
   lastRound.current=save.rounds
 },[save.rounds,replay])
 function trackStart(game:GameId,mode:Mode){
   if(save.rounds===1&&!firstReplay.current){firstReplay.current=true;track('second_round_started',{game,mode})}
 }
 const [atlasReturn,setAtlasReturn]=useState<'Hero'|'Results'>('Hero')
 const origin=useRef<Focus|undefined>(undefined)
 const pending=useRef<Pending|undefined>(undefined),started=useRef(Date.now()),marker=useRef<number|undefined>(undefined)
 const {settings}=save,reduced=osReduced||settings.reduced||settings.calm
 function set(p:Partial<Save>){
   saveJourney(j=>{
    const save={...j.save,...p}
    if(!p.realmOutfit&&save.realmOutfit&&(p.skin!=null||p.role!=null))save.realmOutfit=undefined
    if(!p.stationOutfit&&save.stationOutfit&&(p.skin!=null||p.role!=null))save.stationOutfit=undefined
    if(!p.ridgeOutfit&&save.ridgeOutfit&&(p.skin!=null||p.role!=null))save.ridgeOutfit=undefined
    if(!p.bridge&&save.bridge?.outfit&&(p.skin!=null||p.role!=null))save.bridge={...save.bridge,outfit:undefined}
    return {...j,save}
   })
 }
 function reviewFinish(entry:Unconfirmed,returningTicket=false){
   if(lock.current&&!returningTicket||!owner||!ownsFinish(entry,owner)||!j.unconfirmed?.includes(entry))return
   const r=resumeSubmission(entry)
   if(!r){
     if(entry.ticket.id!=='lasso')saveJourney(v=>({...v,unconfirmed:removeFinish(v.unconfirmed,entry.ticket.key)}))
     net.warn('Update Witlands to reconnect')
     return
   }
   roundOwner.current=owner
   marker.current=undefined;pending.current=undefined;origin.current=undefined
   net.warn('');setFinishError(undefined);pick(r.ticket.id);enter(r.ticket);hold(r);recover(true);setPage('Verify')
 }
 useEffect(()=>{
   // Account changes must never leave a previous player's Retry action live.
   if(page==='Verify'&&retry&&roundOwner.current&&owner!==roundOwner.current){
     hold(undefined);recover(false);enter(undefined);setPage('Play');return
   }
   if(offered.current||!owner||!unconfirmed||!boot.unconfirmed?.some(r=>r.ticket.key===unconfirmed.ticket.key))return
   offered.current=true
   // Never replace the destination of an incoming challenge, room or invite.
   if(!lock.current&&(page==='Map'||page==='Play'||page==='Round'&&!intentional.current))reviewFinish(unconfirmed)
 },[owner,unconfirmed,page,retry])
 function update(w:World){saveJourney(j=>putWorld(j,w))}
 // Each destination owns its layout, so its dock remounts on a switch.
 // Keep keyboard focus on a dock switch. On keyboard arrival from the
 // comparison or results, anchor at Map even if the terrain is still loading.
 const outfitFocus=useRef<Family|undefined>(undefined)
 useLayoutEffect(()=>{
   if(page!=='Results'||outfitFocus.current===undefined)return
   const family=outfitFocus.current
   outfitFocus.current=undefined
   if(Platform.OS==='web')document.querySelector<HTMLElement>('[data-testid="outfit-earned-'+family+'"]')?.focus()
 },[page])
 const practiceKeyboard=useRef(false)
 const gapSeed=useRef(0)
 // Only the exact ticket created below for an ordinary local game can
 // contribute a comparison. Neither linked seeds nor remote tickets qualify.
 const comparisonSource=useRef<Ticket|undefined>(undefined)
 const handover=useRef<{ticket:Ticket,user:typeof net.user,deal:FriendOwner}|undefined>(undefined)
 const lastPair=useRef<GapPrior|undefined>(undefined)
 useLayoutEffect(()=>{comparisonSource.current=undefined;lastPair.current=undefined;handover.current=undefined},[net.user])
 const flightSeed=useRef(0)
 const discoverySeed=useRef(0)
 const workshopSeed=useRef(0)
 const quizBook=useMemo(()=>clueBook(),[net.user])
 const practiceDecks=useMemo(()=>wordPractice(),[net.user])
 const firstLock=useRef<LockVisit|undefined>(undefined)
 const nestedBack=useRef<(()=>void)|undefined>(undefined)
 const returnPractice=useRef<{route:string,alt:boolean,options:boolean}|undefined>(undefined)
 function openPractice(route:string,alt=false){
   returnPractice.current={route,alt,options:Platform.OS==='web'&&!!document.activeElement?.closest('[data-testid="arcade-options"]')}
   practiceKeyboard.current=Platform.OS==='web'&&!!document.activeElement?.matches(':focus-visible')
   go(route)
 }
 const tabFocus=useRef<string|undefined>(undefined)
 // The personal and crew boards share a page. Remember keyboard entry
 // across that swap as well as a share preview or a cancelled Lockpick.
 const islandLink=useRef<string|undefined>(undefined)
 function rememberIslandLink(){
   if(Platform.OS!=='web'||page!=='Map'||j.territory)return
   const el=document.activeElement
   const id=el?.getAttribute('data-testid')
   islandLink.current=id&&['war-map','first-lock','share-win','map-canal','map-expedition'].includes(id)&&el?.matches(':focus-visible')?id:undefined
 }
 useLayoutEffect(()=>{
   const name=tabFocus.current
   tabFocus.current=undefined
   if(Platform.OS==='web'&&name===page){
     document.querySelector<HTMLElement>('[data-testid="tab-'+name+'"]')?.focus({preventScroll:true})
   }
   const restoreLink=page==='Map'&&!j.territory?islandLink.current:undefined
   if(restoreLink){
     islandLink.current=undefined
     document.querySelector<HTMLElement>('[data-testid="'+restoreLink+'"]')?.focus({preventScroll:true})
   }else if(page!=='Map'&&page!=='Session'&&page!=='Share'&&page!=='Expedition'&&page!=='Survey'){
     islandLink.current=undefined
   }
   const practice=returnPractice.current
   if(page==='Play'&&practice){
     if(Platform.OS==='web'&&practiceKeyboard.current){
       document.getElementById('practice-'+practice.route)?.focus({preventScroll:true})
     }
     returnPractice.current=undefined
     practiceKeyboard.current=false
   }
   if(Platform.OS!=='web'||(!restoreLink&&page!=='Play'&&page!==practice?.route))return
   // A held Enter on Back must not click the newly focused link.
   const repeat=(e:KeyboardEvent)=>{
     if(!e.repeat||e.key!=='Enter'&&e.key!==' ')return
     if(!(e.target instanceof Element&&e.target.closest('button,[role="button"]')))return
     e.preventDefault()
     e.stopPropagation()
   }
   window.addEventListener('keydown',repeat,true)
   if(page===practice?.route&&practiceKeyboard.current&&document.activeElement===document.body){
     document.querySelector<HTMLElement>('#witlands-stage [role="button"],#witlands-stage button')?.focus({preventScroll:true})
   }
   return ()=>window.removeEventListener('keydown',repeat,true)
 },[page,j.territory])
 function go(where:string){
   rememberIslandLink()
   const active=Platform.OS==='web'?document.activeElement:null
   tabFocus.current=active?.getAttribute('data-testid')==='tab-'+where||
     where==='Map'&&active?.matches('[data-testid="result-return"]:focus-visible')?where:undefined
   if(where==='ScaleSequence'||where==='Cluefall'){
     extraSeed.current=Math.floor(Math.random()*0x100000000)
     pick(where==='Cluefall'?'top':'scale')
   }
   if(where==='TopGap'){
     gapSeed.current=Math.floor(Math.random()*0x100000000)
     pick('top')
   }
   if(where==='NextFlight'){
     flightSeed.current=Math.floor(Math.random()*0x100000000)
     pick('touchdown')
   }
   if(where==='StaffTrial')pick('scale')
   if(where==='Discovery'||where==='LassoWorkshop'){
     const lasso=where==='LassoWorkshop'
     if(lasso)workshopSeed.current=practiceDecks.workshop(save.locale)
     else discoverySeed.current=Math.floor(Math.random()*0x7fffffff)
     pick(lasso?'lasso':'scale')
   }
   if(where==='LockpickStudy'){
     firstLock.current=practiceDecks.opening(save.locale)
     pick('lockpick')
   }
   if(where==='Instinct'||where==='PrecisionPractice'){
     pick('perfect')
   }
   if(where==='Survey'){
     fromGrove.current=page==='Map'
     if(fromGrove.current){runCapture(false);setPage('Survey');return}
   }
   if(page==='Expedition')arrive(false)
   if(page==='Results'&&where.startsWith('Earned/')){
     const family=awardedCollections(result?.priorCollections,save).find(k=>where==='Earned/'+k)
     if(family===undefined)return
     if(Platform.OS==='web'&&document.activeElement?.getAttribute('data-testid')==='outfit-earned-'+family)outfitFocus.current=family
     petalOrigin.current='Results'
     setCollection(family)
     petalPreview.current=undefined
     setPage('PetalWardrobe')
     return
   }
   if(where==='PetalWardrobe'||/^PetalWardrobe\/[0-3]$/.test(where)){
     petalOrigin.current=page
     // Explicit canal previews always open Petalreach. A survey alone doesn't grant an outfit.
     const worn=wardrobeWorld(wornKeeper(save)?.id)
     setCollection(page!=='Hero'?1:worn??(keepersEarned(save.bridge)?1:earnedCollections(save)[0]??(save.bridge?1:0)))
     petalPreview.current=where==='PetalWardrobe'?undefined:Number(where.slice(-1))
     where='PetalWardrobe'
   }
   if(where==='Treasure'&&page==='Hero')firstChest.current=undefined
   if(where==='Try/starter'&&page==='Treasure')firstChest.current=save.role
   if((where==='Shop'||where.startsWith('Shop/')||where.startsWith('Try/'))&&!/^(Shop|Try|Checkout)(\/|$)/.test(page))shopOrigin.current=page==='LiveSiege'?'Siege':page
   if(where==='Dominion'&&page.startsWith('Shop')&&shopOrigin.current!=='Dominion'){
    beforeSet.current=shopOrigin.current
    setPair(undefined)
   }
   if(page==='Dominion'&&where==='Shop/featured')shopOrigin.current=beforeSet.current
   if(where==='Try/dominion')shopOrigin.current='Dominion'
   origin.current=undefined
   if(where==='Atlas')setAtlasReturn(page==='Results'?'Results':'Hero')
   if(where==='Islands'){selectMap(false);choosePlot(7)}
   if(where==='Islands'||where==='War'||where==='Golden')claimed.current=undefined
   if(where==='Share'){returnAfterSharing(page);runCapture(false);setPage(where);return}
   runCapture(false);focus(undefined);prefer(undefined);announce('');setScore(null)
   if(where==='Rooms')group(undefined)
   if(where==='Gifts')gift(undefined)
   if(where==='Settings'||where==='Manage'||where==='Connect'){previous(page);setPage(where);return}
   if(where==='War'||where==='Golden'||where==='Islands'){
     if(where==='Golden')focus((liveRealm?.world??world).golden)
     const territory=where!=='Islands'
     saveJourney(j=>({...j,territory}))
     where='Map'
   }
   if(where==='Map')saveJourney(j=>putWorld(j,current(worldOf(j))))
   if(where==='Map'&&!j.territory&&claimed.current!==undefined){
     choosePlot(claimed.current);claimed.current=undefined;runCapture(true)
   }
   setPage(where)
 }
 const hub={save,set,go}
 function leaveShop(){
   const from=shopOrigin.current
   go(from==='Treasure'&&save.owned.includes('starter')?'Hero':from)
 }
 function connectShop(id:string){
   if(!products.some(p=>p.id===id))return
   connectTo(id);setPage('Checkout');track('account_connection_started',{product:id})
 }
 // Signing in must not upload a save, open a payment sheet or reset the item.
 useEffect(()=>{
   if(page==='Checkout'&&checkoutItem&&net.user&&!net.hostedTest)setPage('Shop/'+checkoutItem)
 },[net.user,net.hostedTest,page,checkoutItem])
 useEffect(()=>{
   if(Platform.OS!=='android')return
   const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{
     if(nestedBack.current){nestedBack.current();return true}
     if(page==='Play'||page==='Hero'||page==='Crew'){go('Map');return true}
     if(page==='PetalWardrobe'){go(petalOrigin.current);return true}
     if(page==='LastVolley'){setPage('Siege');return true}
     if(page==='CanalArrival'){closeCanal();return true}
     if(page==='Instinct'){study(undefined);go('Play');return true}
     if(page==='ScaleSequence'||page==='Cluefall'&&!clues||page==='StaffTrial'||page==='PrecisionPractice'||page==='Discovery'||page==='NextFlight'||page==='TopGap'||page==='LassoWorkshop'||page==='LockpickStudy'){go('Play');return true}
     if(page==='Survey'){leaveSurvey();return true}
     if(page==='Market'){go('Garden');return true}
     if(page==='RouteRound'||page==='Garden'){go('Expedition');return true}
     if(page==='Expedition'){go('Islands');return true}
     if(page==='Visit'){go(save.started?'Map':'Round');return true}
     if(page==='Postcard'){go('Hero');return true}
     if(page==='Checkout'){setPage('Shop/'+checkoutItem);return true}
     if(page==='Dominion'){go('Shop/featured');return true}
     if(page==='Try/dominion'){go('Dominion');return true}
     if(page.startsWith('Try/')){setPage('Shop/'+page.split('/')[1]);return true}
     if(page==='Shop'||page.startsWith('Shop/')){leaveShop();return true}
     return false
   })
   return ()=>subscription.remove()
 },[page,checkoutItem,save.owned,save.started,challenge,save.bridge])
 const inbound=useRef(arrivalToken||island||giftCode||url.has('room')||url.has('account')?null:url.get('duel'))
 useEffect(()=>{
   selectMap(false);selectRoom(undefined)
   if(replayOwner.current!==net.user&&result?.ticket.archive){
    showResult(undefined)
    if(page==='Results'||page==='Share')go('Play')
   }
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
 // Only use this for narrowly scoped edits that can be computed from the
 // latest save. A complete replacement still goes through the stale guard.
 const latestJourney=useRef(j),activeOwner=useRef(owner)
 useLayoutEffect(()=>{activeOwner.current=owner},[owner])
 function editJourney(change:(current:Journey)=>Journey|undefined){
   const result=slot.edit(latestJourney.current,v=>{
     // A purchase refresh or account transition must be handled by its own
     // flow. Never accept a different tab's entitlement set as proof.
     if(v!==latestJourney.current&&JSON.stringify(v.save.owned)!==JSON.stringify(latestJourney.current.save.owned))return
     return change(v)
   })
   if(result.ok){
     latestJourney.current=result.value
     saveJourney(result.value)
     showWarning(old=>old==='changed'||old==='blocked'?undefined:old)
   }
   return result
 }
 // Serialize the brief journal and reward writes where the browser supports
 // Web Locks. No lock is held while the network is in flight.
 function finishEdit(change:(current:Journey)=>Journey|undefined){
   const edit=()=>activeOwner.current===owner?editJourney(change):undefined
   return Platform.OS==='web'&&navigator.locks?.request?
     navigator.locks.request('witlands.journey.2.finish',edit):Promise.resolve(edit())
 }
 function saveFailure(issue:SaveNotice,accepted=false){
   const message=issue==='blocked'?(accepted?'Keep this screen open and retry to save the result.':'Could not save your answer. Free up space and retry.'):saveNotices[issue]
   setFinishError({message,ended:issue==='newer'})
 }
 function noPendingRound(){
   // A closed receipt may have been settled or removed on this device.
   recover(false)
   setFinishError({message:'This round is no longer pending.',ended:true})
 }
 async function settle(r:Finished){
   if(roundOwner.current&&roundOwner.current!==owner){
     hold(undefined);recover(false);net.warn('Account changed');setPage('Play');return
   }
   const proposed=rememberFinish(r,owner)
   setFinishError(undefined);hold(r);setPage('Verify')
   if(!proposed){
     setFinishError({message:owner?'Round unavailable':'Account changed',ended:true})
     return
   }
   const key=proposed.ticket.key
   const wasPending=j.unconfirmed?.some(x=>x.ticket.key===key)
   const staged=await finishEdit(v=>{
     if(v.lastSettlement===key)return v
     const existing=v.unconfirmed?.find(x=>x.ticket.key===key)
     if(existing)return ownsFinish(existing,owner)?v:undefined
     // Do not recreate another tab's already consumed or erased receipt.
     if(wasPending)return v
     if((v.unconfirmed?.length??0)>=8)return
     return {...v,unconfirmed:addFinish(v.unconfirmed,proposed)}
   })
   if(!staged)return
   if(!staged.ok){saveFailure(staged.issue);return}
   const entry=staged.value.unconfirmed?.find(x=>x.ticket.key===key)
   // Adopt the validated device progress even when another tab already
   // closed this receipt and a newer round replaced its settlement marker.
   if(!entry&&staged.value.lastSettlement!==key)return noPendingRound()
   // The first submitted answer is the one retried by every tab.
   if(entry&&entry!==proposed){
     const original=resumeSubmission(entry)
     if(!original){setFinishError({message:'Update Witlands to reconnect',ended:true});return}
     r=original
     hold(r)
   }
   const response=await net.request({op:'round.finish',key,moves:entry?.moves??proposed.moves,
     ...(r.ticket.mode==='war'?{as:local}:{})}).catch(async e=>{
     const ended=e instanceof RuleError&&['expired','ticket','invalid_moves'].includes(e.fault)
     const message=e instanceof RuleError?(e.fault==='ticket'?'Round unavailable':e.message):'Connection interrupted'
     setFinishError({message,ended})
     if(ended){
       await finishEdit(v=>({...v,unconfirmed:removeFinish(v.unconfirmed,key)}))
       recover(false)
     }
     throw e instanceof RuleError?e:Error('Connection interrupted')
   })
   const {score,elapsedMs,raid,war,duel,daily}=response
   const checked:Finished={...r,score,elapsedMs},t=r.ticket
   const cards=discoveries(checked)
   const issued=t.issuedAt
   const day=daily?.day??(t.mode==='daily'?t.day:undefined)??utcDate(issued&&Number.isSafeInteger(issued)&&issued>0&&issued<=response.now?issued+elapsedMs:response.now)
   const applied=await finishEdit(j=>{
     const unconfirmed=removeFinish(j.unconfirmed,key)
     if(j.lastSettlement===key)return {...j,unconfirmed}
     // A different tab can consume a receipt and then finish a second round
     // before this reply arrives. A missing receipt must never pay out again.
     if(!entry||!j.unconfirmed?.some(row=>row.ticket.key===key&&ownsFinish(row,owner)))return j
     const s=t.mode==='daily'?{...j.save,daily:{...j.save.daily,[day+'/'+t.id]:-1}}:j.save
     const newSave=reward(s,{game:t.id,score,ms:elapsedMs,mode:t.mode,day,seed:t.seed,...(t.scaleRev?{scaleRev:t.scaleRev}:{}),
       ...(t.edition==='instinct-1'?{skills:instinctScores(checked.round,checked.moves)}:{}),
       ...(t.dailyRev?{dailyRev:t.dailyRev}:{}),...(t.edition?{edition:t.edition,difficulty:t.difficulty,locale:t.locale,...(t.variant?{variant:t.variant}:{})}:{})},cards)
     if(daily&&!newSave.settings.calm)newSave.streak=daily.streak
     const w=current(worldOf(j))
     return putWorld({...j,lastSettlement:key,unconfirmed,save:newSave,territory:war||raid?true:j.territory},finishRound(w,local,w.now))
   })
   if(!applied)return
   if(!applied.ok){saveFailure(applied.issue,true);return}
   if(applied.value.lastSettlement!==key)return noPendingRound()
   const prior=applied.before
   const known=new Set(prior.save.atlas.map(c=>c.id))
   checked.newCards=new Set(cards.filter(c=>!known.has(c.id)).map(c=>c.id)).size
   hold(undefined);recover(false);showResult({...checked,petals:earnedPetal(prior.save,applied.value.save),priorCollections:prior.lastSettlement===key?undefined:earnedCollections(prior.save)})
   if(war||raid){
      // A resumed game may have booted onto the personal island before the
      // shared realm finished loading. Show the board this verdict belongs to.
      net.changeWar()
      selectMap(true)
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
 // A delayed account deletion can complete after Settings has unmounted.
 // Use the current device journey, never the snapshot shown on the old form.
 function clearPendingFinishes(user:string){
   roomReceipts.forget(user)
   const clear=(v:Journey)=>({...v,unconfirmed:forgetFinishes(v.unconfirmed,user)})
   const result=editJourney(clear)
   if(!result.ok){showWarning(result.issue);saveJourney(clear)}
 }
 useLayoutEffect(()=>{
   latestJourney.current=j
   const issue=slot.write(j)
   if(issue&&lastWarning.current!==issue)showWarning(issue)
   lastWarning.current=issue
 },[j])
 const phase=useDayPhase()
 const width=availableWidth??screen.w
 const wide=Platform.OS==='web'&&width>=550&&screen.h<530
 const sideControls=wide&&(page==='Instinct'||page==='Cluefall'||page==='ScaleSequence'||page==='LastVolley'||page==='Round'||page==='RouteRound'||page==='Discovery'||page==='NextFlight'||page==='TopGap'||page==='LassoWorkshop'||page==='LockpickStudy'||page==='Session'&&!!ticket&&
   ['lockpick','line','touchdown','nobody','top','perfect','lasso','scale'].includes(ticket.id))
 const split=sideControls||wide&&(page==='Map'||page==='Play'||page==='Results'||page==='Verify'||
   page==='Crew'||page==='Capital'||page==='Hero'||page==='Treasure'||page==='PetalWardrobe'||page==='Settings'||page==='Pass'||page==='Shop'||page.startsWith('Shop/'))
 const ocean=page==='Session'&&ticket?.id==='nobody'&&ticket.edition==='discovery-1'
 const w=ocean?width:split?Math.min(width,990):screen.w
 // Leave visual-viewport resizing to the text entry game. Other portrait
 // boards on a shallow window can scroll instead of hiding their controls.
 const compact=Platform.OS==='web'&&screen.h<530&&!(page==='Session'&&ticket?.id==='nobody')
 // Keep each supported board beside its controls down to 234 CSS pixels.
 const h=compact?(split?Math.max(234,screen.h):568):screen.h
 const mapLarge=settings.large||screen.large
 const firstPuzzle=!save.rounds&&intro&&(page==='Round'||page==='RouteRound'&&round.piece===0)
 // Warm the grove during Pip's first turn. Start the terrain before the
 // nonessential menu artwork, without gating any puzzle input on the map.
 const expectsIsland=page==='Survey'||page==='Expedition'||
    (page==='Round'||page==='RouteRound')&&round.piece===0
 useEffect(()=>{
   if(expectsIsland)return warmIsland(save.world,w,h,mapLarge,horizonSource(save.world,phase))
 },[expectsIsland,save.world,w,h,mapLarge,phase])
 useEffect(()=>{prepareArt(save,page)},[page,save.world,save.role,save.skin,save.bridge?.outfit,save.ridgeOutfit,save.stationOutfit,save.realmOutfit])
 useEffect(()=>{
   warm(firstPuzzle)
   const w=worldOf(j),v=current(w)
   if(v.events.some(e=>e.at>w.now))since(w.now)
   update(v)
   void AccessibilityInfo.isReduceMotionEnabled().then(reduce)
   const a=AccessibilityInfo.addEventListener('reduceMotionChanged',reduce)
   return ()=>{a.remove();ambient('');scoreScene(undefined,false);landscape(undefined,false,true)}
 },[])
 useLayoutEffect(()=>{
   configureAudio(settings.sound,settings.haptics)
   mix(.78,settings.music?.68:0)
 },[settings.sound,settings.haptics,settings.music])
 useEffect(()=>{
   prepareContacts(page)
 },[page,settings.sound])
 useEffect(()=>{
   const map=['Map','Hero','Play','Crew','Capital','Settings','Pass'].includes(page)
   const festival=page==='Events'||page==='Duels'||page==='Rooms'
   const visit=page==='Expedition'||page==='PetalWardrobe'||page==='Market'
   const theme=firstPuzzle?OPENING:festival?FESTIVAL:page==='PetalWardrobe'&&collection!==1?collection:visit?GARDEN_THEME:map?save.world:undefined
   scoreScene(theme,settings.score,settings.calm||phase==='night',overture.current,musicSwitchOff.current&&page==='Settings')
   musicSwitchOff.current=false
   landscape(page==='Map'?save.world:undefined,phase==='night',settings.calm)
 },[settings.score,settings.calm,save.world,page,phase,firstPuzzle,collection])
 useLayoutEffect(()=>{
   if(page==='SiegeMatch'||page==='LiveSiege')ambient('')
 },[page])
 useEffect(()=>{
   if(Platform.OS!=='web')return
   let focused=true
   const sync=()=>audioForeground(focused&&!document.hidden)
   const blur=()=>{focused=false;sync()}
   const focus=()=>{focused=true;sync()}
   sync()
   document.addEventListener('visibilitychange',sync)
   window.addEventListener('blur',blur)
   window.addEventListener('focus',focus)
   return ()=>{
     document.removeEventListener('visibilitychange',sync)
     window.removeEventListener('blur',blur)
     window.removeEventListener('focus',focus)
   }
 },[])
 useEffect(()=>{
   const bed=page==='Round'||page==='RouteRound'||page==='Survey'||page==='StaffTrial'||page==='ScaleSequence'||page==='Discovery'?'land-scale':page==='NextFlight'?'land-touchdown':page==='TopGap'?'land-top':page==='LassoWorkshop'?'land-lasso':page==='LockpickStudy'?'land-lockpick':page==='Instinct'||page==='PrecisionPractice'?'land-perfect':page==='Garden'?'land-line':page==='Session'?'land-'+ticket?.id:phase==='night'?'night':'sky'
   if(!['LiveSiege','SiegeMatch'].includes(page))ambient(bed)
   const sync=()=>{if(page==='Map'||page==='Crew'||page==='Capital')saveJourney(j=>putWorld({...j,save:mirrorRights(j.save,j.save.owned)},current(worldOf(j))))}
   const b=AppState.addEventListener('change',s=>{
     if(Platform.OS!=='web')audioForeground(s==='active')
     if(s==='active')sync()
   })
   const clock=setInterval(sync,60000)
   return ()=>{b.remove();clearInterval(clock)}
 },[page,ticket,phase])
 function join(n:number|null,small=true){
   selectMap(false)
   const reserves={...j.reserves}
   if(j.realm)reserves[practiceKey(j.realm.players[local].crew,j.realm.small)]=j.realm
   const key=n==null?'':practiceKey(n,small)
   const realm=n==null?undefined:reserves[key]?current(reserves[key]):newWorld(n,small)
   if(key)delete reserves[key]
   const v={...j,reserves,realm,save:{...save,crew:n},territory:true}
   saveJourney(putWorld(v,current(worldOf(v))))
   setPage('Map');fx('level-up')
 }
 // Keep personal plot identity here, outside the public ticket and its links.
 function playPlot(plot:number,id:GameId,from?:Focus){
   rememberIslandLink()
   choosePlot(plot)
   origin.current=from
   const target=frontierScore(plot,j.preview)
   session({id,mode:'endless',difficulty:'easy',locale:save.locale,seed:seedFor(Date.now(),plot),target,
     ...localRules(id)},undefined,plot)
 }
 function session(t:Ticket,p?:Pending,plot?:number){
    if(t.key){
      const saved=waitingFor(item=>item.key===t.key)
      if(saved){reviewFinish(saved,true);return}
    }
    roundOwner.current=t.key?owner:undefined
    recover(false)
    if(t.archive)replayOwner.current=net.user
    if(!t.archive&&!t.visit)trackStart(t.id,t.mode)
    marker.current=plot;pending.current=p;started.current=Date.now()
    first(false);runCapture(false);fx('camera-dive')
    enter(t);pick(t.id);rerun(n=>n+1);setPage('Session')
 }
 useEffect(()=>{
   if(Platform.OS==='web')return
   let mounted=true
   const open=(url:string|null)=>{
     if(!mounted||!url||!url.includes('?')||url.length>2048)return
     const q=new URLSearchParams(url.slice(url.indexOf('?')+1).split('#')[0])
     const canal=crossingToken(q.get('crossing'))
     if(canal){acceptLink(canal);playCanal(undefined);go('CanalArrival');return}
     if(q.get('expedition')==='survey'){go('Survey');return}
     if(q.get('expedition')==='1'){go('Expedition');return}
     const card=readIsland(q.get('visit'))
     if(card){visit(card);go('Visit');return}
     if(q.get('gift')){gift(q.get('gift')!.slice(0,36));setPage('Gifts');return}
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
 function offlineNow(){return Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.onLine===false}
 function launch(id:GameId,mode:Mode,variant?:string,fresh=false,level:Difficulty='easy'){
   if(mode==='war'){go('War');prefer(id);return}
   variant=mode==='endless'?replayVariant(id,variant):undefined
   if(settings.calm&&['line','perfect','lasso'].includes(id)&&mode==='endless')variant='calm'
   // A prior hello can outlive the connection. Never spend the transport
   // deadline waiting for an unranked practice round while offline.
   const offline=offlineNow()
   // Send the new draw only when the issuer has advertised it. Cached
   // challenges and previous Daily settlements bypass fresh launches.
   if(id==='perfect'&&mode==='endless'){
     const range=!net.hello||!net.connected||offline?'range-2':net.hello.instinctDraw??net.hello.instinctRange
     if(range==='range-2'||range==='range-1')variant=variant==='calm'?range+'-calm':range
   }
   if(id==='nobody'&&mode==='endless'&&!variant){
     const field=freshDive(!net.hello||!net.connected||offline?undefined:net.hello)
     if(field)variant=field
   }
   const recent=id==='scale'&&mode==='endless'&&!variant?recentMeasures(save.history):
     id==='nobody'&&mode==='endless'?save.history.filter(h=>h.mode==='endless'&&h.game===id&&h.edition==='discovery-1')
     .slice(0,20).flatMap(h=>[...discoveryIds({seed:h.seed,difficulty:h.difficulty??'easy',locale:save.locale,mode:'endless',variant:h.variant})].reverse()).slice(0,20):
     id==='lockpick'&&mode==='endless'&&!variant?save.history.filter(h=>h.mode==='endless'&&h.edition==='words-1'&&h.game===id&&h.locale===save.locale&&!h.variant)
     .slice(0,20).map(h=>wordEdition.generate(h.seed,h.difficulty??'easy',save.locale).secrets[0]).reverse():mode==='endless'?returnHints(id,save.locale,save.history):undefined
   if(net.hello&&(mode!=='endless'||net.connected&&!offline)){
     const sameDaily=mode==='daily'&&waitingFor(t=>t.kind==='daily'&&t.id===id)
     if(sameDaily){reviewFinish(sameDaily);return}
     if(unconfirmed&&(j.unconfirmed?.length??0)>=8){reviewFinish(unconfirmed);return}
     if(mode==='duel'){pick(id);selectRoom(undefined);inviteTo(undefined);setPage('Duels');return}
     const appearance=id==='nobody'&&variant==='day'?variant:undefined
     void transact(async()=>{
       const {ticket:t}=await net.request({op:'round.start',game:id,mode,...(recent?.length?{recent}:{}),locale:save.locale,difficulty:mode==='daily'?'medium':level,variant:appearance?undefined:variant})
       session(appearance?{...t,variant:appearance}:t)
       if(mode==='daily')void net.daily().catch(()=>{})
     })
     return
   }
   const day=utcDate()
   const edition=freshEdition(id,mode==='daily'?day:undefined)
   const scaleRev=id==='scale'&&!variant?revisionOn(localScaleSchedule,day):undefined
   if(mode==='daily'){
     if(save.daily[day+'/'+id]!=null)return
     set(consumeDaily(save,id,day,undefined,edition,scaleRev))
   }
   const seed=mode==='daily'?dailySeed(id,day):seedFor(Date.now(),nonce,id)
   const localTicket:Ticket={id,mode,variant,...(edition?{edition}:scaleRev?{scaleRev}:{}),locale:save.locale,day:mode==='daily'?day:undefined,difficulty:mode==='endless'?level:'medium',
    seed:recent&&id==='scale'?nextMeasure(seed,level,save.locale,recent):
     recent&&id==='lockpick'?spacedWord(seed,level,save.locale,recent).seed:recent&&id==='nobody'?spacedDiscovery(seed,level,save.locale,recent,variant):recent&&edition?pickReturnSeed(id,seed,level,save.locale,recent,variant):!edition&&fresh&&mode==='endless'?spaceEndless(id,save.locale,seed,variant):seed}
   comparisonSource.current=(id==='top'||id==='nobody')&&mode==='endless'&&(fresh||page==='Results')?localTicket:undefined
   session(localTicket)
 }
 function battle(id:number,kind:'attack'|'boss'|'practice',from?:Focus){
   origin.current=from
   if(liveRealm){
     if(kind==='practice'){launch(liveRealm.world.tiles[id].game,'endless');return}
     const last=waitingFor(t=>t.mode==='war')
     if(last){reviewFinish(last);return}
     if(unconfirmed&&(j.unconfirmed?.length??0)>=8){reviewFinish(unconfirmed);return}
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
   session({id:w.tiles[id].game,...localRules(w.tiles[id].game),seed:issued?.seed??seedFor(w.now,id),difficulty:issued?'medium':'hard',locale:save.locale,mode:'war',hex:id,target:issued?(inspectHex(w,w.players[local].crew,id).score??undefined):65},{id,kind,issued})
 }
 // Use the map at settlement, even if another tab changed local campaigns.
 function scoutMap(journey:Journey){
   if(journey.save.crew==null||!journey.realm)return
   return translate(journey.save.locale,crewNames[journey.save.crew])+' · '+journey.realm.tiles.length
 }
 // Recalculate a local outcome from the latest profile. A personal round
 // still works in memory if storage is unavailable or a save is incompatible.
 function recordLocal<T extends {journey:Journey}>(play:(base:Journey)=>T){
   let outcome:T|undefined
   const stored=editJourney(base=>{
     outcome=play(base)
     return outcome.journey
   })
   if(stored.ok&&outcome)return {before:stored.before,outcome}
   if(!stored.ok)showWarning(stored.issue)
   const localResult=play(j)
   saveJourney(localResult.journey)
   return {before:j,outcome:localResult}
 }
 function complete(r:Finished){
   if(r.ticket.key){void transact(()=>settle(r));return}
   if(r.ticket.archive&&replayOwner.current!==net.user){go('Play');return}
   if(r.ticket.archive||r.ticket.visit){showResult(r);setPage('Results');return}
   const p=pending.current,id=marker.current,day=utcDate(started.current),at=Date.now()
   const eligible=r.ticket===comparisonSource.current&&id==null&&!p
   comparisonSource.current=undefined
   if(eligible&&r.ticket.id==='top')lastPair.current=r.ticket.edition!=='compare-1'&&r.score<100?{round:r.round,picks:r.moves.picks.slice()}:undefined
   const {before,outcome:end}=recordLocal(base=>{
     const active=worldOf(base)
     const sameMap=active.season===world.season&&active.seed===world.seed&&base.save.crew===save.crew
     const result=conclude(base,r,sameMap?p:undefined,day,at)
     if(p&&!sameMap)result.message='Territory changed · scout earned'
     const initial=result.journey.preview
     const preview=id==null||!sameMap?initial:takeIsland(id,initial,r.score)
     return {...result,journey:{...result.journey,preview},raised:preview!==initial}
   })
   // The capital belongs to the player before they set its first record.
   // Only a change of ownership should flip the tile when the map returns.
   const plotBest=id!=null&&end.raised&&!!(heldTiles(before.save.stats.scale?.best??0,before.preview)&(1<<id))
   if(id!=null&&end.raised&&!plotBest){
     claimed.current=id
     r={...r,captured:true}
   }
   // The friend deal is ephemeral and only created after local settlement.
   // No additional move or reward travels through conclude or the saved journey.
   const deal=eligible&&r.ticket.id==='nobody'?startFriend(r,Math.floor(Math.random()*0x100000000)):undefined
   handover.current=deal?{ticket:r.ticket,user:net.user,deal}:undefined
   marker.current=undefined
   showResult({...r,plot:id,plotBest,petals:earnedPetal(before.save,end.journey.save),scoutMap:scoutMap(end.journey),priorCollections:earnedCollections(before.save),newCards:end.journey.save.atlas.length-before.save.atlas.length})
   if(p){
    pending.current=undefined;announce(end.message+' · '+r.score);focus(p.id);runCapture(end.taken)
    fx(end.taken?'camera-out':'miss');setPage('Map')
   }else setPage('Results')
 }
 function start(piece=1,automatic=false){
    if(!automatic)trackStart('scale','endless')
    choosePlot(7);claimed.current=undefined
    if(!chain[piece]||!art['scale/'+chain[piece].id])piece=0
    first(false);runCapture(false);fx('camera-dive')
    started.current=Date.now()
    setRound(newComparison(piece,piece===0?0:started.current>>>0,'easy','endless'))
    setScore(null);rerun(n=>n+1);setPage('Round')
 }
 // The lock is the only settlement point. Closing a reveal only changes the camera.
 function leaveSurvey(){
   if(challenge){go('CanalArrival');return}
   if(fromGrove.current&&!save.bridge?.last){setPage('Map');return}
   go('Expedition')
 }
 function beginRoute(){
    const step=stepOf(save.bridge)
    if(step===3){go('Expedition');return}
    intentional.current=false
    lockedRoute.current=undefined
    trackStart('scale','endless')
    started.current=Date.now()
    setRound(routeRound(step));rerun(n=>n+1);arrive(false);setPage('RouteRound')
    fx('camera-dive')
 }
 function lockRoute(guess:number){
   const piece=round.piece
   if(lockedRoute.current!==undefined||piece!==stepOf(save.bridge))return
   const now=Date.now()
   const input={round,moves:{guess},elapsedMs:Math.max(0,now-started.current)}
   if(!scale.validate(input))return
   const points=scale.score(input)
   const result:Finished={...input,score:points,ticket:{id:'scale',variant:'step-'+piece,seed:routeSeed(piece),difficulty:'easy',mode:'endless',locale:save.locale}}
   const {before,outcome:settled}=recordLocal(base=>{
     const book=base.save.bridge??newBook(save.locale)
     if(piece!==stepOf(book))return {journey:base,bridge:undefined,taken:false}
     const w=worldOf(base),home=w.crews[w.players[local].crew].visible[7]
     const claim=piece===0&&!base.save.started&&points>42&&canAttack(w,local,home)
     const offered=claim?attackTicket(w,local,home,w.now):undefined
     const end=conclude(base,result,offered?{kind:'attack',issued:offered,id:home}:undefined,utcDate(now),now)
     const bridge=addSection(book,piece,guess,intentional.current,end.taken)
     if(bridge===book)return {journey:base,bridge:undefined,taken:false}
     const next=end.journey
     return {journey:{...next,territory:false,save:{...next.save,started:base.save.started||end.taken,bridge}},bridge,taken:end.taken}
   })
   const {bridge,journey:next}=settled
   if(!bridge){setPage('Expedition');return}
   lockedRoute.current=piece
   if(settled.taken){track('first_capture',{game:'scale',mode:'endless'});sawCapture.current=true}
   if(stepOf(bridge)===3)track('bridge_completed',{game:'scale',mode:'endless'})
   showResult({...result,petals:earnedPetal(before.save,next.save),scoutMap:scoutMap(next),newCards:next.save.atlas.length-before.save.atlas.length})
 }
 function finish(guess:number){
    const now=Date.now()
    const input={round,moves:{guess},elapsedMs:Math.max(0,now-started.current)}
    if(!scale.validate(input))return
    const n=scale.score(input),win=n>42
    const r:Finished={...input,score:n,ticket:{id:'scale',variant:'step-'+round.piece,seed:round.piece===0?0:started.current>>>0,difficulty:'easy',mode:'endless',locale:save.locale}}
    const {before,outcome:end}=recordLocal(base=>{
      const w=worldOf(base),id=w.crews[w.players[local].crew].visible[7]
      const claim=!base.save.started&&win&&canAttack(w,local,id)
      const issued=claim?attackTicket(w,local,id,w.now):undefined
      const settled=conclude(base,r,issued?{kind:'attack',issued,id}:undefined,utcDate(now),now)
      const v=settled.journey
      return {journey:{...v,save:{...v.save,started:base.save.started||win}},taken:settled.taken}
    })
    setScore(n);showResult({...r,petals:earnedPetal(before.save,end.journey.save),scoutMap:scoutMap(end.journey),newCards:end.journey.save.atlas.length-before.save.atlas.length})
    if(round.piece>0&&round.piece<6){start(round.piece+1,true);return}
    if(round.piece===6){setPage('Results');return}
    if(win||before.save.started){fx('camera-out');runCapture(end.taken);setPage('Map')}
    else{fx('miss');setPage('Miss')}
 }
 function quit(){
  const war=!!pending.current||!!ticket?.key&&ticket.mode==='war'
   const fromIsland=marker.current!=null
   recover(false)
   marker.current=undefined;pending.current=undefined;hold(undefined);go(war||fromIsland?'Map':ticket?.visit?'Visit':ticket?.duel?'Duels':ticket?.archive?'Plus':'Play')
   if(war&&ticket?.key&&ticket.hex!=null){focus(ticket.hex);void net.bootstrap()}
 }
 const view=()=>{
  if(page==='RouteRound')return <ScaleView key={'route-'+nonce} round={round} expedition intro={round.piece===0} relative={direct==='relative'} step={round.piece}
     landmark={<PetalStage width={Math.min(100,screen.w*.225)} compact progress={round.piece as 0|1|2} finish={save.bridge?.finish??'cedar'}/>}
     exit={()=>go('Expedition')} onAdjust={()=>{finishOpening();intentional.current=true;if(save.rounds===1)track('second_round_adjusted',{game:'scale',mode:'endless'})}}
     onLock={lockRoute} finish={()=>{arrive(true);setPage('Expedition');fx('camera-out')}}/>
  if(page==='CanalArrival'&&arrivalToken)return <CrossingArrival key={arrivalToken} token={arrivalToken} locale={save.locale} play={openCanal} back={closeCanal}/>
  if(page==='Survey'){
    const book=save.bridge??newBook(save.locale)
    const spec=crossing(challenge?.seed??crossSeed)
    const l=challenge?.locale??save.locale
    const leave=leaveSurvey
    return <Survey key={challenge?.token??crossSeed} locale={l} spec={spec} finish={book.finish}
     previous={!challenge&&book.last?.seed===crossSeed?book.last:undefined}
     onAdjust={()=>{if(!challenge)track('crossing_adjusted',{game:'scale',mode:'practice'})}}
     back={leave} next={challenge?leave:()=>freshCrossing(n=>n+1)} challenge={!!challenge}
     garden={challenge?undefined:()=>go(book.water?'Market':'Garden')} gardenLabel={wordsFor(l)(book.water?'festival':'garden')}
     actions={localCrossings?record=><CrossingInvite locale={l} record={record} challenge={challenge} play={openCanal}
       invite={challenge?undefined:sent} onInvite={keepLink} onComplete={()=>track('crossing_invite_completed',{game:'scale',mode:'practice'})}/>:undefined}
     onLock={result=>{
      if(challenge)return
      keepLink(undefined)
      set({bridge:{...book,last:result,best:!book.best||result.score>book.best.score?result:book.best}})
      track('crossing_locked',{game:'scale',mode:'endless'})
     }}/>
  }
  if((page==='Garden'||page==='Market')&&save.bridge?.last){
    const book=save.bridge,Stage=page==='Garden'||!book.water?Garden:Market
    return <Stage locale={save.locale} book={book} save={bridge=>{
      set({bridge})
      if(bridge.water&&!book.water)track('garden_watered',{game:'line',mode:'practice'})
      if(bridge.flower&&!book.flower)track('market_opened',{game:'nobody',mode:'practice'})
    }} go={go}/>
  }
  if(page==='PetalWardrobe')return <PetalWardrobe save={save} collection={collection} setCollection={setCollection} initial={petalPreview.current} earned={keepersEarned(save.bridge)}
   equipped={wornKeeper(save)?.id} back={()=>go(petalOrigin.current)} equip={id=>{
     const patch=wearLook(save,id)
     if(!patch)return
     set(patch)
     fx('key-clasp')
   }}/>
  if(page==='Expedition')return <Expedition save={save} book={save.bridge??newBook(save.locale)} go={go} begin={beginRoute} change={bridge=>set({bridge})} arrival={arrival}/>
  if(page==='Verify')return <View style={{flex:1,backgroundColor:navy}}>
    {(!waiting||recovering)&&<>
      <SkyWorld world={save.world} flight={false}/>
      <View style={{...fill,backgroundColor:'#081D3B83'}}/>
    </>}
    <ScrollView contentContainerStyle={{...center,flexGrow:1,padding:wide?6:14}}>
      <View style={{...center,width:'100%',maxWidth:wide?720:356,gap:14,borderRadius:25,paddingHorizontal:14,paddingVertical:wide?8:20,
        flexDirection:wide?'row':'column',
        ...(!waiting||recovering?{backgroundColor:'#0B203EF7',borderWidth:2,borderColor:'#4389A7'}:{})}}>
        <View style={{...center,gap:wide?4:14,flex:wide?1:undefined}}>
        <View style={{...center,width:wide?54:92,height:wide?54:92}}>
          <Pic name="icons/seal" size={wide?54:92}/>
          {retry&&<View style={{position:'absolute'}}><Pic name={gameProps[retry.ticket.id]} size={wide?34:57}/></View>}
        </View>
        {(recovering||!waiting)&&retry&&<View testID={recovering?'recover-finish':undefined} style={{...center,gap:wide?2:9}}>
          <T color="#97DBF6" size={15}>{retry.ticket.mode==='daily'?'Daily':retry.ticket.mode==='endless'?'Endless':retry.ticket.mode==='duel'?'Duel':'War'}</T>
          <T title size={22} color={gold}>{titles[retry.ticket.id]}</T>
          {recovering&&!finishError?.ended&&<T size={wide?15:17} color={white}>Retry to check your last round. Your answers stay the same.</T>}
        </View>}
        {(waiting||!recovering||finishError||!!net.problem)&&<T testID={finishError?.ended?'finish-ended':undefined} title size={wide?17:20} color={white}>
          {waiting?'Checking round':finishError?.message||net.problem||'Connection interrupted'}
        </T>}
        </View>
        {!waiting&&retry&&<View style={{width:wide?172:'100%',gap:7}}>
          {!finishError?.ended&&<CTA label="Retry" size={21} testID="retry-finish" onPress={()=>void transact(()=>settle(retry))}/>}
          <Tap face="blue" testID="finish-later" style={{minHeight:48,...center}} label={recovering?'Later':'Back'} onPress={()=>{net.warn('');quit()}}>
            <T title size={18} color={white}>{recovering?'Later':'Back'}</T>
          </Tap>
        </View>}
      </View>
    </ScrollView>
  </View>
  if((page==='Duels'||page==='Rooms')&&net.user&&!net.hello&&net.connected)return <View style={{...center,flex:1,backgroundColor:navy}}><Pic name="icons/crew" size={120}/><T color={gold} title>Connecting…</T></View>
  if(page==='Rooms'&&owner)return <Rooms key={owner+'/'+(groupCode??'')} owner={owner} {...hub} initial={initial} code={groupCode}/>
  if(page==='Duels'||page==='Rooms')return net.hello&&owner?<Duels key={owner} {...hub} game={initial} net={net} duel={room} code={invite}
    resume={duelFinish?()=>reviewFinish(duelFinish):undefined} select={selectRoom} start={t=>session(t)}/>:<View style={{...center,flex:1,gap:20,backgroundColor:navy}}><T color={white}>Sign in through Save your land</T><CTA label="Save your land" onPress={()=>go('Connect')}/><CTA label="Back" onPress={()=>go('Play')}/></View>
  if(page==='Session'&&ticket)return <FlyInto key={nonce} from={origin.current}><PlaySession key={nonce} ticket={ticket} progress={ticket.duel?count=>{void net.request({op:'duel.progress',duel:ticket.duel!,count}).catch(()=>{})}:undefined} report={ticket.id==='nobody'?(prompt,text)=>{const store=()=>{try{dispute(ticket,prompt,text)}catch{showWarning('blocked')}};if(ticket.key)void net.request({op:'round.report',...disputeDetails(ticket,prompt,text)}).catch(()=>{store();net.warn('Report saved on this device')});else store()}:undefined} exit={quit} complete={r=>{origin.current=undefined;complete(r)}}/></FlyInto>
  if(page==='Results'&&result){
    const {ticket:t,plot}=result
    // Other targeted rounds (links, crew attacks, visits) have no personal
    // plot. A score of 100 can never be beaten under the strict > rule.
    const retry=plot!=null&&!result.captured&&!result.plotBest&&frontierScore(plot,j.preview)<100
    const offer=handover.current
    return <Results {...hub} result={result} train={kind=>{study(kind);go('Instinct')}} friend={offer&&offer.ticket===t&&offer.user===net.user?offer.deal:undefined} unlocked={awardedCollections(result.priorCollections,save)}
      plotAction={plot==null?undefined:retry?'retry':'endless'}
      again={()=>{
        if(retry)return playPlot(plot,t.id)
        if(t.visit)return session(t)
        if(t.archive)return go('Plus')
        launch(t.id,'endless',t.variant,false,t.mode==='endless'?t.difficulty:'easy')
      }} share={()=>go('Share')}/>
  }
  if(page==='Share'&&result)return <Moment title={translate(result.ticket.locale,titles[result.ticket.id])} game={result.ticket.id} score={result.score} day={result.ticket.day} mode={result.ticket.mode} href={shareChallengeLink(result.ticket)} world={save.world} hero={wornKeeper(save)?.art??heroPic(save.role,save.skin)} locale={result.ticket.locale} ui={save.locale} exit={()=>setPage(returnTo)}/>
  if(page==='Round')return <Dive key={nonce} active={!intro}><ScaleView
     onLock={()=>{
       if(intro&&Platform.OS==='web'&&document.activeElement?.matches('[data-testid="drop"]:focus-visible,[data-testid="ruler"]:focus-visible'))tabFocus.current='Map'
     }}
     onAdjust={()=>{finishOpening();if(save.rounds===1&&firstReplay.current)track('second_round_adjusted',{game:'scale',mode:'endless'})}}
     world={save.world} intro={intro} step={round.piece} round={round} finish={finish} exit={()=>go('Map')}/></Dive>
  const openBattle=(n:1|5,opponent?:number,match?:string)=>{
    if(!owner)return
    players(n);resumeMatch({owner,match,opponent});setPage('LiveSiege')
  }
  if(page==='LiveSiege'&&owner&&resume?.owner===owner)return <LiveSiege key={owner} go={go} call={net.call} active={resume.match} size={size} crew={resume.opponent!==undefined} opponent={resume.opponent} locale={save.locale} exit={()=>{go('Siege');void net.bootstrap()}} finish={(res,match)=>{
    markPractice(false);mark(res??'');readBattle({owner,match});go('Siege')
    // Acknowledge only this completed seat. A newer join has its own pointer.
    void net.request({op:'siege.leave',match}).catch(()=>{}).finally(()=>net.bootstrap())
  }}/>
  if(page==='LastVolley')return <LastVolley locale={save.locale} exit={()=>setPage('Siege')}/>
  if(page==='SiegeMatch')return <Siege size={size} seed={siegeSeed} locale={practiceLocale??save.locale} exit={()=>{clearPracticeLocale(undefined);go('Siege')}} finish={res=>{
    clearPracticeLocale(undefined);markPractice(true);mark(res);const w=current(world);update(finishRound(w,local,w.now));go('Siege')
  }}/>
  if(page==='Siege'||page==='LiveSiege')return <View testID="siege-lobby" style={{flex:1,justifyContent:'space-between',backgroundColor:navy,paddingVertical:15}}>
   <View style={{...spread,paddingHorizontal:14}}><Back onPress={()=>go('Crew')}/><T title size={34} color={white}>Siege</T><View style={{width:44}}/></View>
   <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',gap:12,paddingBottom:6}}>
   {net.hello?<Castles height={Math.min(screen.w*.85,screen.h*(liveRealm?.24:.31))}/>:
     <Pic name="siege/battle" size={screen.w} style={{height:Math.min(screen.w*.9,screen.h*(net.hello?.34:.43))}}/>}
   <View style={{gap:9,paddingHorizontal:18}}>
    <T title color={gold} size={23}>{outcome&&(practice||seenBattle?.owner===owner)?({win:'Victory',loss:'Wall fell',draw:'Draw'} as Record<string,string>)[outcome]+(practice?' · +1 scout':''):'Hold the line'}</T>
    {net.hello&&owner&&<>
     <T color={white}>{net.hostedTest?'Local multiplayer':'Online'}</T>
     {review&&<CTA label={activeBattle?'Return to battle':'View battle result'} testID="live-resume" onPress={()=>openBattle(size,undefined,review)}/>}
     {!activeBattle&&<View style={{...row,gap:9}}>{([1,5] as const).map(n=><View style={{flex:1}} key={n}><CTA testID={'live-'+n} label={n+'v'+n} onPress={()=>openBattle(n)}/></View>)}</View>}
     {liveRealm&&!activeBattle&&<CrewBattles realm={liveRealm} locale={save.locale} pick={opponent=>openBattle(5,opponent)}/>}
    </>}
    <Tap testID="siege-volley" hint={volleyRule(save.locale)} face="blue" label={volleyTitle(save.locale)} onPress={()=>setPage('LastVolley')} style={{minHeight:54}}>
     <View style={{...row,gap:10}}><Pic name="siege/heavy" size={32}/><T verbatim title size={19} color={white}>{volleyTitle(save.locale)}</T><T color={gold} title size={20}>›</T></View>
    </Tap>
    <T verbatim size={15} color="#BBD7F2">{volleyRule(save.locale)}</T>
    <T color={white}>{settings.calm?'Untimed practice':'60 seconds'} · Bot opponents</T>
    {([1,5] as const).map(n=><CTA key={n} label={n+'v'+n+' practice'} testID={'siege-'+n} onPress={()=>{players(n);startSiege(seedFor('siege',Date.now()));setPage('SiegeMatch')}}/>)}
   </View>
   </ScrollView>
  </View>
  if(page==='Instinct')return <InstinctStudio nestedBack={nestedBack} locale={directSkill&&/^(bs|en|hr|sr)$/.test(url.get('locale')??'')?url.get('locale') as typeof save.locale:save.locale}
    book={save.instinctPractice} keep={instinctPractice=>set({instinctPractice})}
    history={save.history} initial={skill} seed={skill&&directSkill&&url.has('seed')?Number(url.get('seed'))>>>0:undefined}
    back={()=>{study(undefined);go('Play')}}/>
  if(page==='PrecisionPractice')return <PrecisionPractice keyboard={practiceKeyboard} locale={save.locale} back={()=>go('Play')}/>
  if(page==='StaffTrial')return <StaffTrial locale={save.locale} back={()=>go('Play')}/>
  if(page==='ScaleSequence')return <ScaleSequence seed={extraSeed.current} locale={save.locale} onExit={()=>go('Play')}/>
  if(page==='Cluefall'&&!clues)return <Cluefall book={quizBook} initialDeck="knowledge" seed={extraSeed.current} locale={save.locale} onExit={()=>go('Play')}/>
  if(page==='Cluefall'&&clues)return <Cluefall {...clues} locale={clues.locale??save.locale} onExit={()=>{
    try{window.history.replaceState(null,'',window.location.pathname)}catch{}
    go(save.started||save.bridge?'Map':'Round')
  }}/>
  if(page==='TopGap')return <TopGap seed={gapSeed.current} locale={save.locale} prior={lastPair.current} onExit={()=>go('Play')}/>
  if(page==='NextFlight'){
    const chart=save.atlas.filter(card=>card.id.startsWith('touchdown:'))
    const origin=chart[chart.length-1]?.id.slice('touchdown:'.length)
    return <NextFlight seed={flightSeed.current} origin={origin} locale={save.locale} onExit={()=>go('Play')}/>
  }
  if(page==='LockpickStudy'&&firstLock.current)return <LockpickStudy first={firstLock.current} draw={practiceDecks.opening} onExit={()=>go('Play')}/>
  if(page==='LassoWorkshop')return <LassoWorkshop seed={workshopSeed.current} draw={practiceDecks.workshop} onExit={()=>go('Play')}/>
  if(page==='Discovery')return <Discovery seed={discoverySeed.current} onExit={()=>go('Play')}/>
  if(page==='Play')return <Play {...hub} diving={isDive(freshDive(!net.connected||!net.hello||offlineNow()?undefined:net.hello))} nestedBack={nestedBack} restoreOptions={returnPractice.current?.options&&practiceKeyboard.current} interruption={inPreview?networkBanner:undefined} practice={openPractice} returning={!!returnPractice.current&&!practiceKeyboard.current}
      initialAlt={returnPractice.current?.alt} resume={unconfirmed?()=>reviewFinish(unconfirmed):undefined} live={!!net.hello} friends={id=>{pick(id);go('Rooms')}} status={net.status} initial={initial} launch={(id,mode,v,difficulty)=>launch(id,mode,v,true,difficulty)}/>
  if(page==='Events')return <Events {...hub} play={id=>launch(id,'endless')}/>
  if(page==='Hero'||page==='Pick')return <Hero {...hub} picking={page==='Pick'} distinction={<EventCrest save={save} size={screen.w<370?46:64}/>}/>
  if(page==='Treasure')return <Treasure {...hub} firstRole={firstChest.current} play={id=>launch(id,'endless',undefined,true)}/>
  if(page==='Postcard'||page==='Visit'&&island){
   const guest=page==='Visit'
   const card:IslandCard=guest?island!:{
    crew:world.players[local].crew,world:save.world,role:save.role,skin:save.skin,landmark:save.landmark,
    held:heldTiles(save.stats.scale?.best??0,j.preview),locale:save.locale,game:initial,seed:0
   }
   return <Visit key={guest?'guest-'+card.seed:'owner'} card={card} {...hub} guest={guest}
    back={()=>go(guest?save.started?'Map':'Round':'Hero')}
    play={()=>{marker.current=undefined;session(islandChallenge(card,save.locale))}}
    renderIsland={(side,middle)=>{
     const plots=islandPlots(card.world,w,middle,side,0,{},-1,card.crew,card.landmark)
     const tiles=plots.map(tile=>({...tile,owner:card.held&(1<<tile.id)?card.crew:undefined}))
     // The visitor's personal bridge and outfit never describe the host.
     const look={...save,bridge:undefined,ridgeOutfit:undefined,stationOutfit:undefined,realmOutfit:undefined,role:card.role,skin:card.skin}
     return <Island tiles={tiles} side={side} badges={false}>
      {card.skin===17&&<FlightOnMap side={side} base={tiles[8]} target={tiles[7]}/>}
      {(card.world?[0,10,11]:[0]).map(id=><Terrace key={id} traveller={look} tile={tiles[id]} side={side}/>)}
     </Island>
    }}/>
  }
  if(page==='Ranks'||page==='Atlas')return <Collections {...hub} ranks={page==='Ranks'} returnTo={page==='Atlas'?atlasReturn:'Hero'}/>
  if(page==='Settings'||page==='Manage'||page==='Connect')return <Settings key={page} {...hub} forgetRounds={clearPendingFinishes} accountId={net.hostedTest?undefined:net.user} initialAccount={page==='Connect'} manage={page==='Manage'}
    patchSettings={patch=>{
     if(patch.score!==undefined)musicSwitchOff.current=settings.score&&!patch.score
     const change=(v:Journey)=>{
       const settings={...v.save.settings,...patch}
       if(settings.calm)settings.alerts=false
       return {...v,save:{...v.save,settings}}
     }
     const result=editJourney(change)
     if(!result.ok){showWarning(result.issue);saveJourney(change)}
    }} device={()=>{
    // Cloud actions start from the journey this tab shows, never from
    // whatever another tab has stored since.
    const now=slot.reviewed(latestJourney.current)
    return now.ok?now:{ok:false as const,message:saveNotices[now.issue]}
  }} restore={copy=>{
    // A restore changes campaign progress. It cannot import a finish key
    // or discard an unresolved confirmation on this device.
    const shown=latestJourney.current
    const stored=slot.replace(shown,currentState=>({...restoreBackup(putWorld(copy,current(worldOf(copy))),currentState.save.owned),
      unconfirmed:currentState.unconfirmed,lastSettlement:currentState.lastSettlement}))
    // Nothing is applied and the screen stays open unless the device kept it.
    if(!stored.ok){showWarning(stored.issue);return saveNotices[stored.issue]}
    comparisonSource.current=undefined;lastPair.current=undefined;handover.current=undefined
    // When a signed-in restore beats the first inventory refresh, retain
    // only a preference. The matching account still has to verify it.
    priorChoice.current=net.user&&!net.hostedTest&&!verifiedAt.current?copy.save:undefined
    latestJourney.current=stored.value
    // An inventory refresh queued behind this render keeps its verified rights.
    saveJourney(v=>v===shown?stored.value:{...stored.value,save:mirrorRights(stored.value.save,v.save.owned)})
    go('Map')
  }} back={()=>go(back)}/>
  if(page==='Gifts')return <Gifts key={giftCode} {...hub} code={giftCode}/>
  if(page==='Monthly')return <Monthly {...hub} claim={net.user&&!net.hostedTest?async(month:number)=>{
    const seq=++inventoryRequest.current
    const ids=await claimMonthly(net.user!,month)
    if(seq!==inventoryRequest.current)throw Error('Account changed')
    verifiedAt.current=Date.now()
    saveJourney(v=>({...v,save:mirrorRights(v.save,ids)}))
    return ids
  }:undefined}/>
  if(page==='Plus')return <Plus {...hub} lastReplay={replayOwner.current===net.user&&result?.ticket.archive&&result.ticket.day?{game:result.ticket.id,day:result.ticket.day,score:result.score,ms:result.elapsedMs}:undefined} archive={(id,day)=>{
    const t=archiveRound(save,id,day,Date.now(),net.hello?net.hello.scaleSchedule:localScaleSchedule,net.hello?.dailySchedule,net.hello?net.hello.editionSchedule:localSchedule)
    if(t&&games[id])session(t)
  }}/>
  if(page==='Pass')return <Season {...hub} world={seasonBoard??world} player={local} sharedCrew={seasonBoard?.players[local].crew}/>
  if(page==='Checkout'&&checkoutItem){
    const item=products.find(p=>p.id===checkoutItem)!
    return <View style={{flex:1,backgroundColor:navy}} testID="shop-auth">
      <View style={{...row,paddingHorizontal:10,paddingVertical:8,gap:8}}>
        <Back onPress={()=>go('Shop/'+checkoutItem)}/>
        <T title size={22} style={{flex:1}} color={white}>{item.title}</T>
        <View style={{width:44}}/>
      </View>
      <ScrollView contentContainerStyle={{gap:14,paddingBottom:24}} keyboardShouldPersistTaps="handled">
        <StoreStage p={item} save={save} compare={false} month={new Date().getUTCMonth()}/>
        <View style={{paddingHorizontal:20,gap:14}}>
        <Account save={save} connecting/>
        <Tap face="slate" label="Back to shop" style={center} onPress={()=>go('Shop/'+checkoutItem)}><T title color={gold}>Back to shop</T></Tap>
        </View>
      </ScrollView>
    </View>
  }
  if(page==='Dominion'){
   const owned=hasDominion(save.owned),partial=!owned&&dominionParts.some(id=>save.owned.includes(id))
   const rates=quote&&quote.owner===net.user&&!partial&&!owned?quote:{}
   return <Dominion {...hub} initial={pair} bundle={{...rates,owned,partial,signed:!!net.user&&!net.hostedTest}}
    preview={(role,capital)=>{setPair({role,capital});go('Try/dominion')}}/>
  }
  if(page.startsWith('Try/')){
   const product=page.split('/')[1]
   if(product==='dominion'&&pair)return <Fitting pair={pair} product={product} state={j} close={()=>go('Dominion')}/>
   return <Fitting product={product} state={j} close={()=>go('Shop/'+product)}/>
  }
  if(page==='Shop'||page.startsWith('Shop/'))return <Store key={net.user} accountId={net.hostedTest?undefined:net.user} {...hub}
    connect={connectShop} preview={id=>go('Try/'+id)}
    close={leaveShop} verified={ids=>{
    inventoryRequest.current++;verifiedAt.current=Date.now();priorChoice.current=undefined
    saveJourney(v=>({...v,save:mirrorRights(v.save,ids)}))
  }} focus={page.split('/')[1]}/>
  if(page==='Crew'||page==='Capital')return <Crew key={page} {...hub} reserves={j.reserves} soloBoard={j.solo} looks={liveRealm?.looks} captures={liveRealm?.captures} state={liveRealm?.world??world} online={net.hello?{
    active:!!liveRealm,joined:!!net.realm,localTest:net.hostedTest,enter:startShared,exit:()=>{selectMap(false);go('War')},
    fair:liveRealm?.fair&&owner?{scope:liveRealm.realm+'-'+owner+'-'+liveRealm.world.start,view:liveRealm.fair,apply:async offer=>{
      if(lock.current)return 'blocked'
      lock.current=true
      try{
        if(!offer){
          const current=await net.refresh()
          return current?.fair?'ok':'uncertain'
        }
        const fresh=await net.request({op:'war.light',realm:liveRealm.realm,owner,as:local,...offer})
        net.update(fresh)
        if(fresh.fair?.lit)fx('hex-flips')
        return fresh.fair?.lit?'ok':'blocked'
      }catch(e){
        if(e instanceof RuleError&&e.current?.realm===liveRealm.realm){
          net.update(e.current)
          return 'blocked'
        }
        // The server may already have accepted a write. Read it back before
        // offering to spend again. A second check never submits a light.
        try{
          const fresh=await net.refresh()
          if(fresh?.fair?.lit)return 'ok'
        }catch{}
        return 'uncertain'
      }finally{lock.current=false}
    }}:undefined,
    construct:(building,region,denied)=>void transact(async()=>{
      try{
        net.update(await net.request({op:'war.build',as:local,building,region}))
        fx('hex-flips')
      }catch(e){
        if(!(e instanceof RuleError)||e.fault!=='rule'&&e.fault!=='conflict')throw e
        const fresh=e.current??await net.refresh()
        if(!fresh||fresh.realm!==liveRealm?.realm)return
        if(e.current)net.update(fresh)
        const team=fresh.world.crews[fresh.me.crew]
        denied(team.buildings.includes(building)?'Your crew already built this.':
          team.buildings.length>=3?'All slots full':e.message==='Insufficient gold'?'Not enough crew gold.':'The world changed. Try again.')
      }
    }),
    chat:code=>void transact(async()=>net.update(await net.request({op:'war.chat',as:local,code})))
  }:undefined} capital={page==='Capital'} join={join} update={update}/>
  if(page==='Miss')return <View style={{flex:1,backgroundColor:navy,padding:18}}>
    <View style={spread}><Back onPress={()=>go('Map')}/><T title size={28} color={white}>A whisker off</T><View style={{width:44}}/></View>
    <View style={{...center,flex:1,gap:14}}>
      <Pic name="scale/cat" size={220}/><Tally end={score??0} quiet/><T color={white}>Pip is 30 cm tall. Beat 42 to claim the grove.</T>
    </View>
    <CTA label="Retry" testID="retry" onPress={()=>start(0)}/>
  </View>
  const props={state:liveRealm?.world??world,go,status:inTitle?networkBanner:undefined,world:save.world,setWorld:(id:number)=>set({world:id}),skin:save.landmark}
  if(j.territory)return <Territory founder={save.skin===17} key={liveRealm?.realm??'local'} {...props} unfinished={liveRealm?net.hello?.war:undefined} liveScout={liveRealm?id=>void transact(async()=>{
     net.update(await net.request({op:'war.scout',hex:id,as:local}));fx('cloud-clears')
  }):undefined} update={update} share={notice&&result?()=>go('Share'):undefined} start={battle} victory={replay} highlight={target} preference={preference} notice={notice}/>
  return <FirstMap {...props} allScores={allScores} toggleScores={toggleScores} traveller={save} selection={selectedPlot} choose={choosePlot} best={save.started?(save.stats.scale?.best??0):0} score={score} replay={replay} start={()=>start(round.piece===0?1:0)} preview={j.preview}
    play={playPlot}/>
 }
 const scroller=useRef<React.ComponentRef<typeof View>>(null)
 // A dealt round can continue during a lost heartbeat. Its clock and
 // controls stay exposed. Verify handles any unfinished submission.
 const deferInterruption=net.problem==='Connection interrupted'&&(
   page==='Session'||page==='Cluefall'||page==='ScaleSequence'||page==='LastVolley'||page==='Discovery'||page==='NextFlight'||page==='TopGap'||page==='LassoWorkshop'||page==='LockpickStudy'||page==='StaffTrial'||page==='Instinct'||page==='PrecisionPractice'||
   page==='Round'||page==='RouteRound'||page==='Survey'&&!challenge||page==='Garden'||page==='Market')

 // Keep the gauges, map selection, arrows and main action exposed while a
 // stale connection is announced. Dismiss or reconnect to see the title.
 const inTitle=page==='Map'&&net.problem==='Connection interrupted'
 const inPreview=page==='Play'&&net.problem==='Connection interrupted'
 // On secondary screens the alert otherwise sits on top of Back, Settings,
 // Saved and the first row of choices. Keep the network state on the rim
 // of Back, even after dismissing its full announcement on Map or Play.
 const signal=net.automatic&&(['Hero','Pick','Crew','Capital','Settings','Connect','Manage','PetalWardrobe',
   'Treasure','Pass','Events','Shop','Results','Expedition','Atlas','Ranks','Duels','Gifts','Monthly','Plus',
   'Rooms','Visit','Postcard','Share','Siege','SiegeMatch','LiveSiege','Miss','Checkout'].includes(page)
   ||page.startsWith('Shop/')||page==='Play'&&!inPreview)
 const networkBanner=net.problem!==''&&page!=='Verify'&&!deferInterruption?
   <Tap testID="network-notice" verbatim label={translate(save.locale,net.problem)+' · '+translate(save.locale,'Dismiss')}
     onPress={net.dismiss} style={{...center,backgroundColor:navy,borderColor:gold,borderWidth:1,borderRadius:12,
       ...(inTitle?{flex:1,paddingHorizontal:5}:inPreview?{paddingHorizontal:6,minHeight:44,maxWidth:'100%'}:{position:'absolute',top:8,alignSelf:'center',padding:12})}}>
     <View accessibilityLiveRegion="polite"><T verbatim size={inTitle||inPreview?15:17} color={gold}>{translate(save.locale,net.problem)}  ×</T></View>
   </Tap>:undefined
 useEffect(()=>releaseIslandTextures,[])
 useLayoutEffect(()=>{
   if(Platform.OS==='web'&&scroller.current)(scroller.current as unknown as HTMLElement).scrollTop=0
 },[page,nonce,h])
 return <Screen.Provider value={{...screen,w,h,dockPosition,connectionHint:signal?translate(save.locale,'Connection interrupted'):undefined,navigationLocale:save.locale,locale:page==='Cluefall'?clues?.locale??save.locale:page==='LastVolley'||page==='SiegeMatch'||page==='LiveSiege'||page==='Share'||(page==='Session'&&ticket?.id!=='scale')?undefined:page==='Session'?ticket?.locale:save.locale,tap:fx,calm:settings.calm,large:settings.large||screen.large,reduced}}>
  {width>w+24&&<WideSky world={save.world} width={width} height={screen.h} board={w}/>}
  <View ref={scroller} testID="playfield" style={{width:w,alignSelf:'center',height:screen.h,overflow:h>screen.h?'scroll':'hidden',backgroundColor:ink}}>
  <View style={{height:h,overflow:'hidden'}}>{view()}
   {waiting&&page!=='Verify'&&<View style={{...fill,...center,backgroundColor:'#03122740'}}><T color={white} title>Connecting…</T></View>}
   {!signal&&!inTitle&&!inPreview&&networkBanner}
   {page==='Map'&&!liveRealm&&whileAway!=null&&<Recent w={world} since={whileAway} close={()=>since(undefined)} choose={id=>{since(undefined);go('War');battle(id,'attack')}}/>}
   {warning&&<Tap testID="storage-warning" label={translate(save.locale,saveNotices[warning])+' · '+translate(save.locale,'Dismiss')} quiet onPress={()=>showWarning(undefined)}
    style={{justifyContent:'center',position:'absolute',top:6,left:8,right:8,backgroundColor:ink,padding:10,borderColor:gold,borderWidth:1.5,borderRadius:13}}>
    <View style={{...row,gap:8}}>
     <T verbatim color={white} size={16} style={{flexShrink:1}}>{translate(save.locale,saveNotices[warning])}</T>
     <T verbatim color={gold} title size={21}>×</T>
    </View>
   </Tap>}
  </View></View>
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
 const keeper=wornKeeper(traveller)
 const idle=!keeper&&!calm&&!reduced&&traveller.skin===0&&(traveller.role==='knight'||traveller.role==='mage')
 const t=useTimeline(1067,idle,true,24)
 return idle?<Frame name={'realm/heroes/'+traveller.role+'-idle'} index={Math.min(11,Math.floor(t*12))} size={width}/>:<Character custom={keeper?.art} role={traveller.role} skin={traveller.skin} width={width}/>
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
function islandPlots(world:number,mapWidth:number,middle:number,side:number,best:number,preview:Record<number,number>,selection:number,crew:number,skin?:string){
 const terraces:Record<number,number>=world?{0:0,2:2,3:3,10:1,11:0,12:2}:{0:0}
 const rows=[[2],[6,3],[1,7,4],[5,2],[0,3,6],[4,7],[1]],tiles:Plot[]=[]
 for (const [r,arr] of rows.entries())for(const [c,land] of arr.entries()){
   const id=tiles.length,home=id===7
   const x=mapWidth*.5+(c-(arr.length-1)/2)*side*.887,y=middle+(r-3)*side*.412
   tiles.push({id,x,y,land,name:titles[ids[land]],reach:!id?side*.38:0,plain:terraces[id]===undefined?undefined:world*4+terraces[id],skin:id===8?skin:undefined,score:home?Math.max(best,42):frontierScore(id,preview),
    variant:world>0?realms[world].page:[1,0,0,0,2,1,0,0,0,2,2,2,0,1][id],active:id===selection,owner:home&&best>42||id===8||preview[id]>goals[id]?crew:undefined,capital:id===8,
    lift:0,flip:1})
 }
 return tiles
}
// A fitting is a read-only view of the same realm, plots, role and landmark.
function Fitting({state,product,close,pair}:{state:Journey,product:string,close:()=>void,pair?:{role:Save['role'],capital:'sun'|'moon'}}){
 const {w,h,large}=useScreen()
 const {save,preview}=state
 const [trying,wear]=useState(true)
 const [pose,again]=useState(0)
 const item=products.find(p=>p.id===product)
 const role=trying&&(pair?.role||item?.hero)||save.role
 const skin=trying&&(item?.hero||pair)?4:trying&&product==='starter'?17:save.skin
 const capital=trying&&pair?pair.capital:trying&&product.startsWith('capital-')?product.slice(8):save.landmark
 const crew=worldOf(state).players[local].crew
 const look={...save,role,skin,landmark:capital}
 const size=Math.min(w*.42,h*.192),small=h<700
 const side=Math.min(w*.336,(h-198-size-(large?25:0))/3.49)
 const middle=85+side*1.76
 const tiles=islandPlots(save.world,w,middle,side,save.stats.scale?.best??0,preview,-1,crew,capital)
 useEffect(()=>{track('try_on_completed',{product})},[product])
 return <View style={{flex:1,backgroundColor:navy}} testID="fitting">
   <SkyWorld world={save.world}/>
   <View pointerEvents="none" style={fill}>
    <Island tiles={tiles} side={side} badges={false}>
      {skin===17&&<FlightOnMap key={'effect-'+pose} side={side} base={tiles[8]} target={tiles[7]}/>}
      {(save.world?[0,10,11]:[0]).map(id=><Terrace key={id} traveller={look} tile={tiles[id]} side={side}/>)}
    </Island>
   </View>
   <View style={{...row,paddingHorizontal:9,paddingVertical:7,backgroundColor:'#0A1B36ED'}}>
     <Back onPress={close}/><View style={{flex:1}} accessibilityLiveRegion="polite">
       <T title size={small?21:25} color={white}>{trying?item?.title:'Your look'}</T>
       <T size={15} color={gold}>{realms[save.world].name}</T>
     </View><View style={{width:44}}/>
   </View>
   <View style={{marginTop:'auto',paddingHorizontal:16,paddingBottom:small?10:20,gap:small?8:13}}>
     <Tap quiet label="Celebrate" testID="try-cheer" style={{...center,alignSelf:'center'}} onPress={()=>{again(n=>n+1);fx('good-hit')}}>
       <Character portrait custom={wornKeeper(look)?.art} key={product+skin+pose} role={role} skin={skin} width={size} cheer/>
     </Tap>
     <View style={{...row,padding:3,borderRadius:18,backgroundColor:navy,borderWidth:1.5,borderColor:'#7CABC5'}}>
       {[false,true].map(on=><Tap key={String(on)} label={on?'Try it on':'Your look'} testID={on?'fitting-after':'fitting-before'}
         onPress={()=>wear(on)} selected={trying===on} face={trying===on?'gold':'blue'} style={{flex:1,...center}}>
        <T title color={trying===on?ink:white} size={17}>{on?'Try it on':'Your look'}</T>
       </Tap>)}
     </View>
     <CTA testID="fitting-done" size={21} label={pair?'Celestial Dominion':'Back to shop'} onPress={close}/>
   </View>
 </View>
}
function FirstMap({status,allScores,toggleScores,best,replay,score,start,go,state,world,setWorld,preview,play,skin,traveller,selection,choose}:{status?:React.ReactNode,allScores:boolean,toggleScores:(enabled:boolean)=>void,traveller:Save,state:World,world:number,setWorld:(n:number)=>void,skin?:string,preview:Record<number,number>,play:(n:number,id:GameId,from:Focus)=>void,best:number,replay:boolean,score:number|null,start:()=>void,go:(v:string)=>void,selection:number,choose:(n:number)=>void}){
 const {w,h,large,reduced}=useScreen(),t=useTimeline(1150,replay),phase=t*1150
 const me=state.players[local],team=state.crews[me.crew]
 const captured=useRef(selection).current
 const {split,mapWidth,terrainHeight,side}=personalLayout(w,h,large)
 const narrowActions=split&&w-mapWidth<388
 const base=useMemo(()=>islandPlots(world,mapWidth,terrainHeight*.5-(split?-3:h<800?19:5),side,best,preview,selection,me.crew,skin),[world,mapWidth,h,side,best,preview,selection,me.crew,skin,split])
 const tiles=base.slice()
 const tip=useMemo(()=>plotSuggestion(traveller,base)??pairSuggestion(traveller,base),[base,traveller.started,traveller.stats,traveller.locale])
 if(tip)tiles[tip.id]={...tiles[tip.id],suggestion:tip.hint}
 const words=wordsFor(traveller.locale)
 const project=world===1&&!!traveller.bridge
 const bloom=React.useMemo(()=>world===1?grove(traveller):undefined,[world,traveller])
 const badgeSize=Math.max(17,Math.min(34,side*.275))
 const bank=bankOf(traveller.bridge?.water)
 if(project)tiles[7]={...tiles[7],name:words('bridge')}
 // Attach the water, timber or metal accent to a known plot. The personal
 // map has no free camera. Its short arrival zoom ends before the first sound.
 const groveOwned=tiles[7].owner===me.crew
 const anchor=tiles[groveOwned?7:8]
 const established=groveOwned||project||tiles.some(p=>p.id!==8&&p.owner===me.crew)
 useLayoutEffect(()=>{
   landmarkView(world,2*anchor.x/mapWidth-1,2*anchor.y/terrainHeight-1,1,established)
 },[world,anchor.x,anchor.y,mapWidth,terrainHeight,established])
 const offer=world===1&&!project&&score!=null
 const guide=bridgeGuide(traveller,offer?'survey':'hub')
 const actionWidth=(split?w-mapWidth:w)-12
 const icons=actionWidth<(large?480:424)||offer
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
   if(n===7&&project)go('Expedition')
   else if(n===7)start()
   else play(n,id,focusFor(tiles[n],side))
 }
 const details=atHome?(score==null?'Best '+best:replay?'Grove captured  ·  '+score:'Score '+score):preview[selection]>goals[selection]?'Best '+preview[selection]:'Beat '+tiles[selection].score
 return <View style={{flex:1}} testID="map"><Compass panel={split?w-mapWidth:undefined} name={realms[world].name} sky={<SkyWorld world={world} flight={!split}/>}
  heading={<WorldTitle world={world} set={setWorld} status={status}/>} phase="noon" tiles={tiles} size={side} banners={me.banners} scouts={me.scouts} coins={team.gold}
  land={atHome&&project?words('bridge'):titles[game]} score={tiles[selection].score??best} details={atHome&&project?built(traveller.bridge)+'/3':tip?.id===selection?tip.details:details} primary={atHome&&project?guide.label:atHome?'Play again':'Play '+titles[game]} start={()=>pick(selection)} go={go}
  select={p=>{choose(p.id);fx('key-plot')}}
  content={<View style={{...fill,bottom:split?48:0}}>
   <Island tiles={tiles} allScores={allScores}
     viewport={(board,notice)=><>
       <View pointerEvents="box-none" style={{...fill,transform:replay&&!reduced?[{translateX:(w/2-tiles[captured].x)*(zoom-1)},{translateY:(terrainHeight/2-tiles[captured].y)*(zoom-1)},{scale:zoom}]:[]}}>{board}</View>
       {notice&&<View pointerEvents="box-none" style={{position:'absolute',left:0,top:0,width:mapWidth,height:terrainHeight,...center}}>{notice}</View>}
     </>} grovePhase={world===1&&!project&&!bloom?(replay&&captured===7?phase:1150):undefined} side={side} select={p=>{if(selection===p.id)pick(p.id);else{choose(p.id);fx('key-plot')}}}>
    {traveller.skin===17&&<FlightOnMap side={side} base={tiles[8]} target={replay&&(reduced||phase>395)?tiles[captured]:undefined}/>}
    {project&&<View testID="map-crossing" pointerEvents="none" style={{position:'absolute',left:tiles[7].x-side*.426,top:tiles[7].y-side*.486-(tiles[7].lift??0)}}>
     <PetalStage width={side*.852} progress={built(traveller.bridge)} compact finish={traveller.bridge!.finish}/>
     {!!traveller.bridge?.water&&<MarketGift bank={bank} item={traveller.bridge.flower??'lotus'} size={side*.852}/>}
    </View>}
    {bloom&&<View pointerEvents="none" testID="map-blossom" style={{position:'absolute',
      left:tiles[7].x-badgeSize/2+(project?(bank==='east'?-.245:.245)*side:0),
      top:tiles[7].y-(tiles[7].lift??0)-side*.236-badgeSize/2}}>
      <GroveBadge size={badgeSize} petals={bloom.petals}/>
    </View>}
    {(world?[0,10,11]:[0]).map(id=><Terrace key={id} traveller={traveller} tile={tiles[id]} side={side}/>)}
   </Island>
  </View>}>
  <View pointerEvents="box-none" style={{...row,alignSelf:'center',maxWidth:actionWidth,gap:narrowActions||w<360?5:9}}>
   <View pointerEvents="none" style={{...fill,top:2,bottom:2,borderRadius:20,backgroundColor:'#102746F7',boxShadow:'0 3px 6px #08193025'}}/>
   <MapScores allScores={allScores} toggleScores={toggleScores} compact={icons} suggested={!!tip}/>
   {!project&&<Tap feedback="launch" testID="first-lock" label="Lockpick" onPress={()=>pick(13)} style={center}>
     <View style={{...row,paddingHorizontal:icons?8:10,gap:5}}>
      <VaultMark size={26}/>
      {!icons&&<T color={white} title size={16}>Lockpick</T>}
     </View>
   </Tap>}
   {offer&&<Tap testID="map-canal" label={words('pipBridge')} verbatim hint={guide.label} onPress={()=>{
     track('crossing_chosen',{game:'scale',mode:'practice'});go('Survey')
   }} style={{...center,paddingHorizontal:icons?6:11}}>
     <View pointerEvents="none" style={{...fill,left:icons?-4:-8,right:icons?-4:-8,top:-5,bottom:-5,backgroundColor:'#214A60',borderRadius:17}}/>
     <View style={{...row,gap:3}}>
      {(split?w-mapWidth:w)>390&&<PetalStage width={36} compact finish="jade" progress={3}/>}
      <T color="#A4FFEE" title verbatim size={narrowActions||w<360?15:16}>{words('pipBridge')}</T>
     </View>
   </Tap>}
   {score==null&&world===1&&<Tap testID="map-expedition" verbatim label={(project?words('bridge')+' '+built(traveller.bridge)+'/3':words('title'))+' · '+guide.label} onPress={()=>go('Expedition')} style={{...center,paddingHorizontal:10}}>
    <View pointerEvents="none" style={{...fill,left:-7,right:-7,top:-6,bottom:-6,backgroundColor:'#214A60',borderRadius:17}}/>
    <T verbatim title color="#DDF9FF" size={15}>{project&&!atHome?guide.compact:words('bridge')+(project?' '+built(traveller.bridge)+'/3':'')}</T></Tap>}
   {score!=null&&<Tap label="Share" testID="share-win" onPress={()=>go('Share')} style={center}>
     <View style={{...row,paddingHorizontal:icons?9:10,gap:5}}>
      <IslandMark name="share"/>
      {!icons&&<T color={white} size={15}>Share</T>}
     </View>
    </Tap>}
   <Tap testID="war-map" label="War map" style={{...center,alignSelf:'center'}} onPress={()=>go('War')}>
    <View style={{...row,paddingHorizontal:10,gap:4}}>
     <IslandMark name="war"/>{!icons&&<T title color={white} size={16}>War map</T>}
    </View>
   </Tap></View>
  </Compass></View>
}
