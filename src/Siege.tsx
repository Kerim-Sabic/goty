import React, { useEffect, useRef, useState } from 'react'
import { Platform, Pressable, View, type GestureResponderEvent } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import {ArrowFace, CastingFace, IconFace, Pic, T, Tap, center, row, spread, fill, useScreen, ink, gold, white, crimson } from './ui'
import { Clock, navy } from './Chrome'
import { Frame } from './Motion'
import { ambient } from './sound'
import { useStrokeCue } from './roundCues'
import { clamp, type Locale } from '../packages/game-core/common'
import specimens from '../art/benchmarks/sizes.json'
import {
  actions, advanceWithBots, applySiege, createSiege, neighbors, siegeOutcome, SIEGE_MS, VOLLEY_MS,
  type SiegeAction, type SiegeEvent, type SiegeMove, type SiegeOutcome, type SiegeRound, type SiegeState,
} from '../packages/game-core/siege'

export type SiegeProps = {
  size: 1 | 5
  seed: number
  locale: Locale
  exit: () => void
  finish: (outcome: SiegeOutcome) => void
  remote?: { state: SiegeState; seat: number; bots: readonly number[]; send: (move: SiegeMove) => void }
}

const en = {
  title: 'SIEGE', back: 'Back', you: 'You', foe: 'Rival', bot: 'Bot', bots: 'bots', squad: 'Team',
  calm: 'Practice', choose: 'CHOOSE YOUR SHOT', late: 'FINAL VOLLEY', load: 'Load your catapult',
  light: 'Light', heavy: 'Heavy', shield: 'Shield', damage: 'damage', block: 'Block',
  easy: 'Easy', hard: 'Hard', medium: 'Medium', streak: 'Hit streak', bonus: 'Next hit +1',
  hit: 'Direct hit', blocked: 'Blocked', guarded: 'Shield up', miss: 'Miss', timeout: 'Time’s up',
  win: 'Victory!', loss: 'Defeat', draw: 'Draw', fire: 'Fire', lock: 'Lock', place: 'Land',
  nobody: 'Which animal appears once?', lockpick: 'Turn the dial to', scale: 'Set the height on the right',
  touchdown: 'Land at', lasso: 'Find the odd word', line: 'Finish the line', perfect: 'Stop at 2 seconds',
  top: 'Pick the bigger one', start: 'Start', stop: 'Stop', more: 'Increase', less: 'Decrease', cell: 'Square',
  animals: 'Fox Cat Dog Owl Lion Wolf Duck Bear Seal Swan Bee Crab',
  words: 'Pear Lime Plum Apple Fig Mango Red Blue Pink Gold White Green Cat Dog Lion Wolf Bear Fox June May April July March August Fork Plate Cup Pan Spoon Pot',
}
type Labels = typeof en
const bs: Labels = {
  title: 'OPSADA', back: 'Nazad', you: 'Ti', foe: 'Rival', bot: 'Bot', bots: 'botova', squad: 'Tim',
  calm: 'Vježba', choose: 'IZABERI HITAC', late: 'ZADNJI PLOTUN', load: 'Napuni katapult',
  light: 'Laki', heavy: 'Teški', shield: 'Štit', damage: 'štete', block: 'Blok',
  easy: 'Lako', hard: 'Teško', medium: 'Srednje', streak: 'Niz pogodaka', bonus: 'Idući pogodak +1',
  hit: 'Pogodak', blocked: 'Blokirano', guarded: 'Štit je tu', miss: 'Promašaj', timeout: 'Vrijeme je isteklo',
  win: 'Pobjeda!', loss: 'Poraz', draw: 'Neriješeno', fire: 'Pucaj', lock: 'Zaključaj', place: 'Sleti',
  nobody: 'Koja je životinja sama?', lockpick: 'Okreni na', scale: 'Namjesti visinu desno',
  touchdown: 'Sleti na', lasso: 'Nađi uljeza', line: 'Dovrši liniju', perfect: 'Stani na 2 sekunde',
  top: 'Izaberi veći broj', start: 'Kreni', stop: 'Stani', more: 'Povećaj', less: 'Smanji', cell: 'Polje',
  animals: 'Lisica Mačka Pas Sova Lav Vuk Patka Medo Foka Labud Pčela Rak',
  words: 'Kruška Limun Šljiva Jabuka Smokva Mango Crna Plava Roza Žuta Bijela Zelena Mačka Pas Lav Vuk Medo Lisica Juni Maj April Juli Mart August Nož Tanjir Čaša Tava Kašika Lonac',
}
const copy: Record<Locale, Labels> = {
  en, bs,
  hr: { ...bs, back:'Natrag', squad:'Ekipa', choose:'ODABERI HITAC', line:'Dovrši crtu', top:'Odaberi veći broj',
    animals: bs.animals.replace('Foka', 'Tuljan'),
    words:'Kruška Limun Šljiva Jabuka Smokva Mango Crna Plava Roza Žuta Bijela Zelena Mačka Pas Lav Vuk Medo Lisica Lipanj Svibanj Travanj Srpanj Ožujak Kolovoz Nož Tanjur Čaša Tava Žlica Lonac' },
  sr: {
    title:'ОПСАДА', back:'Назад', you:'Ти', foe:'Ривал', bot:'Бот', bots:'ботова', squad:'Тим',
    calm:'Вежба', choose:'ИЗАБЕРИ ХИТАЦ', late:'ЗАДЊИ ПЛОТУН', load:'Напуни катапулт',
    light:'Лаки', heavy:'Тешки', shield:'Штит', damage:'штете', block:'Блок',
    easy:'Лако', hard:'Тешко', medium:'Средње', streak:'Низ погодака', bonus:'Следећи погодак +1',
    hit:'Погодак', blocked:'Блокирано', guarded:'Штит је ту', miss:'Промашај', timeout:'Време је истекло',
    win:'Победа!', loss:'Пораз', draw:'Нерешено', fire:'Пуцај', lock:'Закључај', place:'Слети',
    nobody:'Која је животиња сама?', lockpick:'Окрени на', scale:'Подеси висину десно',
    touchdown:'Слети на', lasso:'Нађи уљеза', line:'Доврши линију', perfect:'Стани на 2 секунде',
    top:'Изабери већи број', start:'Крени', stop:'Стани', more:'Повећај', less:'Смањи', cell:'Поље',
    animals:'Лисица Мачка Пас Сова Лав Вук Патка Меда Фока Лабуд Пчела Рак',
    words:'Крушка Лимун Шљива Јабука Смоква Манго Црна Плава Роза Жута Бела Зелена Мачка Пас Лав Вук Меда Лисица Јун Мај Април Јул Март Август Нож Тањир Чаша Тигањ Кашика Лонац',
  },
}
export {copy as siegeWords}
const abs = 'absolute' as const



