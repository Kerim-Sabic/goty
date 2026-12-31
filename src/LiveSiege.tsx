import React, { useEffect, useRef, useState } from 'react'
import { AppState, Modal, ScrollView, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import type { Ask, Call, Fault, Realm, Match, Reply } from '../server/contract.ts'
import type { Locale } from '../packages/game-core/common.ts'
import type { SiegeMove, SiegeOutcome } from '../packages/game-core/siege.ts'
import type { PublicLook } from '../packages/game-core/publicLook.ts'
import { Siege } from './Siege'
import { Frame, useTimeline } from './Motion'
import { Clock, navy } from './Chrome'
import { Screen, Pic, T, Tap, CTA, ArrowFace, center, row, spread, fill, useScreen, white, gold } from './ui'
import { liveCopy, type LiveLabel } from './liveSiegeCopy'
import { Face, Seat, lookText, useLookSheet } from './PublicLook'
import { translate } from './words'
import { siegePairs } from '../packages/game-core/world'
import { crewNames } from './campaign'
import { crewColors, symbols } from './Island'

export type LiveSiegeProps = {
  call: Call
  locale: Locale
  size: 1 | 5
  active?: string
  crew?: boolean
  opponent?: number
  /** Opens a page of the app. With it, an outfit seen after a battle leads to its shop page. */
  go?: (page: string) => void
  exit: () => void
  finish: (result: SiegeOutcome, match: string) => void
}

type Phase = 'idle' | 'joining' | 'lobby' | 'battle' | 'reconnect' | 'network' | 'error' | 'leaving'
type Lobby = {
  phase: Phase
  match?: Match
  recap?: SiegeOutcome
  notice?: LiveLabel
  seconds?: number
  busy?: boolean
}
type Command = Extract<Ask, { op: 'siege.join' | 'siege.move' | 'siege.leave' | 'siege.state' | 'hello' }>
const refusal: Partial<Record<Fault, LiveLabel>> = {
  auth: 'auth', no_realm: 'realm', match: 'expired', expired: 'expired', busy: 'busy',
}

// One scheduler per mount. A write preempts an in-flight poll. A late read,
// expired request, old mount or previous trip to the background can't roll us back.
function session(host: () => LiveSiegeProps, publish: (state: Lobby) => void) {
  let id = host().active || undefined
  let lobby: Lobby = { phase: id ? 'reconnect' : 'idle' }
  let timer: ReturnType<typeof setTimeout> | undefined
  let serial = 0, failures = 0, clock = -Infinity, mutedThrough = 0, noticeUntil = 0
  let disposed = false, paused = false, needsLookup = false, resuming = !!id
  function update(next: Lobby) {
    lobby = next
    if (!disposed) publish(next)
  }
  function stop() {
    disposed = true
    clearTimeout(timer)
    serial++
  }
  function close() {
    if (disposed) return
    stop()
    host().exit()
  }
  function schedule(delay: number) {
    clearTimeout(timer)
    if (!disposed && !paused) timer = setTimeout(read, delay)
  }
  function read() {
    if (paused || disposed || lobby.busy) return
    if (id) void request({ op: 'siege.state', match: id })
    else if (needsLookup) void request({ op: 'hello' })
  }
  function recover() {
    resuming = true
    failures++
    update({ phase: 'network', match: lobby.match, notice: 'offline' })
    schedule(Math.min(6000, 700 * 2 ** Math.min(4, failures - 1)))
  }
  function accept(match: Match, now: number, responseMs: number, notice?: LiveLabel) {
    const previous = lobby.match
    if (!match.id || (id && id !== match.id) || !match.state.players[match.seat] ||
        match.state.size !== match.size || !Number.isFinite(now)) {
      update({ phase: 'error', notice: 'expired' })
      return
    }
    if (previous && (match.v < previous.v ||
        (match.v === previous.v && (match.state.at < previous.state.at ||
          (match.state.at === previous.state.at && now < clock))) ||
        (previous.status === 'live' && match.status === 'lobby'))) {
      update({ ...lobby, busy: false })
      schedule(350)
      return
    }
    id = match.id
    needsLookup = false
    failures = 0
    clock = now
    if (match.status === 'done' && (!match.outcome || !match.state.ended)) {
      update({ phase: 'error', notice: 'expired' })
      return
    }
    const state = match.state
    // At resume, scores include every historical hit. Do not fly those
    // projectiles again, vibrate, or restore their damage for animation.
    if (!previous || resuming) mutedThrough = state.events.at(-1)?.id ?? 0
    resuming = false
    if (notice) noticeUntil = performance.now() + 1500
    else if (performance.now() < noticeUntil && lobby.phase !== 'network') notice = lobby.notice
    const travel = Math.min(250, Math.round(responseMs / 2))
    const until = match.startAt === null ? 0 : match.startAt - now
    const waiting = match.status === 'lobby' || (match.status === 'live' && until > 0)
    const seconds = until > 0 ? Math.max(1, Math.ceil((until - travel) / 1000)) : undefined
    const snapshot = { ...match, state: { ...state, events: state.events.filter(e => e.id > mutedThrough) } }
    // A result opened from the lobby can go straight to its two line-ups.
    // Live players still see the final volley and the falling wall.
    const recap = !previous && match.status === 'done' && match.looks ? match.outcome ?? undefined : undefined
    update({ phase: waiting ? 'lobby' : 'battle', match: snapshot, seconds, notice, recap })
    if (match.status !== 'done') {
      const interval = Math.max(100, 500 - responseMs)
      schedule(until > 0 ? Math.min(interval, Math.max(40, until - travel)) : interval)
    }
  }

  async function request(cmd: Command) {
    if (disposed || paused) return
    clearTimeout(timer)
    const token = ++serial
    const sent = performance.now()
    const op = cmd.op
    // Call has no abort signal. Bound the UI wait and ignore the old promise.
    timer = setTimeout(() => {
      if (token !== serial) return
      serial++
      recover()
    }, 4800)
    try {
      const reply: Reply<{ match?: Match; accepted?: boolean; siege?: string | null }> = await host().call(cmd)
      if (token !== serial) return
      clearTimeout(timer)
      if (!reply.ok) {
        if (op === 'siege.leave' && reply.error === 'match') return close()
        if (reply.error === 'server' || reply.error === 'conflict') return recover()
        if (reply.error === 'wait' && id) {
          update({ ...lobby, busy: false, notice: 'checking' })
          schedule(350)
          return
        }
        if (id && !refusal[reply.error] && (op === 'siege.move' || op === 'siege.leave' || op === 'siege.join')) {
          noticeUntil = performance.now() + 2200
          update({ ...lobby, phase: op === 'siege.leave' ? 'network' : lobby.phase, busy: false,
            notice: op === 'siege.move' ? 'rejected' : op === 'siege.join' ? 'unavailable' : 'leaveError' })
          schedule(150)
          return
        }
        const occupied = reply.reason === 'Crew seats full' || reply.reason === 'Crew match underway'
        update({ phase: 'error', notice: occupied ? 'occupied' :
          refusal[reply.error] ?? (host().crew && reply.error === 'rule' ? 'crewRule' : 'refused') })
        return
      }
      if (op === 'siege.leave') return close()
      if (op === 'hello') {
        needsLookup = false
        id = reply.siege ?? undefined
        update({ phase: id ? 'reconnect' : 'idle' })
        if (id) read()
        return
      }
      if (!reply.match) return recover()
      accept(reply.match, reply.now, performance.now() - sent, reply.accepted === false ? 'rejected' : undefined)
    } catch {
      if (token === serial) recover()
    }
  }
  return {
    start() {
      update(lobby)
      if (AppState.currentState !== 'background') read()
      else paused = true
    },
    stop, close,
    join(bots: boolean) {
      if (paused || disposed || lobby.busy || (lobby.phase !== 'idle' && lobby.phase !== 'lobby')) return
      const { crew, size, opponent } = host()
      needsLookup = !id
      update({ ...lobby, busy: true, phase: id ? 'lobby' : 'joining' })
      void request({ op: 'siege.join', size: lobby.match?.size ?? (crew ? 5 : size), bots,
        crew: lobby.match ? !!lobby.match.crews : !!crew, opponent })
    },
    leave(confirmLive: () => void) {
      if (disposed || paused || lobby.busy) return
      if (lobby.match?.status === 'live') return confirmLive()
      if (!id || lobby.match?.status !== 'lobby') return close()
      update({ phase: 'leaving', busy: true, match: lobby.match })
      void request({ op: 'siege.leave', match: id })
    },
    send(move: SiegeMove) {
      const match = lobby.match
      if (!match || disposed || paused || lobby.busy || lobby.phase !== 'battle' ||
          match.status !== 'live' || move.seq !== match.state.players[match.seat].seq) return
      update({ ...lobby, busy: true })
      void request({ op: 'siege.move', match: match.id, move })
    },
    finish(result: SiegeOutcome) {
      if (disposed || lobby.match?.status !== 'done') return
      const final = lobby.match.outcome ?? result
      stop()
      host().finish(final, lobby.match.id)
    },
    retry() {
      if (lobby.phase !== 'network') return
      update({ phase: 'reconnect', match: lobby.match })
      read()
    },
    foreground(active: boolean) {
      if (paused === !active || disposed || lobby.phase === 'error' || lobby.match?.status === 'done') return
      paused = !active
      if (!id && !needsLookup) return
      serial++
      clearTimeout(timer)
      resuming = true
      update({ phase: 'reconnect', match: lobby.match })
      if (active) read()
    },
  }
}

type Copy = typeof liveCopy.en
type Actions = ReturnType<typeof session>

export function CrewBattles({realm, locale, pick}: {realm: Realm; locale: Locale; pick: (opponent: number) => void}) {
  const mine = realm.me.crew
  const opponents = siegePairs(realm.world).flatMap(([a,b]) => mine === a ? [b] : mine === b ? [a] : [])
  const copy = liveCopy[locale]
  if (!opponents.length) return <T color="#C7E1FA" size={15}>{copy.borders}</T>
  return <View testID="crew-battles" style={{gap:6}}>
    <T title color={gold} size={18}>Saturday flag battle</T>
    {opponents.map(i => {
      const name = translate(locale,crewNames[i])
      return <Tap key={i} face="blue" label={copy.crew+' · '+name} verbatim testID={'crew-siege-'+i}
        style={{minHeight:53,paddingHorizontal:10,paddingVertical:7}} onPress={()=>pick(i)}>
        <View style={{...row,gap:9,justifyContent:'center'}}>
          <View style={{...center,width:30,height:30,borderRadius:15,borderColor:gold,borderWidth:1.5,backgroundColor:crewColors[i]}}>
            <T color={gold} title size={16}>{symbols[i]}</T>
          </View>
          <T color={white} title size={19} style={{flexShrink:1}}>{name}</T>
        </View>
      </Tap>
    })}
  </View>
}

export function Castles({ height }: { height: number }) {
  const { w, reduced, calm } = useScreen()
  const t = useTimeline(3000, !calm, true, 12)
  // In a short lobby keep the flags and towers full width, cropping the lower cliffs.
  const k = Math.min(w / 1200, height / 360)
  return <View pointerEvents="none" style={{ height, overflow: 'hidden' }}>
    <LinearGradient colors={['#2688DB', '#BDEDFE', navy]} style={fill}/>
    <View style={{ width: 1200*k, alignSelf: 'center' }}>
      <Pic name="siege/field" size={1200*k} style={{ height: 1080*k }}/>
      {[0,1].map(side => <React.Fragment key={side}>
        <Frame name="siege/smoke" index={((reduced ? 3 : Math.floor(t*24)) + side*6)%12}
          size={88*k} ratio={208/88} style={{position:'absolute',left:(side ? 1111 : 1)*k,top:58*k}}/>
        <Frame name="siege/flags" rows={6} index={side*12 + (reduced ? 2 : Math.floor(t*36)%12)}
          size={176*k} ratio={128/176} style={{position:'absolute',left:(side ? 908 : 116)*k,top:60*k}}/>
        <Frame name="siege/catapults" rows={6} index={side*12}
          size={264*k} ratio={288/264} style={{position:'absolute',left:(side ? 741 : 195)*k,top:474*k}}/>
      </React.Fragment>)}
    </View>
    {w > 1200*k + 1 && [0,1].map(side => <LinearGradient key={side} colors={['#102B50','#102B5000']}
      start={{x:side,y:0}} end={{x:1-side,y:0}}
      locations={[(w-1200*k)/(w-1200*k+90),1]}
      style={{position:'absolute',top:0,bottom:0,left:side ? (w+1200*k)/2-45 : 0,width:(w-1200*k)/2+45}}/>)}
    <LinearGradient colors={['#0D203B00',navy]} style={{position:'absolute',bottom:0,width:'100%',height:height*.23}}/>
  </View>
}

type Inspect = (look: PublicLook, who: string, shop: boolean) => void
const sideOf = (match: Match) => match.seat < match.size ? 0 : 1

// Both line-ups, the player's own side first: every seated player's hero and outfit as the server
// checked them, bots and open seats marked as such. Nobody is named.
function Cast({ match, locale, inspect, large }: { match: Match; locale: Locale; inspect: Inspect; large?: boolean }) {
  const { w } = useScreen()
  const mine = sideOf(match), duel = match.size === 1
  const face = Math.min(large ? (duel ? 88 : 58) : 46, Math.floor((Math.min(w,540) - 42 - (match.size-1)*5) / match.size))
  return <View testID="live-cast" style={{flexDirection:duel ? 'row' : 'column',justifyContent:'space-around',gap:6}}>
    {[mine, 1-mine].map(side => {
      const role = lookText(locale, side === mine ? 'side' : 'rivals')
      const team = match.crews ? role+' · '+translate(locale,crewNames[match.crews[side]]) : role
      return <View key={side} style={{gap:2,alignItems:duel ? 'center' : 'flex-start'}}>
        <T verbatim title size={15} color={side === mine ? gold : '#95DBFF'}>{team}</T>
        <View style={{...row,justifyContent:'flex-start',flexWrap:'wrap',gap:5}}>
          {Array.from({length:match.size},(_,n) => {
            const seat = side*match.size + n, look = match.looks?.[seat], own = seat === match.seat
            const who = own ? translate(locale,'You') : team
            return look ? <Face key={seat} look={look} size={face} who={who} locale={locale} id={'live-face-'+seat}
                active={own} press={()=>inspect(look,who,!own)}/>
              : <Seat key={seat} size={face} bot={match.bots.includes(seat)} locale={locale}/>
          })}
        </View>
      </View>
    })}
  </View>
}

function Roster({ match, c, locale, inspect }: { match: Match; c: Copy; locale: Locale; inspect: Inspect }) {
  const total = match.size * 2
  const humans = match.humans, bots = match.bots.length
  return <View style={{width:'100%',gap:9}} testID="live-counts">
    <View style={spread}>
      <T title size={18} color={white}>{c.humans + '   ' + humans + ' / ' + total}</T>
      <T title size={18} color="#95DBFF">{c.bots + '   ' + bots}</T>
    </View>
    {match.looks ? <Cast match={match} locale={locale} inspect={inspect}/> : <View style={{...row,gap:4}}>
      {Array.from({length:total},(_,i) => <View key={i} style={{flex:1,height:12,
        borderWidth:1,borderColor:i < humans ? '#FFF5C8' : i < humans+bots ? '#ACEBFF' : '#476587',
        backgroundColor:i < humans ? gold : i < humans+bots ? '#43BDFF' : '#08172C',borderRadius:4}}/>)}
    </View>}
  </View>
}

// After a battle with faces: the result and both line-ups, each outfit one tap away.
function Result({ match, outcome, locale, inspect, next }: {
  match: Match; outcome: SiegeOutcome; locale: Locale; inspect: Inspect; next: () => void
}) {
  const { h, w, large } = useScreen()
  const compact = h < 680 || (large && h < 750), mine = sideOf(match)
  return <View testID="live-result" style={{flex:1,backgroundColor:navy}}>
   <LinearGradient pointerEvents="none" colors={['#1D5FA6','#0D203B00']} style={{position:'absolute',top:0,left:0,right:0,height:'52%'}}/>
   <ScrollView style={{flex:1}} showsVerticalScrollIndicator={false}
    contentContainerStyle={{flexGrow:1,justifyContent:'space-evenly',width:'100%',maxWidth:540,alignSelf:'center',
      paddingHorizontal:w < 350 ? 14 : 21,paddingVertical:compact ? 10 : 20,gap:compact ? 10 : 16}}>
    <View style={{...center,gap:4}} accessibilityLiveRegion="polite">
      <Pic name={outcome === 'win' ? 'icons/crown' : 'siege/shield'} size={compact ? 54 : 84}/>
      <T verbatim testID="live-result-title" title color={gold} size={compact || large ? 28 : 35}>
        {translate(locale, outcome === 'win' ? 'Victory' : outcome === 'loss' ? 'Wall fell' : 'Draw')}
      </T>
      <T verbatim title color={white} size={19}>
        {liveCopy[locale].wall + '   ' + match.state.hp[mine] + ' : ' + match.state.hp[1-mine]}
      </T>
    </View>
    {match.flagWinner !== undefined && <View testID="live-flag" style={{...center,gap:2,paddingHorizontal:9}}>
      <T verbatim color="#C7E1FA" size={15}>{liveCopy[locale].flag}</T>
      <View style={{...row,gap:7}}>
        <Frame name="siege/flags" rows={6} index={match.crews?.[0]===match.flagWinner?3:15} size={42} ratio={128/176}/>
        <T title verbatim color={gold} size={19} style={{flexShrink:1}}>{translate(locale,crewNames[match.flagWinner])}</T>
      </View>
    </View>}
    <Cast large match={match} locale={locale} inspect={inspect}/>
    <CTA testID="live-continue" label={lookText(locale,'next')} onPress={next}/>
   </ScrollView>
  </View>
}

function Minor({ label, id, press, disabled }: { label: string; id: string; press: () => void; disabled?: boolean }) {
  return <Tap label={label} onPress={press} testID={id} disabled={disabled}
    face={id==='live-confirm'?'danger':id==='live-fill'?'blue':'slate'}
    style={{paddingHorizontal:14,paddingVertical:8,minHeight:50}}>
    <T title color={white} size={18}>{label}</T>
  </Tap>
}

function Room({ lobby, props, actions, back, inspect }: {
  lobby: Lobby; props: LiveSiegeProps; actions: React.RefObject<Actions | null>; back: () => void; inspect: Inspect
}) {
  const { w, h, large } = useScreen()
  const c = liveCopy[props.locale]
  const { match, phase, seconds, notice } = lobby
  const size = match?.size ?? (props.crew ? 5 : props.size)
  const crew = !!match?.crews || props.crew
  const rival = match?.crews ? match.crews[1-sideOf(match)] : props.opponent
  const opponent = rival === undefined ? undefined : translate(props.locale,crewNames[rival])
  const compact = h < 680 || (large && h < 750)
  const primary = compact ? {size:19,style:{minHeight:56}} : {}
  const idle = phase === 'idle', waiting = phase === 'lobby', error = phase === 'error'
  const network = phase === 'network'
  const countdown = waiting && match?.status === 'live'
  const consent = match?.consent ?? 0
  const agreed = match?.consented
  const title = idle ? (crew ? c.crew : size === 5 ? c.team : c.duel)
    : waiting ? countdown ? c.ready : c.waiting
    : error ? c[notice ?? 'refused'] : phase === 'reconnect' && !match ? c.recovering
    : phase === 'battle' ? c.sync : c[phase]
  const sub = idle ? c.rule : waiting ? (notice ? c[notice] : countdown ? c.starting : crew && agreed ? c.both : c.people)
    : network ? c[notice ?? 'offline'] : ''
  // The line-ups take their room from the picture, so the controls stay where the thumb is.
  const cast = waiting && match?.looks ? (size === 1 ? 70 : 132) : 0
  const artH = Math.min(w*.92, Math.max(Math.min(w*.63, h*.36) - cast, h - (compact ? 359 : 450) - (large ? 54 : 0) - cast, 96), h*.45)
  const canFill = !crew && idle
  const botLabel = size === 1 ? c.botDuel : c.fill
  return <ScrollView testID="live-room" style={{ flex:1,backgroundColor:navy }}
    contentContainerStyle={{flexGrow:1}} showsVerticalScrollIndicator={false}>
    <LinearGradient colors={[navy,'#17518F','#2688DB']} style={{...center,height:compact ? 67 : 94,gap:3}}>
      <View style={{...row,gap:5}}>
        <Pic name="icons/crew" size={compact ? 26 : 34}/>
        <T title size={compact ? 25 : 32} color={white} style={{transform:[{skewX:'-8deg'}]}}>{c.title}</T>
      </View>
      <T title color="#FFDC6A" size={16} style={{letterSpacing:1.1}}>{size+'v'+size+'   ·   1:00'}</T>
      <Tap label={waiting ? c.leave : c.back} testID="live-back" feedback="back" onPress={back} disabled={lobby.busy}
        style={{position:'absolute',left:9,...center}}>
        <ArrowFace/>
      </Tap>
    </LinearGradient>
    <Castles height={artH}/>
    <View style={{flexGrow:1,justifyContent:'space-evenly',width:'100%',maxWidth:540,alignSelf:'center',
      paddingHorizontal:w < 350 ? 14 : 21,paddingBottom:compact ? 3 : 20,gap:compact ? 3 : 12}}>
      <View style={{...center,gap:compact ? 5 : 10}} accessibilityLiveRegion="polite">
        {idle ? <View style={{...row,gap:6}}>
          <Pic name="siege/shield" size={compact ? 25 : 32}/>
          <T title color={gold} size={17}>{c.wall + '   ' + size*20}</T>
        </View> : countdown && seconds ? <Clock text={String(seconds)} size={compact ? 58 : 77}/> : null}
        <T testID="live-status" title color={white} size={compact || large ? 25 : 32}>{title}</T>
        {opponent && (idle || (waiting && !match?.looks)) && <T title color={gold} size={18} testID="live-opponent">{opponent}</T>}
        {sub ? <T size={17} color="#C7E1FA" style={{maxWidth:364}}>{sub}</T> : null}
      </View>
      {match && waiting && <Roster match={match} c={c} locale={props.locale} inspect={inspect}/>}
      <View style={{gap:compact ? 6 : 9}}>
        {idle && <CTA {...primary} testID="live-join" label={c.join} icon="icons/crew" onPress={()=>actions.current?.join(false)}/>}
        {canFill && <Minor id="live-fill" label={botLabel} press={()=>actions.current?.join(true)}/>}
        {waiting && !countdown && match && <>
          {consent > 0 && <T title testID="live-consent" color={gold}>{c.vote+'   '+consent+' / '+match.humans}</T>}
          {!agreed && <CTA {...primary} testID="live-consent-button" disabled={lobby.busy} label={c.agree} onPress={()=>actions.current?.join(true)}/>}
        </>}
        {waiting && <Minor id="live-leave" label={c.leave} press={back} disabled={lobby.busy}/>}
        {network && <>
          <CTA {...primary} testID="live-retry" label={c.retry} onPress={()=>actions.current?.retry()}/>
          {match && <Minor id="live-leave" label={c.leave} press={back} disabled={lobby.busy}/>}
        </>}
        {error && <CTA {...primary} testID="live-close" label={c.close} onPress={()=>actions.current?.close()}/>}
        {!idle && !waiting && !network && !error && <T color={gold} size={17}>{c.checking}</T>}
      </View>
    </View>
  </ScrollView>
}

function Front(props: LiveSiegeProps) {
  const { locale } = props
  const screen = useScreen()
  const { h, w, large } = screen
  const c = liveCopy[locale]
  const host = useRef(props)
  const actions = useRef<Actions | null>(null)
  const [lobby, set] = useState<Lobby>({ phase: props.active ? 'reconnect' : 'idle' })
  const [confirm, ask] = useState(false)
  const [finished, reveal] = useState<SiegeOutcome>()
  const result = finished ?? lobby.recap
  // An outfit's shop page is offered only once the battle is over: the result is handed on first, then the page opens.
  const { sheet, inspect } = useLookSheet(locale, props.go && (page => {
    if (result) actions.current?.finish(result)
    props.go?.(page)
  }))
  useEffect(() => { host.current = props })
  useEffect(() => {
    const controller = session(() => host.current, set)
    actions.current = controller
    const sub = AppState.addEventListener('change', state => controller.foreground(state === 'active'))
    controller.start()
    return () => { controller.stop(); sub.remove(); actions.current = null }
  }, [])
  const { match, phase, notice } = lobby
  const battle = match && phase === 'battle'
  const over = match && match.status === 'done' && result
  const modal = confirm && match?.status === 'live'
  const compact = h < 750
  const space = h < 655 || (compact && large) ? 218 : compact ? 249 : 317
  const bar = compact ? 101 : 131
  const field = Math.max(85,Math.min(w*.9,h*.46,h-bar-space))
  return <Screen.Provider value={{...screen,locale:undefined}}>
    <View testID="live-siege" style={{flex:1,backgroundColor:navy}}>
      <View style={{flex:1}} pointerEvents={modal ? 'none' : 'auto'}
        accessibilityElementsHidden={modal} importantForAccessibility={modal ? 'no-hide-descendants' : 'auto'}>
        {over ? <Result match={match} outcome={result} locale={locale} inspect={inspect}
          next={()=>actions.current?.finish(result)}/> : battle ? <>
          <Siege seed={match.state.seed} locale={locale} size={match.size}
            exit={()=>match.status === 'done' ? actions.current?.finish(match.outcome!) : ask(true)}
            finish={outcome=>match.status === 'done' && match.looks ? reveal(match.outcome ?? outcome) : actions.current?.finish(outcome)}
            remote={{state:match.state,seat:match.seat,bots:match.bots,send:move=>actions.current?.send(move)}}/>
          <View pointerEvents="none" style={{position:'absolute',alignSelf:'center',top:bar+field-26,
            backgroundColor:'#0A1A33EB',paddingHorizontal:13,paddingVertical:2,borderRadius:13}}>
            <T title color={notice ? gold : '#CEE7FF'} size={15} testID="live-roster">
              {notice ? c[notice] : c.humans+'  '+match.humans+'    ·    '+c.bots+'  '+match.bots.length}
            </T>
          </View>
        </> : <Room actions={actions} lobby={lobby} props={props} back={()=>actions.current?.leave(()=>ask(true))}
          inspect={(look, who) => inspect(look, who, false)}/>}
      </View>
      {sheet}
      {modal && <Modal transparent visible animationType="none" onRequestClose={()=>ask(false)}>
        <View accessibilityViewIsModal style={{flex:1,backgroundColor:'#040F24BB',justifyContent:'flex-end',alignItems:'center'}}>
          <ScrollView style={{width:'100%',maxWidth:540,flexGrow:0,backgroundColor:navy,borderTopWidth:2,borderColor:gold}}
            contentContainerStyle={{padding:20,paddingBottom:34,gap:13}}>
            <T title size={27} color={white}>{c.question}</T>
            <T color="#D2EAFF">{c.running}</T>
            <CTA label={c.stay} testID="live-stay" onPress={()=>ask(false)}/>
            <Minor label={c.confirmLeave} id="live-confirm" press={()=>{ ask(false);actions.current?.close() }}/>
          </ScrollView>
        </View>
      </Modal>}
    </View>
  </Screen.Provider>
}

export function LiveSiege(props: LiveSiegeProps) {
  return <Front key={props.active || (props.crew ? 'crew' : 'public-' + props.size)} {...props}/>
}
