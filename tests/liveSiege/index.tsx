// Local browser fixture. The only simulation boundary is the injected Call.
import React, { useState } from 'react'
import { View, Text, useWindowDimensions } from 'react-native'
import { registerRootComponent } from 'expo'
import { useFonts } from 'expo-font'
import { LiveSiege } from '../../src/LiveSiege'
import { Screen } from '../../src/ui'
import { configureAudio } from '../../src/sound'
import { advanceSiege, applySiege, createSiege, flashFor, siegeOutcome } from '../../packages/game-core/siege'
import type { Locale } from '../../packages/game-core/common'
import type { Ask, Call } from '../../server/contract'

configureAudio(false,false)
const q = new URLSearchParams(location.search)
const size = q.has('five') ? 5 : 1
const active = q.has('active') ? 'arena' : undefined
let seed = 0
while (flashFor(seed, 0, 0, 'light').kind !== 'top') seed++
const log: Ask[] = []
const taps: string[] = []
const fixture = {
  log, taps, failures: 0, reject: false, offline: false, slow: false, stale: false, finishCount: 0,
  status: active ? 'live' : 'lobby', humans: active ? size*2 : 1, v: 1,
  startAt: active ? 800000 : null as number | null,
  now: 800000, elapsed: active ? 7400 : 0, bots: [] as number[], consent: 0, consented: false,
  start() {
    this.status = 'live'
    this.startAt = this.now + 2500
    this.v++
    this.bots = Array.from({length:2*size - this.humans}, (_,i) => this.humans + i)
  },
}
Object.assign(window, { fixture })
let state = createSiege(seed,size)
if (q.has('last')) state.hp[1] = 1
if (q.has('old')) {
  state.hp[0]--
  state.events.push({id:1, seat:size, at:7300, action:'light',target:0, result:'hit',damage:1})
}
const call: Call = (async (a: Ask) => {
  const f = fixture
  log.push(a)
  f.now += 500
  const ok = { ok:true, now:f.now }
  if (q.has('expired')) return { ...ok,ok:false,error:'match' }
  if (f.offline) throw Error('offline')
  if (a.op === 'hello') return {...ok, siege:'arena'}
  if (a.op === 'siege.leave') return {...ok}
  if (a.op === 'siege.join') {
    if (q.has('pending')) await new Promise<void>(resolve => Object.assign(window, {releaseJoin: resolve}))
    if (a.bots) {
      f.consent++
      f.consented = true
      if (f.consent === f.humans) f.start()
    }
    if (q.has('lost')) throw Error('lost reply')
  }
  if (f.status === 'live' && f.now >= (f.startAt ?? Infinity)) {
    f.elapsed += 500
    state = advanceSiege(state, f.elapsed)
  }
  let accepted = true
  if (a.op === 'siege.move') {
    const next = f.reject ? state : applySiege(state,0,a.move,state.at)
    accepted = next !== state
    if (accepted) f.v++
    f.reject = false
    state = next
  }
  if (state.ended) f.status = 'done'
  const match = { id:'arena',size,v:f.v,status:f.status,seat:0,startAt:f.startAt,
    bots:f.bots,humans:f.humans,consent:f.consent,consented:f.consented,
    crews:q.has('crew') ? [1,2] : undefined,
    state:{...state,seed:0},outcome:siegeOutcome(state,0) }
  if (f.stale) {
    f.stale = false
    match.v--
    match.state = {...match.state,hp:[1,1]}
  }
  if (a.op === 'siege.state' && f.slow) {
    f.slow = false
    await new Promise(resolve => Object.assign(window, {releaseRead: () => resolve(true)}))
  }
  return {...ok,match,accepted}
}) as Call

function Fixture() {
  const {width:w,height:h} = useWindowDimensions()
  const [done,setDone] = useState('')
  const [fonts] = useFonts({
    Black: require('../../assets/fonts/Black.ttf'),
    Bricolage: require('../../assets/fonts/Bricolage.ttf'),
    Onest: require('../../assets/fonts/Onest.ttf'),
  })
  if (!fonts) return null
  if (done) return <Text testID="result">{done}</Text>
  return <Screen.Provider value={{w,h,large:q.has('large'),reduced:q.has('reduced'),
    tap:key=>{ if(key) taps.push(key) },calm:false}}>
    <View style={{flex:1}}>
      <LiveSiege size={q.has('different') ? 1 : size} locale={(q.get('locale')||'en') as Locale}
        call={call} active={active} crew={q.has('crew')} exit={()=>setDone('exit')}
        finish={value=>{fixture.finishCount++;setDone(value)}}/>
    </View>
  </Screen.Provider>
}
registerRootComponent(Fixture)