function Header({ state, time, bots, seat, c, exit, compact, practice }: {
  state: SiegeState; time: number; bots: readonly number[]; seat: number; c: Labels
  exit: () => void; compact: boolean; practice: boolean
}) {
  const { w, large } = useScreen()
  const left = Math.ceil(Math.max(0, SIEGE_MS - time) / 1000)
  const clock = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  const side = (i: number) => {
    const own = Math.floor(seat / state.size) === i
    const count = state.players.filter((_, index) => Math.floor(index / state.size) === i && bots.includes(index)).length
    const plus = c === en ? c.bots : count < 5 ? c === copy.sr ? 'бота' : 'bota' : c.bots
    const name = state.size === 1 ? own ? c.you : count ? c.bot : c.foe
      : count === 5 ? '5 ' + plus : (own ? c.you : c.squad) + (count ? ' +' + count + ' ' + (count === 1 ? c.bot : plus) : '')
    const bar = state.hp[i] / (20 * state.size)
    const tight = w < 360 || large || state.size === 5
    return <View style={{ width: '34%', gap: compact ? 1 : 3 }}>
      <View style={{ ...spread, flexDirection: i ? 'row-reverse' : 'row', gap: 3 }}>
        <T testID={'team-' + i} title size={tight ? 15 : 17} color={white}
          style={{ flexShrink: 1, lineHeight: compact && large ? 18 : undefined }}
          lines={2}>{name}</T>
        <T testID={'hp-' + i} title size={tight || compact ? 22 : 29} color={white}>{state.hp[i]}</T>
      </View>
      <View style={{ backgroundColor: ink, height: compact ? 13 : 15, borderRadius: 5, borderWidth: 2, borderColor: ink,
        alignItems: i ? 'flex-end' : 'flex-start', overflow: 'hidden' }}>
        {bar > 0 && <LinearGradient colors={i ? ['#5DE6FF','#1369C4'] : ['#FF8060',crimson]}
          style={{ width: (bar * 100 + '%') as `${number}%`, height: compact ? 9 : 11, borderWidth: 1,
            borderColor: i ? '#5ED3FF' : '#FF664C', borderRadius: 3 }}/>}
      </View>
    </View>
  }
  return <LinearGradient colors={[navy,'#184F8F','#237FD1']}
    style={{ height: compact ? 101 : 131, paddingTop: compact ? 0 : 8, paddingBottom: compact ? 0 : 7 }}>
    <View style={{ ...row, height: compact ? 44 : 37 }}>
      <Tap label={c.back} testID="siege-back" onPress={exit} style={{ ...center, position:abs, left:9, top: compact ? 0 : undefined, width:44, height:44 }}>
        <ArrowFace/>
      </Tap>
      <Pic name="icons/crew" size={31}/>
      <T title color={white} size={compact ? 25 : 31} style={{ marginLeft:4, transform:[{ skewX:'-8deg' }] }}>{c.title}</T>
      {state.size === 5 && <T title size={15} color={gold} style={{position:abs,right:16}}>5v5</T>}
    </View>
    <View style={{ ...spread, flex:1, paddingHorizontal:compact ? 11 : 17 }}>
      {side(0)}<Clock text={practice ? '∞' : clock} size={compact ? 56 : 79}/>{side(1)}
    </View>
  </LinearGradient>
}

// Coordinates in Mesa's untrimmed 1200 x 1080 camera gate. The stone leaves
// the sling on frame 5. The flight and impact share this clock with the gun.
export const RELEASE = 1000 * 5 / 24
export const IMPACT = 760
const attacking = (e: SiegeEvent) => e.result !== 'shield'
function Flight({ event: e, age, scale: k, size }: {event: SiegeEvent; age: number; scale: number; size: number}) {
  if (age < RELEASE || age >= IMPACT) return null
  const blue = e.seat >= size, miss = e.result === 'miss' || e.result === 'timeout'
  const start = blue ? 874 : 326, end = e.target ? 1030 : 170
  const t = (age - RELEASE) / (IMPACT - RELEASE), high = e.action === 'heavy'
  const point = (u: number) => ({
    x: (start + (end - start) * u + (miss ? (blue ? -90 : 90) * Math.sin(Math.PI * u) : 0)) * k,
    y: (524 - (miss ? 400 : high ? 1020 : 850) * u * (1 - u) + (miss ? 110 : -55) * u) * k,
  })
  const { x,y } = point(t)
  const d = (74 + (high ? 49 : 22) * Math.sin(Math.PI*t)) * k
  return <>
    {Array.from({length:10},(_,i) => {
      const u = t - (9-i) * .032
      if (u <= 0) return null
      const a = point(Math.max(0,u-.033)), b = point(u)
      const angle = Math.atan2(b.y-a.y,b.x-a.x)
      const reach = Math.hypot(b.y-a.y,b.x-a.x)
      const r = Math.max(2, d * (.055+i*.054))
      const cx = (a.x+b.x)/2, cy = (a.y+b.y)/2
      const tilt = [{rotate:angle+'rad'}]
      const sparks = (e.id+i)%3 === 0 && i < 8
      return <React.Fragment key={i}>
        <View style={{position:abs, width:reach+r*2,height:r*1.9, left:cx-reach/2-r,top:cy-r*.95,
          transform:tilt,borderRadius:r,backgroundColor:high ? '#FF890E' : '#FFF8BC',opacity:.27}}/>
        <LinearGradient colors={high ? ['#FF4413','#FFC138','#FFF375','#FFFFCE','#FFD72B','#FF5518']
          : ['#FFBF40','#FFF39B','#FFFFEC','#FFE570','#FFBD2D']}
          style={{ position:abs,width:reach+r*.82,height:r,left:cx-reach/2-r*.41,top:cy-r/2,
            borderRadius:r*.46,transform:tilt }}/>
        {sparks && <View style={{position:abs,width:5,height:2,backgroundColor:high ? '#FF7114' : gold,
          top:cy+(i%2 ? 1:-1)*(r+4+Math.sin(t*21)),left:cx,transform:tilt}}/>}
      </React.Fragment>
    })}
    <Pic name="siege/projectile" size={d} style={{ position:abs, left:x-d/2, top:y-d/2,
      transform:[{rotate:(blue ? -1 : 1)*t*360+'deg'}] }}/>
  </>
}

export function Battlefield({ state, now, height, sinceId = 0 }: { state: SiegeState; now: number; height: number; sinceId?: number }) {
  const { w, reduced } = useScreen()
  const wide = Math.min(w, height / .68), k = wide / 1200
  const recent = state.events.filter(e => e.id > sinceId && now - e.at < 1470)
  const blast = recent.filter(e => e.damage && now >= e.at + IMPACT).at(-1)
  const kick = reduced || !blast ? 0 : Math.max(0,1-(now - blast.at - IMPACT)/260)
  const sway = Math.sin(kick * 13) * kick * (blast && blast.damage > 1 ? 5 : 3)
  const loop = (fps: number) => Math.floor(now * fps / 1000) % 12
  const half = (side: number) => {
    const gun = recent.filter(e => attacking(e) && Math.floor(e.seat / state.size) === side).at(-1)
    const local = gun ? Math.floor((now - gun.at)*24/1000) : 0
    const fire = reduced || local >= 12 ? 0 : Math.max(0,local)
    const impact = recent.filter(e => e.target === side && now >= e.at + (reduced || !attacking(e) ? 0 : IMPACT)).at(-1)
    const since = impact ? now - impact.at - (reduced || !attacking(impact) ? 0 : IMPACT) : Infinity
    const fall = reduced || state.hp[side] ? 0 : clamp((now-state.at-IMPACT)/670,0,1)
    const x = side ? 1030 : 170
    return <View key={side} style={fill}>
        <Frame name="siege/smoke" index={((reduced ? 3 : loop(8)) + side*6)%12} size={88*k} ratio={208/88}
          style={{position:abs, left:(side ? 1111 : 1)*k, top:58*k}}/>
        <Frame name="siege/flags" rows={6} index={side*12 + (reduced ? 2 : loop(12))} size={176*k} ratio={128/176}
          style={{position:abs,left:(side ? 908 : 116)*k,top:(60+500*fall*fall)*k,
            transform:[{rotate:fall*(side ? -65 : 65)+'deg'}]}}/>
        <Frame name="siege/catapults" rows={6} index={side*12 + fire} size={264*k} ratio={288/264}
          style={{position:abs,left:(side ? 741 : 195)*k,top:(474 + 320*fall*fall)*k,opacity:1-fall}}/>
        {fall > 0 && [0,1,2,3].map(i=>{
          const u = clamp(fall*(2.1-i*.25)-i*.1,0,1)
          const d = (470 + 210*u)*k
          return <Pic key={i} name={'icons/cloud'+(i%3)} size={d} style={{position:abs,height:d*.6,
            left:(x+(i%2 ? -75 : 55)*u)*k-d/2,top:(515+(i*160-485)*u)*k,opacity:u,
            transform:[{scale:.42+.58*u},{rotate:(side ? -1 : 1)*(i-2)*7+'deg'}]}}/>
        })}
        {(state.shields[side] || (impact?.result === 'blocked' && since < 600)) &&
          <Pic name="siege/shield" size={225*k} style={{position:abs,left:(x-112)*k,top:418*k}}/>}
        {!!impact && since < 670 && <>
          {!reduced && !!impact.damage && [0,1,2,3,4].map(i => {
            const u = since/670, d = (26+i*5)*k
            return <Pic key={i} name="siege/projectile" size={d} style={{
              position:abs, opacity:1-u, left:(x+(i-2)*120*u)*k, top:(500 - (450+i%2*360)*u + 980*u*u)*k }}/>
          })}
          <View style={{...center,position:abs,left:(x-112)*k,width:224*k,top:(320-(reduced ? 0 : since*.19))*k,
            borderRadius:16, backgroundColor:impact.damage ? '#85152B' : '#0D4C84',borderColor:white,borderWidth:1}}>
            {impact.damage ? <T color={white} title size={20}>{'−'+impact.damage}</T> : <Pic name="siege/shield" size={28}/>}
          </View>
        </>}
    </View>
  }
  return <View testID="siege-field" style={{ width:w,height,overflow:'hidden' }} pointerEvents="none">
    <LinearGradient colors={['#237FD1','#B1ECFF','#3673AE',navy]} style={fill}/>
    <View style={{width:wide,height,alignSelf:'center',transform:[{translateY:sway}]}}>
      <Pic name="siege/field" size={wide} style={{position:abs,height:wide*.9}}/>
      {half(0)}{half(1)}
      {!reduced && recent.filter(attacking).map(e =>
        <Flight key={e.id} event={e} age={now-e.at} size={state.size} scale={k}/>)}
    </View>
    <LinearGradient colors={['#0D203B00',navy]} style={{position:abs,bottom:-1,width:w,height:Math.min(64,height*.165)}}/>
  </View>
}

function Loadout({ c, choose, disabled, compact, message, late, bonus }: {
  c: Labels; choose: (a: SiegeAction) => void; disabled: boolean; compact: boolean
  message: string; late: boolean; bonus: boolean
}) {
  const { w,h,large } = useScreen()
  const tight = h < 655 || w < 350
  const keys = useRef({choose,disabled})
  keys.current={choose,disabled}
  React.useLayoutEffect(()=>{
    if(Platform.OS!=='web')return
    const pick=(e:KeyboardEvent)=>{
      if(keys.current.disabled || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing)return
      if((e.target as HTMLElement|null)?.closest('input,textarea,select,[contenteditable=true]'))return
      if(!/^[123]$/.test(e.key))return
      e.preventDefault()
      keys.current.choose(actions[Number(e.key)-1])
    }
    window.addEventListener('keydown',pick)
    return ()=>window.removeEventListener('keydown',pick)
  },[])
  return <View style={{flex:1, justifyContent:'space-evenly', paddingHorizontal:tight ? 9 : 14,
    paddingBottom:compact ? 6 : Math.max(16, h*.031), paddingTop:compact ? 0 : 10}}>
    <T testID="siege-message" size={15} color={gold} title lines={1} style={{letterSpacing:compact ? .35 : 1.4}}>{message}</T>
    <T color={white} title size={compact ? 22 : large ? 27 : 32} lines={1}>
      {late && compact ? c.late : c.load}
    </T>
    <View style={{ ...spread,gap:6 }}>
      {actions.map((action,i) => {
        const damage = [1,3,0][i] + Number(bonus)
        const desc = i === 2 ? c.block : damage + ' ' + c.damage
        const level = [c.easy,c.hard,c.medium][i]
        const hot = bonus && i < 2
        return <Tap key={action} label={[c[action],desc,level].join(', ')} disabled={disabled} testID={'choice-'+action}
          style={disabled ? {flex:1,opacity:.64} : {flex:1}} onPress={() => choose(action)}>
          <View style={{ ...center, paddingHorizontal:3, paddingTop:tight?5:compact?8:13,paddingBottom:tight?16:compact?15:18 }}>
            <CastingFace name={hot?'stone-gold':'stone-bone'}/>
            {Platform.OS==='web'&&w>=480&&<View pointerEvents="none" style={{position:abs,left:10,top:10,...center,width:23,height:23,borderRadius:7,backgroundColor:navy}}>
              <T size={15} title color={white}>{i+1}</T>
            </View>}
            <Pic name={'siege/'+action} size={tight ? 37 : compact ? 51 : Math.min(78,w*.185)}/>
            <T size={compact ? 18 : 21} title>{c[action]}</T>
            <T size={15} lines={1}>{desc}</T>
            <T size={15} color="#502610" lines={1}>{level}</T>
          </View>
        </Tap>
      })}
    </View>
  </View>
}

function Button({ text, label, id, onPress, width, height=48, accent=false, disabled=false, size=19 }: {
  text: string; label?: string; id: string; onPress: () => void; width: number; height?: number
  accent?: boolean; disabled?: boolean; size?: number
}) {
  return <Tap face={accent ? 'gold' : 'blue'} label={label || text} testID={id} onPress={onPress} disabled={disabled}
    style={{width, minHeight: height, height, paddingHorizontal: 6}}>
    <T title size={size} color={accent && !disabled ? ink : white} lines={1}>{text}</T>
  </Tap>
}

function Measures({ item, guess, height }: {item:string;guess:number;height:number}) {
  const {w} = useScreen()
  const object = specimens.find(a => a.id === item)!
  const ref = specimens.filter(a => a.id !== item && a.axis === 'height').sort((a,b) =>
    Math.abs(a.meters-object.meters) - Math.abs(b.meters-object.meters))[0]
  // Use the same physical projection as To Scale. Ground pixel 722 stays
  // fixed, and the letterbox above wide models does not change the ratio.
  const ratio = guess/(100*object.meters)
  const factor = Math.min(height*.94, (w-36)*.43) / Math.max(1/ref.pxPerMeter,ratio/object.pxPerMeter)
  return <LinearGradient colors={['#579DDA','#B9E7FF','#ECF5FF']} style={{...row,
    alignSelf:'center',width:Math.min(w-36,350),height,borderRadius:16}}>
    {[ref,object].map((piece,i) => {
      const width = factor * (i ? ratio : 1) / piece.pxPerMeter
      return <View key={piece.id} style={{width:'50%',height,alignItems:'center'}}>
        <Pic name={'scale/'+piece.id} size={width} style={{position:abs,bottom:1}}/>
        <View style={{position:abs,top:3,[i ? 'right' : 'left']:4,borderRadius:8,
          backgroundColor:i ? gold : navy,paddingHorizontal:5}}>
          <T testID={i ? 'scale-guess' : undefined} title size={15} lines={1} color={i ? ink : white}>{(i ? guess : Math.round(ref.meters*100))+' cm'}</T>
        </View>
      </View>
    })}
  </LinearGradient>
}

export function Challenge({ c, round, answer, elapsed, practice, connected, compact, late, drill }: {
  drill?: boolean
  c: Labels; round: SiegeRound; answer: (value:number|number[], stopMs?:number) => void
  elapsed: number; practice: boolean; connected: boolean; compact: boolean; late: boolean
}) {
  const {w,h,tap,large} = useScreen()
  const pencil = useStrokeCue()
  const f = round.flash
  const tight = h < 655 || (compact && large)
  const [path, setPath] = useState<number[]>([])
  const pathRef = useRef<number[]>([])
  const [started, setStarted] = useState<number | null>(null)
  const [pick, setPick] = useState(f.kind === 'lockpick' ? f.digit : f.kind === 'touchdown' ? 50 : 0)
  const [pendingSubmit, setPendingSubmit] = useState(false)
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastPickRef = useRef(pick)
  const lastTapRef = useRef(0)
  const trackRef = useRef<React.ComponentRef<typeof View> | null>(null)
  const trackLeftRef = useRef<number | null>(null)
  const lineGridRef = useRef<React.ComponentRef<typeof View> | null>(null)
  const gridOriginRef = useRef<{x:number;y:number} | null>(null)
  const dragStartRef = useRef({x:0,y:0})
  const dragPointerRef = useRef<number | null>(null)
  useEffect(() => { lastPickRef.current = pick }, [pick])
  useEffect(() => { pathRef.current = path }, [path])
  useEffect(() => () => { if (pendingTimer.current) clearTimeout(pendingTimer.current) }, [])
  const deadline = practice ? round.expires : Math.min(round.expires, SIEGE_MS)
  const budget = Math.max(1, deadline - round.started)
  const leftMs = Math.max(0, deadline - round.started - elapsed)
  const fraction = clamp(leftMs / budget, 0, 1)
  const remaining = (leftMs / 1000).toFixed(1)
  const bodyH = tight ? 148 : compact ? 173 : 211
  const send = (value: number | number[], stopMs?: number) => {
    if (pendingSubmit) return false
    if (!practice && !connected && elapsed < 100) return false
    answer(value, stopMs)
    if (connected) {
      setPendingSubmit(true)
      if (pendingTimer.current) clearTimeout(pendingTimer.current)
      // Allow immediate retry if the server declines a move or drops a reply.
      pendingTimer.current = setTimeout(() => setPendingSubmit(false), 450)
    }
    return true
  }
  const step = (by: number, n: number) => {
    if (pendingSubmit) return
    tap('dial-turn')
    setPick(p => (p + by + n)%n)
  }
  const submit = (label:string, onSend:()=>void, width=Math.min(w-44,266), a11yLabel?:string) =>
    <Button accent text={label} label={a11yLabel} id="submit" width={width} height={compact ? 45 : 53}
      disabled={pendingSubmit} onPress={onSend}/>
  const nudge = (dir: -1 | 1, turn:()=>void) =>
    <Tap testID={dir < 0 ? 'less' : 'more'} label={dir < 0 ? c.less : c.more} disabled={pendingSubmit} onPress={turn}
      style={{ ...center, width: tight ? 48 : 54, height: tight ? 46 : 50 }}>
      <IconFace size={tight ? 42 : 46}>
        <T title size={large ? 22 : 25} color={white} style={{ lineHeight: 26 }}>{dir < 0 ? '−' : '+'}</T>
      </IconFace>
    </Tap>
  const prompt = f.kind === 'touchdown' ? c.touchdown+' '+f.target+'%' :
    f.kind === 'lockpick' ? c.lockpick+' '+f.target : c[f.kind]
  function body() {
    switch(f.kind) {
      case 'nobody': case 'lasso': {
        const words = (f.kind === 'nobody' ? c.animals : c.words).split(' ')
        const columns = f.words.length > 6 || f.words.length === 5 && f.kind === 'nobody' ? 3 : 2
        const width = Math.floor((Math.min(w,460) - 20 - columns*6) / columns)
        const gridW = columns * width + (columns - 1) * 6
        return <View style={{...row, flexWrap:'wrap',width:gridW,gap:6}}>
          {f.words.map((v,i) =>
            <Button key={i} id={'word-'+i} width={width} text={words[v]} height={tight ? 44 : compact ? 48 : 55}
              size={width < 107 ? 15 : large ? 16 : 19} disabled={pendingSubmit} onPress={() => send(i)}/>)}
        </View>
      }
      case 'top': return <View style={{...row,gap:10}}>
        {f.terms.map(([x,y],i) => <Button key={i} id={'bigger-'+i} width={Math.min((w-42)/2,205)}
          height={Math.min(Math.round(bodyH*.56), tight ? 66 : 74)} size={f.level ? (large || tight ? 24 : 29) : 34} disabled={pendingSubmit}
          text={f.level === 0 ? String(x) : x + (f.level === 2 ? ' × ' : ' + ') + y} onPress={() => send(i)}/>)}
      </View>
      case 'lockpick': {
        const dh = bodyH - (compact ? 52 : 62)
        return <View style={{...center,gap:6}}>
          <View style={{...row,gap:20}}>
            {nudge(-1, () => step(-1,10))}
            <View style={{...center,width:dh*256/392,height:dh}}>
              <Pic name="games/dial" size={dh} style={{position:abs}}/>
              <T title size={dh*.27} testID="dial-digit">{pick}</T>
            </View>
            {nudge(1, () => step(1,10))}
          </View>
          {submit(c.lock,()=>send(pick),undefined,c.lock+', '+pick)}
        </View>
      }
      case 'scale': {
        const cm = f.cm.slice().sort((a,b) => a-b)
        const selected = cm[(cm.indexOf(f.cm[0])+pick)%cm.length]
        return <View style={{...center,gap:6}}>
          <Measures item={f.item} guess={selected} height={bodyH-(compact ? 54 : 60)}/>
          <View style={{...row,gap:7}}>
            {nudge(-1, () => step(-1,cm.length))}
            {submit(c.fire,()=>send(selected),Math.min(w-169,188))}
            {nudge(1, () => step(1,cm.length))}
          </View>
        </View>
      }
      case 'touchdown': {
        const width = Math.min(w-64,388)
        const steer = (n:number, isDrag=false) => {
          if (pendingSubmit || !Number.isFinite(n)) return
          const next = clamp(Math.round(n),0,100)
          const now = performance.now()
          if (next !== lastPickRef.current && (!isDrag || now - lastTapRef.current >= 45)) {
            tap('dial-turn')
            lastTapRef.current = now
          }
          lastPickRef.current = next
          setPick(next)
        }
        const measureTrack = () => {
          const node = trackRef.current as unknown as {
            getBoundingClientRect?:()=>{left:number}
            measureInWindow?:(cb:(x:number,y:number)=>void)=>void
          } | null
          if (node?.getBoundingClientRect) trackLeftRef.current = node.getBoundingClientRect().left
          else node?.measureInWindow?.(x => { trackLeftRef.current = x })
        }
        const steerFromEvent = (e: GestureResponderEvent, isDrag=false) => {
          const { locationX, pageX } = e.nativeEvent
          const node = trackRef.current as unknown as { getBoundingClientRect?:()=>{left:number} } | null
          let x: number
          if (node?.getBoundingClientRect && Number.isFinite(pageX)) x = pageX - node.getBoundingClientRect().left
          else if (trackLeftRef.current !== null && Number.isFinite(pageX)) x = pageX - trackLeftRef.current
          else x = Number.isFinite(locationX) ? locationX : 0
          steer(x / width * 100, isDrag)
        }
        const pointerSteer = (clientX: number, target: { getBoundingClientRect?: () => { left: number } } | null, isDrag: boolean) => {
          const left = target?.getBoundingClientRect?.().left ?? (trackRef.current as unknown as { getBoundingClientRect?: () => { left: number } } | null)?.getBoundingClientRect?.().left ?? 0
          steer((clientX - left) / width * 100, isDrag)
        }
        const webProps = Platform.OS === 'web' ? {
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': pick,
          tabIndex: 0,
          onPointerDown: (e: { pointerId: number; clientX: number; currentTarget: { getBoundingClientRect?: () => { left: number }; setPointerCapture?: (id: number) => void } }) => {
            if (pendingSubmit) return
            dragPointerRef.current = e.pointerId
            try { e.currentTarget.setPointerCapture?.(e.pointerId) } catch {}
            pointerSteer(e.clientX, e.currentTarget, false)
          },
          onPointerMove: (e: { pointerId: number; clientX: number; currentTarget: { getBoundingClientRect?: () => { left: number } } }) => {
            if (dragPointerRef.current !== e.pointerId) return
            pointerSteer(e.clientX, e.currentTarget, true)
          },
          onPointerUp: (e: { pointerId: number }) => {
            if (dragPointerRef.current === e.pointerId) dragPointerRef.current = null
          },
          onPointerCancel: (e: { pointerId: number }) => {
            if (dragPointerRef.current === e.pointerId) dragPointerRef.current = null
          },
          onKeyDown: (e: { key: string; shiftKey?: boolean; preventDefault?: () => void }) => {
            const stepBy = e.shiftKey ? 5 : 1
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault?.(); steer(pick - stepBy) }
            else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault?.(); steer(pick + stepBy) }
            else if (e.key === 'Home') { e.preventDefault?.(); steer(0) }
            else if (e.key === 'End') { e.preventDefault?.(); steer(100) }
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault?.(); send(pick) }
          },
        } : {}
        const nativeHandlers = Platform.OS === 'web' ? {} : {
          onStartShouldSetResponder: () => !pendingSubmit,
          onMoveShouldSetResponder: () => !pendingSubmit,
          onResponderTerminationRequest: () => false,
          onResponderGrant: (e: GestureResponderEvent) => { measureTrack(); steerFromEvent(e, false) },
          onResponderMove: (e: GestureResponderEvent) => steerFromEvent(e, true),
        }
        return <View style={{...center,gap:6}}>
          <View ref={trackRef} testID="drop-track" accessible accessibilityRole="adjustable" accessibilityLabel={prompt}
            accessibilityValue={{min:0,max:100,now:pick}}
            accessibilityActions={[{name:'increment'},{name:'decrement'}]}
            onAccessibilityAction={e=>steer(pick+(e.nativeEvent.actionName === 'increment' ? 1 : -1))}
            {...nativeHandlers}
            style={{width,height:bodyH-60,justifyContent:'flex-end',cursor:'pointer',touchAction:'none',userSelect:'none'} as any}
            {...(webProps as any)}>
            <View pointerEvents="none" style={{height:bodyH-61,justifyContent:'flex-end'}}>
              <View style={{position:abs,bottom:33,left:pick*width/100-29,width:58,alignItems:'center'}}>
                <Pic name="games/parachute" size={tight ? 38 : 59}/>
                <T testID="drop-value" title color={gold} size={15} lines={1}>{pick+'%'}</T>
              </View>
              <View style={{...spread,backgroundColor:'#8FC8ED',height:8,borderRadius:4}}>
                {Array.from({length:11},(_,i)=><View key={i} style={{width:2,backgroundColor:white,height:i%5 ? 10 : 17}}/>)}
              </View>
              <View style={{...spread,paddingTop:4}}>
                {['0%','50%','100%'].map(n=><T key={n} size={15} color={white}>{n}</T>)}
              </View>
            </View>
          </View>
          <View style={{...row,gap:7}}>
            {nudge(-1,()=>steer(pick-1))}
            {submit(c.place,()=>send(pick),Math.min(w-169,188))}
            {nudge(1,()=>steer(pick+1))}
          </View>
        </View>
      }
      case 'line': {
        const side = Math.floor((bodyH-10)/3)
        const line = [...f.path,...path]
        const commitPath = (next: number[]) => {
          pathRef.current = next
          setPath(next)
        }
        const add = (n:number) => {
          if (pendingSubmit) return
          if (line.includes(n)) return commitPath(path.slice(0,path.indexOf(n)))
          const next = [...path,n]
          if (next.length + f.path.length === 9) {
            if (send(next)) {
              pencil.draw()
              commitPath(next)
            }
            return
          }
          pencil.draw()
          commitPath(next)
        }
        const measureGrid = () => {
          const node = lineGridRef.current as unknown as {
            getBoundingClientRect?:()=>{left:number;top:number}
            measureInWindow?:(cb:(x:number,y:number)=>void)=>void
          } | null
          if (node?.getBoundingClientRect) {
            const rect = node.getBoundingClientRect()
            gridOriginRef.current = { x: rect.left, y: rect.top }
          } else node?.measureInWindow?.((x, y) => { gridOriginRef.current = { x, y } })
        }
        const cellAt = (e: GestureResponderEvent) => {
          const node = lineGridRef.current as unknown as { getBoundingClientRect?:()=>{left:number;top:number} } | null
          let origin = gridOriginRef.current
          if (node?.getBoundingClientRect) {
            const rect = node.getBoundingClientRect()
            origin = { x: rect.left, y: rect.top }
          }
          if (!origin) return -1
          const rx = e.nativeEvent.pageX - origin.x
          const ry = e.nativeEvent.pageY - origin.y
          const stride = side + 5
          const col = Math.floor(rx / stride), r = Math.floor(ry / stride)
          if (col < 0 || col > 2 || r < 0 || r > 2) return -1
          const lx = rx - col * stride, ly = ry - r * stride
          if (lx < 0 || lx > side || ly < 0 || ly > side) return -1
          return r * 3 + col
        }
        const dragStep = (e: GestureResponderEvent) => {
          if (pendingSubmit) return
          const cell = cellAt(e)
          if (cell < 0) return
          const cur = [...f.path, ...pathRef.current]
          const last = cur[cur.length - 1]
          if (cell === last) return
          if (pathRef.current.length > 0 && cell === cur[cur.length - 2]) {
            pencil.draw()
            commitPath(pathRef.current.slice(0, -1))
            return
          }
          if (cur.includes(cell) || !neighbors(last, cell)) return
          const next = [...pathRef.current, cell]
          if (next.length + f.path.length === 9) {
            if (send(next)) {
              pencil.draw()
              commitPath(next)
            }
            return
          }
          pencil.draw()
          commitPath(next)
        }
        return <View ref={lineGridRef}
          onStartShouldSetResponderCapture={e=>{
            dragStartRef.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }
            measureGrid()
            return false
          }}
          onMoveShouldSetResponderCapture={e=>!pendingSubmit &&
            Math.hypot(e.nativeEvent.pageX - dragStartRef.current.x, e.nativeEvent.pageY - dragStartRef.current.y) > 10}
          onResponderGrant={dragStep}
          onResponderMove={dragStep}
          onResponderTerminationRequest={()=>false}
          style={{...row,width:side*3+10,flexWrap:'wrap',gap:5,touchAction:'none'} as any}>
          {Array.from({length:9},(_,i) => {
            const n = line.indexOf(i)
            const locked = f.path.includes(i)
            const end = n === line.length-1
            const next = line[n+1]
            return <Pressable key={i} testID={'cell-'+i} style={({pressed})=>({...center,width:side,height:side,backgroundColor:
              n<0 ? '#FFF0CD' : end ? gold : locked ? '#2165A3' : '#0A896D',borderRadius:11,
              borderTopWidth:1.5,borderTopColor:n<0 ? '#FFFBF0' : end ? '#FFF2A8' : locked ? '#6DB3EE' : '#58DFBE',
              borderBottomWidth:4,borderBottomColor:n<0 ? '#A16623' : end ? '#C0770D' : '#0A3565',
              transform:pressed&&!locked&&!pendingSubmit?[{translateY:2}]:undefined})}
              accessibilityRole="button" disabled={locked || pendingSubmit} accessibilityLabel={c.cell+' '+(i+1)+(n<0 ? '' : ', '+(n+1))}
              onPress={()=>add(i)}>
              <T title size={compact ? 21 : 25} color={end || n<0 ? ink:white}>{n<0 ? '' : n+1}</T>
              {n>=0 && next!==undefined && neighbors(i,next) && <View style={{position:abs,width:9,height:9,backgroundColor:'#B5E4FF',
                left:(side-9)/2+(next%3-i%3)*(side+5)/2,top:(side-9)/2+(Math.floor(next/3)-Math.floor(i/3))*(side+5)/2}}/>}
            </Pressable>
          })}
        </View>
      }
      case 'perfect': {
        const ms = practice ? started === null ? 0 : performance.now() - started : elapsed
        const dial = bodyH-(compact ? 53 : 60)
        return <View style={{...center,gap:6}}>
          <View style={{...center,width:dial,height:dial,paddingTop:dial*.12}}>
            <Pic name="games/stopwatch" size={dial} style={{position:abs}}/>
            <T testID="stop-time" title size={dial*.175}>{(ms/1000).toFixed(2)}</T>
          </View>
          {practice && started === null ? submit(c.start,()=>setStarted(performance.now()))
            : submit(c.stop,()=>{
              if (practice && started !== null && performance.now() - started < 100) return
              send(0,started === null ? undefined : performance.now()-started)
            })}
        </View>
      }
    }
  }
  return <View testID={'flash-'+f.kind} style={{flex:1,...center,justifyContent:'space-evenly', paddingBottom:compact ? 4 : 12}}>
    <View style={{...row,width:w-30,gap:8}}>
      <Pic name={'siege/'+round.action} size={compact ? 24 : 32}/>
      <T color={gold} title size={15} lines={1} style={{flexShrink:1}}>{late ? c.late : c[round.action]}</T>
      {!practice && <>
        <View style={{height:8,flex:1,minWidth:36,backgroundColor:'#2C4A6C',borderRadius:6,overflow:'hidden'}}>
          <View style={{height:8,width:fraction*100+'%' as `${number}%`,backgroundColor:fraction<.25 ? '#FF836D' : gold}}/>
        </View>
        <T testID="siege-remaining" title color={white} size={compact && large ? 15 : 16} lines={1}
          style={{minWidth:large ? 54 : 48,textAlign:'right'}}>{remaining+' s'}</T>
      </>}
    </View>
    <T testID="siege-prompt" color={white} title size={drill && tight ? 16 : tight || large ? 18 : compact ? 22 : 26} lines={drill ? 2 : 1}
      style={{paddingHorizontal:10}}>{prompt}</T>
    <View style={{...center,height:bodyH,opacity:pendingSubmit ? .78 : 1}}>{body()}</View>
  </View>
}

/** Only the local table owns simulation. In connected play snapshots drive
 * the score and expiry. Interpolation is cosmetic and never submits a time. */
export function Siege(props: SiegeProps) {
  return <Match key={[props.seed,props.size,props.remote?.seat ?? 'local'].join('/')} {...props}/>
}

function Match({ seed, size, remote, finish, exit, locale }: SiegeProps) {
  const { w,h,large,reduced,calm,tap } = useScreen()
  const practice = calm && !remote
  const [localBots] = useState(() => Array.from({length:2*size-1},(_,i)=>i+1))
  const bots = remote?.bots ?? localBots
  const seat = remote?.seat ?? 0
  const c = copy[locale]
  const [origin] = useState(() => performance.now())
  const [clock, setClock] = useState(0)
  const [table, setTable] = useState(() => ({game:createSiege(seed,size), sync:0}))
  const game = remote?.state ?? table.game
  const player = game.players[seat]
  const { round, streak, seq } = player
  const outcome = siegeOutcome(game,seat)
  const finishRef = useRef(finish)
  const connected = !!remote
  const moment = () => Math.floor(performance.now()-origin)
  const syncRef = useRef({
    at: game.at,
    clock: 0,
    floor: game.at,
    roundStarted: round?.started ?? null,
    stateRef: game,
  })
  if (connected && remote && remote.state !== syncRef.current.stateRef) {
    const prev = syncRef.current
    const nowClock = moment()
    const prevVisual = Math.max(prev.floor, prev.at + Math.max(0, Math.max(clock, prev.clock) - prev.clock))
    const nextStarted = remote.state.players[seat]?.round?.started ?? null
    const floor = nextStarted !== prev.roundStarted ? remote.state.at
      : prevVisual >= remote.state.at && prevVisual - remote.state.at <= 750 ? prevVisual
      : remote.state.at
    syncRef.current = { at: remote.state.at, clock: nowClock, floor, roundStarted: nextStarted, stateRef: remote.state }
  }
  useEffect(()=>{ finishRef.current = finish },[finish])
  const stopwatch = round?.flash.kind === 'perfect'
  useEffect(()=>{
    let id = 0, last = -Infinity
    function tick() {
      const t = moment()
      if (t-last >= (reduced && !stopwatch ? 95 : 24)) {
        last = t
        setClock(t)
        if (!connected && !practice && !outcome) setTable(prev => {
          const game = advanceWithBots(prev.game,localBots,t)
          return game === prev.game ? prev : {game,sync:t}
        })
      }
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(id)
  },[origin,connected,practice,localBots,outcome,reduced,stopwatch])

  // Keep connected interpolation monotonic across normal RTT jitter without
  // carrying drift into a newly opened flash or stalling after a long gap.
  const visual = !connected ? game.at + Math.max(0,clock-table.sync)
    : Math.max(syncRef.current.floor, syncRef.current.at + Math.max(0, Math.max(clock, syncRef.current.clock) - syncRef.current.clock))
  const time = practice || outcome ? game.at : Math.min(visual,SIEGE_MS)
  const late = time >= VOLLEY_MS
  useEffect(()=>{
    if (!practice && !outcome) ambient('siege-drums',late)
    return ()=>ambient('')
  },[outcome,late,practice])
  useEffect(()=>{
    if (!outcome) return
    const timer = setTimeout(()=>finishRef.current(outcome),reduced ? 1350 : 2220)
    return ()=>clearTimeout(timer)
  },[outcome,reduced])

  // Rejoining a match paints its current scene without replaying past
  // hits or phone vibrations from the snapshot's recent-event buffer.
  const initialEvent = useRef(game.events.at(-1)?.id ?? 0)
  const sounds = useRef(new Map<number,number>())
  const collapsed = useRef(game.ended)
  useEffect(()=>{
    const played = sounds.current
    for (const e of game.events) {
      if (e.id <= initialEvent.current) continue
      const age = visual - e.at, phase = played.get(e.id) || 0
      if (phase === 2 || age < 0) continue
      if (age >= (reduced || !attacking(e) ? 0 : IMPACT)) {
        if (age < 1250) tap(e.result === 'blocked' || e.result === 'shield' ? 'shield' :
          e.result === 'hit' ? 'wall-hit' : 'miss')
        played.set(e.id,2)
      } else if (!phase && age >= RELEASE) {
        tap('catapult-fires')
        played.set(e.id,1)
      }
    }
    if (!collapsed.current && outcome && game.hp.includes(0) && visual-game.at >= (reduced ? 0 : IMPACT)) {
      tap('wall-falls')
      collapsed.current = true
    }
  },[game,visual,reduced,tap,outcome])

  function submit(move: SiegeMove, stopMs?:number) {
    if (outcome) return
    if (remote) return remote.send(move)
    const t = moment()
    setTable(prev => {
      const dt = move.type === 'choose' ? 1200 : stopMs === undefined ? 2200 : clamp(Math.round(stopMs),100,3200)
      const at = practice ? prev.game.at + dt : Math.max(t,prev.game.at)
      const next = advanceWithBots(prev.game,localBots,at)
      const game = applySiege(next,seat,move,at)
      return { game,sync:t }
    })
  }

  const compact = h < 750
  const minControls = h < 655 || (compact && large) ? 218 : compact ? 249 : 317
  const height = Math.max(85,Math.min(w*.9,h*.46,h-(compact ? 101 : 131)-minControls))
  // Restore damage in flight for the display only. Scores settle in the
  // authoritative engine on receipt, even during the last partial second.
  const displayed: SiegeState = {...game,hp:[...game.hp]}
  if (!reduced) for (const event of game.events) {
    if (event.id > initialEvent.current && visual-event.at < IMPACT) displayed.hp[event.target] += event.damage
  }
  const last = game.events.filter(e=>e.seat===seat && e.id > initialEvent.current).at(-1)
  const disabled = game.ended || visual < player.readyAt
  const pending = displayed.hp.some((hp,side)=>hp !== game.hp[side])
  const inFlight = !reduced && !!last && attacking(last) && visual-last.at < IMPACT
  const showFeedback = !!last && visual-last.at < 1670 && !inFlight
  const sep = compact && large ? ' · ' : '   ·   '
  const gap = compact && large ? ' ' : '   '
  let message = late ? c.late : practice ? c.calm : c.choose
  if (streak && !inFlight) message = streak === 3 ? c.bonus : c.streak+gap+streak+' / 3'
  if (showFeedback && last) {
    const status = last.result === 'shield' ? c.guarded : c[last.result]
    message = status + (last.damage ? gap+'−'+last.damage : '') + (streak === 3 ? sep+c.bonus : '')
  } else if (late && !compact) {
    message = c.late + (streak === 3 ? sep+c.bonus : '')
  }
  return <View testID="siege" style={{flex:1,backgroundColor:navy,overflow:'hidden'}}>
    <Header state={displayed} time={time} bots={bots} seat={seat} c={c} exit={exit} compact={compact} practice={practice}/>
    <Battlefield state={game} now={visual} height={height} sinceId={initialEvent.current}/>
    {outcome && !pending ? <View style={{flex:1,...center,gap:10}} accessibilityLiveRegion="polite">
      <Pic name={outcome === 'win' ? 'icons/crown' : 'icons/crew'} size={compact ? 56 : 85}/>
      <T title size={33} color={gold} testID="siege-outcome">{c[outcome]}</T>
      <T title size={24} color={white}>{game.hp[0]+'   –   '+game.hp[1]}</T>
    </View> : round && !outcome ?
      <Challenge key={seq} round={round} elapsed={Math.max(0,time-round.started)} c={c}
        practice={practice} connected={connected} compact={compact} late={late}
        answer={(value,ms)=>submit({type:'answer',seq,value},ms)}/> :
      <Loadout c={c} message={message} late={late} disabled={disabled} compact={compact} bonus={streak===3}
        choose={action=>{ tap('catapult-loads'); submit({type:'choose',seq,action}) }}/>}
  </View>
}
