// Private crossing invites in real browsers, on 127.0.0.1:8333 only. Nothing leaves this computer.
//   node tests/crossing-browser.mjs               builds a small page with the real Survey, CrossingInvite and CrossingArrival,
//                                                 serves it here with createCrossings() under /_crossings, and plays it
//   node tests/crossing-browser.mjs --reuse       the same, without building the page again
//   node tests/crossing-browser.mjs --game=<dir>  plays the same invite through an export of the whole game, served by tools/host.mjs
//   --browsers=chromium,webkit (both by default)   --no-layout   --no-flow
// Screenshots and measurements: .cache/quality/main/
import assert from 'node:assert/strict'
import {execFileSync, spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {existsSync} from 'node:fs'
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname, join, resolve, sep} from 'node:path'
import {chromium, webkit} from 'playwright'
import {createCrossings} from '../server/crossing.ts'
import {CROSSING_LIFETIME, crossing} from '../packages/game-core/crossing.ts'

const port = 8333, origin = 'http://127.0.0.1:' + port
const args = process.argv.slice(2), flag = name => args.includes('--' + name), option = name => args.find(a => a.startsWith('--' + name + '='))?.slice(name.length + 3)
const game = option('game')
const proof = resolve('.cache/quality/main'), app = join(proof, 'crossing'), dist = join(app, 'dist'), shots = join(proof, game ? 'game-shots' : 'shots')
const engines = (option('browsers') ?? 'chromium,webkit').split(',').map(name => ({chromium, webkit})[name])
assert.ok(engines.every(Boolean), 'browsers are chromium and webkit')

// ---------------------------------------------------------------- the page under test
// It wires the two components the way the game does: one invite per estimate kept for the tab, a challenge
// played in the invite's language, the address following the challenge, "done" leading back to the invite's page.
const STORY = `
import React,{useState} from 'react'
import {View,useWindowDimensions} from 'react-native'
import {registerRootComponent} from 'expo'
import {useFonts} from 'expo-font'
import {Screen} from '../../../../src/ui'
import {configureAudio} from '../../../../src/sound'
import {Survey} from '../../../../src/Survey'
import {wordsFor} from '../../../../src/bridgeCopy'
import {CrossingInvite,CrossingArrival,type CrossingCall,type CrossingChallenge} from '../../../../src/CrossingInvite'
import {CROSSING_REVISION,crossing,crossingToken,estimate,type CrossingFault,type CrossingView} from '../../../../packages/game-core/crossing'
import type {CrossingRecord} from '../../../../packages/game-core/expedition'
import type {Locale} from '../../../../packages/game-core/common'

configureAudio(false,false)
const q=new URLSearchParams(location.search)
const locale:Locale=(['en','bs','hr','sr'] as const).find(l=>l===q.get('locale'))??'en'
const rest=[...q].filter(([k])=>k!=='crossing').map(([k,v])=>k+'='+encodeURIComponent(v)).join('&')
const read=(key:string)=>{try{return sessionStorage.getItem(key)??undefined}catch{return undefined}}
const write=(key:string,value?:string)=>{try{if(value)sessionStorage.setItem(key,value);else sessionStorage.removeItem(key)}catch{}}

// Canned answers, to look at one state in every size and language. No host is asked.
const TOKEN='StoryTokenStoryToken-_',NEXT='NextStoryTokenNextSt-_',mode=q.get('mode')
const second=crossing(2**32+7)
function canned(name:string):{call:CrossingCall,view?:CrossingView}{
 const e=(guess:number,seed=0)=>estimate(seed,guess)!
 const base={token:TOKEN,revision:CROSSING_REVISION,locale,expires:Date.now()+6e8,round:0,joined:true}
 const role=mode==='invite'?'sender' as const:'friend' as const
 const canal={seed:0,reference:2,span:5,answered:true}
 const pair=(mine:number,theirs:number):CrossingView=>({...base,...canal,role,mine:e(mine),theirs:e(theirs)})
 const later={...base,token:NEXT,round:1,role,seed:second.seed,reference:second.reference}
 const views:Record<string,CrossingView>={
  waiting:{...base,...canal,role:'sender',joined:false,answered:false,mine:e(4.6)},
  measuring:{...base,...canal,role:'sender',answered:false,mine:e(4.6)},
  win:pair(4.6,6.2),lose:pair(4.6,5.1),tie:pair(4.6,5.4),exact:pair(5,5),far:pair(8.5,1),
  next:{...pair(4.6,5.4),next:NEXT},
  played:{...pair(4.6,5.4),next:NEXT,nextDone:true},
  roundwait:{...later,answered:false,span:second.span,mine:e(3,second.seed)},
  visitor:{...base,joined:false,role:'visitor'},
  joined:{...base,role:'friend',seed:0,reference:2,answered:true},
  round:{...later,answered:false},
 }
 const faults=['missing','expired','full','revision','limit','offline','login']
 const view=views[name]
 return {view,call:async ask=>{
  if(faults.includes(name))return {ok:false,error:name as CrossingFault}
  if(ask.op==='rematch')return {ok:true,test:true,crossing:views.round}
  return view?{ok:true,test:true,crossing:view}:{ok:false,error:'missing'}
 }}
}
const fake=q.has('fake')?canned(q.get('fake')!):undefined
const shown:CrossingRecord|undefined=!fake?undefined:fake.view?.mine&&fake.view.seed!==undefined?
 {seed:fake.view.seed,guess:fake.view.mine.guess,score:fake.view.mine.score}:{seed:0,guess:4.6,score:88}

function Story(){
 const {width,height:h}=useWindowDimensions()
 const w=Math.round(Math.min(width,Math.max(420,h*.615),650))
 const [fonts]=useFonts({Black:require('../../../../assets/fonts/Black.ttf'),Bricolage:require('../../../../assets/fonts/Bricolage.ttf'),Onest:require('../../../../assets/fonts/Onest.ttf')})
 const [token,accept]=useState(()=>crossingToken(q.get('crossing')))
 const [page,go]=useState(token?'arrival':'survey')
 const [challenge,playCanal]=useState<CrossingChallenge|undefined>(()=>fake&&mode==='challenge'&&shown?{token:fake.view?.token??TOKEN,seed:shown.seed,round:fake.view?.round??0,locale}:undefined)
 const [solo,replay]=useState(()=>Number(read('story.seed')??0))
 const [last,keep]=useState<CrossingRecord|undefined>(()=>{try{return JSON.parse(read('story.last')??'')}catch{return undefined}})
 const [sent,remember]=useState(()=>fake?(q.has('restore')?TOKEN:undefined):read('story.sent'))
 if(!fonts)return null
 const keepLink=(next?:string)=>{remember(next);if(!fake)write('story.sent',next)}
 const open=(next:CrossingChallenge)=>{playCanal(next);accept(next.token);history.replaceState(null,'','?crossing='+next.token+(rest?'&'+rest:''));go('survey')}
 const close=()=>{playCanal(undefined);accept(undefined);history.replaceState(null,'','?'+rest);go('survey')}
 const l=challenge?.locale??locale
 const seed=challenge?challenge.seed:shown?shown.seed:solo
 const count=(name:string)=>{const all=window as unknown as Record<string,number>;all[name]=(all[name]??0)+1}
 return <Screen.Provider value={{w,h,locale,navigationLocale:locale,large:q.has('large'),reduced:q.has('reduced'),calm:q.has('calm'),tap:()=>{}}}>
  <View style={{flex:1,alignItems:'center',backgroundColor:'#101A2B'}}><View style={{width:w,flex:1}}>
   {page==='arrival'&&token?<CrossingArrival key={token} token={token} locale={locale} play={open} back={close} call={fake?.call}/>:
    <Survey key={challenge?.token??'solo-'+solo} locale={l} spec={crossing(seed)} finish="cedar"
     previous={shown??(!challenge&&last?.seed===solo?last:undefined)}
     back={()=>{if(challenge)go('arrival')}} next={challenge?()=>go('arrival'):()=>{keepLink(undefined);write('story.seed',String(solo+1));replay(solo+1)}}
     challenge={!!challenge} garden={challenge?undefined:()=>{}} gardenLabel={wordsFor(l)('garden')}
     onLock={record=>{if(challenge)return;keepLink(undefined);keep(record);write('story.last',JSON.stringify(record))}}
     actions={record=><CrossingInvite locale={l} record={record} challenge={challenge} play={open} call={fake?.call}
       invite={challenge?undefined:sent} onInvite={keepLink} onComplete={()=>count('completed')}/>}/>}
  </View></View>
 </Screen.Provider>
}
registerRootComponent(Story)
`
async function build() {
  await mkdir(app, {recursive: true})
  await Promise.all([
    writeFile(join(app, 'package.json'), JSON.stringify({name: 'crossing-story', version: '1.0.0', private: true, main: 'index.tsx'})),
    writeFile(join(app, 'app.json'), JSON.stringify({expo: {name: 'Crossing story', slug: 'crossing-story', web: {bundler: 'metro', output: 'single'}}})),
    writeFile(join(app, 'metro.config.js'), `
      const root=require('node:path').resolve(__dirname,'../../../..')
      const config=require('expo/metro-config').getDefaultConfig(__dirname)
      config.watchFolders=[root]
      config.resolver.nodeModulesPaths=[root+'/node_modules']
      module.exports=config
    `),
    writeFile(join(app, 'index.tsx'), STORY),
  ])
  execFileSync(process.execPath, [resolve('node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--max-workers', '2', '--output-dir', 'dist'], {
    cwd: app, windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'], env: {...process.env, CI: '1', EXPO_NO_TELEMETRY: '1', EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1'},
  })
}

// ---------------------------------------------------------------- the two hosts
const types = {'.html': 'text/html;charset=UTF-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4'}
/** The page, and the in-memory host under /_crossings with the rules of tools/host.mjs: one guest per browser, same-origin JSON posts only.
 * The test can move its clock, lose an answer on the way and forget a guest. */
async function storyHost() {
  const root = await realpath(dist)
  const index = (await readFile(join(root, 'index.html'), 'utf8')).replace('<head>', '<head><meta name="witlands-local" content="in-memory">')
  const state = {skew: 0, drop: 0, log: [], people: new Set()}
  const crossings = createCrossings({now: () => Date.now() + state.skew})
  const cookie = 'witlands_play_' + port
  const who = req => req.headers.cookie?.split(/; */).find(x => x.startsWith(cookie + '='))?.split('=')[1]
  const server = createServer(async (req, res) => {
    const send = (n, s = '') => { res.writeHead(n); res.end(s) }
    try {
      if (req.headers.host !== '127.0.0.1:' + port) return send(403)
      const path = decodeURIComponent(new URL(req.url, origin).pathname)
      res.setHeader('Cache-Control', 'no-store')
      if (path === '/_crossings') {
        if (req.method !== 'POST' || req.headers.origin !== origin || !req.headers['content-type']?.startsWith('application/json')) return send(403)
        const uid = who(req)
        if (!state.people.has(uid)) return send(401)
        let message = '', length = 0
        req.setEncoding('utf8')
        for await (const chunk of req) {
          length += Buffer.byteLength(chunk)
          if (length > 262144) return send(413)
          message += chunk
        }
        const ask = JSON.parse(message), reply = await crossings.call(uid, ask)
        state.log.push({uid, ask, reply})
        if (state.drop > 0) { state.drop--; return send(502) }                 // the host has acted; its answer is lost on the way
        res.setHeader('Content-Type', 'application/json')
        return send(200, JSON.stringify(reply))
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405)
      if (path === '/' || path === '/index.html') {
        if (!state.people.has(who(req))) {
          const id = randomUUID()
          state.people.add(id)
          res.setHeader('Set-Cookie', cookie + '=' + id + '; Path=/; HttpOnly; SameSite=Strict')
        }
        res.setHeader('Content-Type', types['.html'])
        return send(200, index)
      }
      const file = await realpath(resolve(root, '.' + path)), mime = types[extname(file)]
      if (!file.startsWith(root + sep) || !mime) return send(404)
      res.setHeader('Content-Type', mime)
      return send(200, await readFile(file))
    } catch { send(404) }
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok))
  return {state, crossings, close: () => new Promise(ok => server.close(ok))}
}
/** The whole game, served by its own host on this test's port. */
async function gameHost(dir) {
  const child = spawn(process.execPath, ['--no-warnings', resolve('tools/host.mjs'), resolve(dir), String(port)], {windowsHide: true, stdio: ['ignore', 'pipe', 'inherit']})
  await new Promise((ok, fail) => {
    child.once('exit', code => fail(Error('tools/host.mjs ended with ' + code)))
    child.stdout.on('data', text => { if (String(text).includes(origin)) ok() })
  })
  return {close: () => new Promise(ok => { child.once('exit', ok); child.kill() })}
}
const query = o => new URLSearchParams({locale: o.locale, ...(o.large ? {large: '1'} : {}), ...(o.reduced ? {reduced: '1'} : {})}).toString()
const pages = game ? {
  // The game keeps its settings in the save. This is the way tests/bridge-survey.mjs sets them.
  prepare: (ctx, o) => ctx.addInitScript(o => {
    if (!localStorage.getItem('witlands.journey.2')) localStorage.setItem('witlands.save.1', JSON.stringify({large: o.large, calm: false, reduced: o.reduced, sound: false, haptics: false}))
  }, o),
  sender: o => origin + '/?expedition=survey&locale=' + o.locale,
  friend: (token, o) => origin + '/?crossing=' + token + '&locale=' + o.locale,
} : {
  prepare: async () => {},
  sender: o => origin + '/?' + query(o),
  friend: (token, o) => origin + '/?crossing=' + token + '&' + query(o),
}

// ---------------------------------------------------------------- looking and measuring
const errors = [], trouble = [], measured = {}
// Only this computer answers. The game's own blob: and data: addresses never leave it (WebKit asks for them here too).
const here = url => url.startsWith(origin) || url.startsWith('blob:' + origin) || url.startsWith('data:')
const num = text => parseFloat(text.replace(',', '.'))
let shot = 0
// A picture is taken once no image the page asked for is still on its way (a button's face is one), and the page has drawn again.
const loading = new WeakMap()
function follow(ctx) {
  const set = new Set()
  loading.set(ctx, set)
  ctx.on('request', r => { if (r.resourceType() === 'image') set.add(r) })
  ctx.on('requestfinished', r => set.delete(r))
  ctx.on('requestfailed', r => set.delete(r))
}
const drawn = page => Promise.race([page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))).catch(() => {}),
  page.waitForTimeout(250).catch(() => {})])
async function snap(page, name) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForFunction(() => [...document.images].every(i => i.complete))
  await drawn(page)
  const set = loading.get(page.context())
  for (let i = 0; set?.size && i < 80; i++) await page.waitForTimeout(25)
  await drawn(page)
  await page.screenshot({path: join(shots, String(++shot).padStart(3, '0') + '-' + name + '.png')})
}
/** Nothing sticks out, nothing is cut, every control is 44 px or more and in view: a sheet and the invite's page keep their buttons on screen. */
async function inspect(page, label, {scrolls = false} = {}) {
  await page.evaluate(() => document.fonts.ready)
  const r = await page.evaluate(scrolls => {
    const vw = innerWidth, vh = innerHeight, dialog = document.querySelector('[role="dialog"]'), scope = dialog ?? document
    const out = {small: [], outside: [], cut: [], wide: document.documentElement.scrollWidth - vw, vw, vh}
    for (const b of scope.querySelectorAll('[role="button"]')) {
      const box = b.getBoundingClientRect(), id = b.dataset.testid ?? b.getAttribute('aria-label')
      if (!box.width && !box.height) continue
      if (Math.min(box.width, box.height) < 43.5) out.small.push([id, Math.round(box.width), Math.round(box.height)])
      if (box.x < -.5 || box.right > vw + .5 || !scrolls && (box.y < -.5 || box.bottom > vh + .5)) out.outside.push([id, ...[box.x, box.y, box.right, box.bottom].map(Math.round)])
    }
    for (const id of ['canal-invite-title', 'canal-invite-note', 'canal-gauge-you', 'canal-gauge-friend']) {
      for (const el of scope.querySelectorAll('[data-testid="' + id + '"]')) if (el.scrollWidth > el.clientWidth + 1) out.cut.push([id, el.scrollWidth, el.clientWidth, el.innerText])
    }
    for (const el of scope.querySelectorAll('[data-testid^="canal-"]')) {
      const box = el.getBoundingClientRect()
      if (box.width && (box.x < -.5 || box.right > vw + .5)) out.outside.push([el.dataset.testid, Math.round(box.x), Math.round(box.right)])
    }
    const box = id => document.querySelector('[data-testid="' + id + '"]')?.getBoundingClientRect()
    const sheet = box('canal-sheet'), card = box('canal-card'), row = box('canal-invite')
    if (sheet) {
      out.sheet = [sheet.x, sheet.y, sheet.right, sheet.bottom].map(Math.round)
      const body = [...document.querySelector('[data-testid="canal-sheet"]').querySelectorAll('div')].find(d => /auto|scroll/.test(getComputedStyle(d).overflowY))
      out.sheetScroll = body ? body.scrollHeight - body.clientHeight : 0
    }
    if (card) {
      const body = [...document.querySelector('[data-testid="canal-card"]').querySelectorAll('div')].find(d => /auto|scroll/.test(getComputedStyle(d).overflowY))
      out.card = [Math.round(card.height), Math.round(card.bottom - vh), body ? body.scrollHeight - body.clientHeight : 0]
    }
    if (row && !dialog) {
      // Under the survey's answer: the row sits between the answer and the buttons, and the answer stays below the picture.
      const answer = box('survey-answer'), next = box('survey-next'), scene = box('crossing-scene')
      out.footer = {row: Math.round(row.height), answerToRow: Math.round(row.top - answer.bottom), rowToNext: Math.round(next.top - row.bottom),
        below: Math.round(vh - next.bottom), sceneToAnswer: scene ? Math.round(answer.top - scene.bottom) : null}
    }
    return out
  }, scrolls)
  assert.deepEqual([r.small, r.outside, r.cut], [[], [], []], label + ' ' + JSON.stringify(r))
  assert.ok(r.wide <= 0, label + ' scrolls sideways by ' + r.wide)
  if (r.sheet) assert.ok(r.sheet[0] >= 0 && r.sheet[1] >= 0 && r.sheet[2] <= r.vw && r.sheet[3] <= r.vh, label + ' sheet ' + r.sheet)
  if (r.card) assert.ok(r.card[1] <= 0, label + ' card runs ' + r.card[1] + ' px below the screen')
  if (r.footer) {
    const f = r.footer
    assert.ok(f.row >= 47.5 && f.answerToRow >= 0 && f.rowToNext >= 0 && f.below >= 0 && (f.sceneToAnswer === null || f.sceneToAnswer >= 0), label + ' footer ' + JSON.stringify(f))
  }
  measured[label] = {...(r.footer ? {footer: r.footer} : {}), ...(r.sheet ? {sheet: r.sheet, sheetScroll: r.sheetScroll} : {}), ...(r.card ? {card: r.card} : {})}
  return r
}

// ---------------------------------------------------------------- players
async function player(browser, name, {w, h, locale, large = false, reduced = true, share = false, clipboard = false}) {
  const touch = w < 500, engine = browser.browserType().name()
  // The game takes its language from the browser, the story page from its address.
  const ctx = await browser.newContext({viewport: {width: w, height: h}, locale, hasTouch: touch, isMobile: touch, serviceWorkers: 'block',
    reducedMotion: reduced ? 'reduce' : 'no-preference', ...(clipboard && engine === 'chromium' ? {permissions: ['clipboard-read', 'clipboard-write']} : {})})
  // The share sheet of the system cannot be driven from here: it is either replaced by a recorder, or absent.
  await ctx.addInitScript(share => {
    if (share) { window.shared = []; Object.defineProperty(navigator, 'share', {configurable: true, value: async data => { window.shared.push(data) }}) }
    else Object.defineProperty(navigator, 'share', {configurable: true, value: undefined})
  }, share)
  const o = {locale, large, reduced}
  follow(ctx)
  await pages.prepare(ctx, o)
  const p = {name, ctx, o, touch, asks: [], replies: [], engine}
  p.watch = page => {
    page.setDefaultTimeout(14000)
    page.on('pageerror', e => errors.push(engine + ' ' + name + ': ' + e.message))
    page.on('console', m => { if (m.type() === 'error') trouble.push(engine + ' ' + name + ' console: ' + m.text().slice(0, 300)) })
    page.on('requestfailed', r => trouble.push(engine + ' ' + name + ' request: ' + r.url().slice(0, 120) + ' ' + r.failure()?.errorText))
    page.on('request', r => { if (new URL(r.url()).pathname === '/_crossings') p.asks.push(r.postDataJSON()) })
    page.on('response', async r => { if (new URL(r.url()).pathname === '/_crossings') try { p.replies.push(await r.json()) } catch {} })
    return page
  }
  await ctx.route('**/*', r => here(r.request().url()) ? r.continue() : r.abort())
  p.page = p.watch(await ctx.newPage())
  p.press = (id, page = p.page) => touch ? page.getByTestId(id).tap() : page.getByTestId(id).click()
  p.uid = async () => (await ctx.cookies()).find(c => c.name === 'witlands_play_' + port)?.value
  return p
}
// A number and its unit are joined by a space that does not break. Read here as a plain space.
const plain = s => s.replace(/ /g, ' ')
const text = async (p, id, page = p.page) => plain(await page.getByTestId(id).innerText())
const until = (p, id, want, page = p.page) => page.waitForFunction(([id, want]) =>
  [...document.querySelectorAll('[data-testid="' + id + '"]')].some(el => el.innerText.replace(/ /g, ' ').includes(want)), [id, want])
/** Sets the ruler by keyboard, from its start at 3.0 m, and locks. */
async function measure(p, tenths) {
  const {page} = p
  await page.getByTestId('survey-lock').waitFor()
  assert.equal(num(await text(p, 'survey-reading')), 3, 'every survey starts at 3.0 m')
  assert.equal(await page.getByTestId('crossing-ghost').count(), 0, 'and shows no estimate')
  await page.getByTestId('survey-ruler').focus()
  let at = 30
  const key = async (name, by) => { await page.keyboard.press(name); at += by }
  while (tenths - at >= 10) await key('PageUp', 10)
  while (at - tenths >= 10) await key('PageDown', -10)
  while (at < tenths) await key('ArrowRight', 1)
  while (at > tenths) await key('ArrowLeft', -1)
  assert.equal(num(await text(p, 'survey-reading')), tenths / 10)
  await p.press('survey-lock')
  await page.getByTestId('survey-answer').waitFor()
  if (!p.o.reduced) await p.press('survey-skip').catch(() => {})
  await page.getByTestId('canal-invite').waitFor()
}
async function openSheet(p) {
  await p.press('canal-invite')
  await p.page.getByRole('dialog').waitFor()
  await p.page.getByTestId('canal-sheet').waitFor()
}
async function closeSheet(p) {
  await p.press('canal-close')
  await p.page.getByTestId('canal-sheet').waitFor({state: 'detached'})
}
/** What the host told this player so far. */
async function told(p, host) {
  if (host) { const uid = await p.uid(); return host.state.log.filter(entry => entry.uid === uid).map(entry => entry.reply) }
  await p.page.waitForTimeout(250)
  return p.replies
}
const blind = replies => replies.every(r => !/span|guess|score|delta|mine|theirs/.test(JSON.stringify(r)))

// The words of one challenge, in the language its invite was made in.
const say = {
  sr: {invite: 'Позови пријатеља', sheet: 'Приватни позив', waitOpen: 'Чекам да пријатељ отвори линк.', ready: 'Позив је спреман', waitShort: 'Чека се пријатељ',
    measuringShort: 'Пријатељ мери', tieShort: 'Нерешено', tie: 'Нерешено · једнако далеко', actual: 'Стварно', you: 'Ти', friend: 'Пријатељ', short: 'прекратко', long: 'предуго',
    longer: n => 'Твоја процена је ' + n + ' m дужа од пријатељеве.', shorter: n => 'Твоја процена је ' + n + ' m краћа од пријатељеве.', rematch: 'Реванш · нови канал',
    rematchReady: 'Реванш те чека', playRematch: 'Играј реванш', seeRematch: 'Погледај реванш', rematchPlayed: 'Реванш је већ одигран.', lockedLine: 'Твоја процена је потврђена',
    title: 'Исти канал, две процене', waitEstimate: 'Чека се пријатељева процена.', closerYou: 'Ти си ближе', closerFriend: 'Пријатељ је ближе', by: n => ' за ' + n + ' m', exact: 'Тачно',
    copied: 'Линк је копиран', select: 'Означи линк изнад и копирај га.', dec: ','},
  en: {invite: 'Invite a friend', sheet: 'Private invite', waitOpen: 'Waiting for your friend to open the link.', ready: 'Invite ready', waitShort: 'Waiting for your friend',
    measuringShort: 'Your friend is measuring', tieShort: 'Tie', tie: 'Tie · equally far off', actual: 'Actual', you: 'You', friend: 'Friend', short: 'too short', long: 'too long',
    longer: n => 'Your estimate is ' + n + ' m longer than your friend\'s.', shorter: n => 'Your estimate is ' + n + ' m shorter than your friend\'s.', rematch: 'Rematch · new canal',
    rematchReady: 'A rematch is waiting', playRematch: 'Play the rematch', seeRematch: 'See the rematch', rematchPlayed: 'The rematch has been played.', lockedLine: 'Your estimate is locked',
    title: 'Same canal, two estimates', waitEstimate: 'Waiting for your friend\'s estimate.', closerYou: 'You were closer', closerFriend: 'Your friend was closer', by: n => ' by ' + n + ' m', exact: 'Exact',
    copied: 'Link copied', select: 'Select the link above to copy it.', dec: '.'},
}
// The friend's own page, before and after the challenge, in the friend's language.
const arrive = {
  en: {title: 'A canal from a friend', start: 'Measure the canal', closerYou: 'You were closer by 0.3 m', rematch: 'Rematch · new canal', tie: 'Tie · equally far off',
    played: 'The rematch has been played.', see: 'See the rematch'},
  bs: {title: 'Kanal od prijatelja', start: 'Izmjeri kanal', closerYou: 'Ti si bliže za 0,3 m', rematch: 'Revanš · novi kanal', tie: 'Neriješeno · jednako daleko',
    played: 'Revanš je već odigran.', see: 'Pogledaj revanš'},
}

// ---------------------------------------------------------------- one invite, played to its rematch by two players
async function flow(browser, host, sender, friend) {
  const engine = browser.browserType().name(), tag = engine + '-' + sender.locale, made = []
  const join = async (name, o) => { const p = await player(browser, name, o); made.push(p); return p }
  const s = say[sender.locale], f = arrive[friend.locale], d = n => String(n).replace('.', s.dec), kept = host?.crossings.size()
  try {
    // The sender measures the story's canal. Nothing is asked of the host.
    const ann = await join('sender', {...sender, share: true, clipboard: true})
    await ann.page.goto(pages.sender(ann.o))
    await measure(ann, 46)
    assert.equal(await text(ann, 'canal-invite-title'), s.invite)
    assert.deepEqual(ann.asks, [], 'no invite exists before it is asked for')
    if (host) assert.equal(host.crossings.size(), kept)
    await inspect(ann.page, tag + ' sender idle')
    await snap(ann.page, tag + '-sender-idle')

    // The tap makes it: one request, one link.
    await openSheet(ann)
    await ann.page.getByTestId('canal-link').waitFor()
    const link = await text(ann, 'canal-link'), token = link.slice(-22)
    assert.match(link, /^http:\/\/127\.0\.0\.1:8333\/\?crossing=[A-Za-z0-9_-]{22}$/)
    assert.deepEqual(ann.asks.map(a => a.op), ['create'])
    assert.deepEqual([Object.keys(ann.asks[0]).sort().join(), ann.asks[0].seed, ann.asks[0].guess, ann.asks[0].locale], ['attempt,guess,locale,op,seed', 0, 4.6, sender.locale])
    assert.equal(await text(ann, 'canal-title'), s.sheet)
    assert.equal(await text(ann, 'canal-status'), s.waitOpen)
    await inspect(ann.page, tag + ' sender link')
    await snap(ann.page, tag + '-sender-link')
    // Share and copy hand over exactly that link.
    await ann.press('canal-share')
    await ann.page.waitForFunction(() => window.shared.length === 1)
    assert.deepEqual(await ann.page.evaluate(() => window.shared[0]), {title: 'Witlands · Petalreach', url: link})
    await ann.press('canal-copy')
    await ann.page.getByTestId('canal-note').waitFor()
    const note = await text(ann, 'canal-note')
    if (engine === 'chromium') {
      assert.equal(note, s.copied)
      assert.equal(await ann.page.evaluate(() => navigator.clipboard.readText()), link)
    } else assert.ok([s.copied, s.select].includes(note), note)
    measured[tag + ' copy'] = note === s.copied ? 'copied' : 'left to select by hand'
    await closeSheet(ann)
    assert.deepEqual([await text(ann, 'canal-invite-title'), await text(ann, 'canal-invite-note')], [s.ready, s.waitShort])
    await inspect(ann.page, tag + ' sender waiting')
    await snap(ann.page, tag + '-sender-waiting')

    // The sender's own browser opening the link stays the sender: the friend's place is not taken.
    const own = ann.watch(await ann.ctx.newPage())
    await own.goto(pages.friend(token, ann.o))
    await own.getByTestId('canal-link').waitFor()
    assert.equal(await own.getByTestId('canal-start').count(), 0)
    assert.equal(await text(ann, 'canal-link', own), link)
    await own.close()

    // The friend opens the link, and is told that an invite exists: nothing of the canal, nothing of the estimate.
    const ben = await join('friend', friend)
    await ben.page.goto(pages.friend(token, ben.o))
    await ben.page.getByTestId('canal-start').waitFor()
    assert.equal(await text(ben, 'canal-title'), f.title)
    assert.doesNotMatch(await ben.page.locator('body').innerText(), /\d[.,]\d/, 'no length anywhere on the page')
    assert.deepEqual(ben.asks.map(a => a.op), ['state'])
    assert.ok(blind(await told(ben, host)))
    await inspect(ben.page, tag + ' friend arrives')
    await snap(ben.page, tag + '-friend-arrives')
    await ben.press('canal-start')
    await ben.page.getByTestId('survey-lock').waitFor()
    assert.equal(await text(ben, 'rail-metres'), d('2.0') + ' m', 'the rail of the sender\'s canal')
    await until(ann, 'canal-invite-note', s.measuringShort)
    assert.ok(blind(await told(ben, host)), 'joining told the friend nothing either')
    await snap(ben.page, tag + '-friend-canal')

    // 5.4 m against 4.6 m on a 5.0 m gap: 0.4 m each, one long and one short. A tie in metres, though the scores are 89 and 88.
    await measure(ben, 54)
    await until(ben, 'canal-invite-title', s.tieShort)
    assert.equal(await text(ben, 'canal-invite-note'), s.friend + ' ' + d('4.6') + ' m (−' + d('0.4') + ' m)')
    await inspect(ben.page, tag + ' friend result')
    await snap(ben.page, tag + '-friend-result')
    await openSheet(ben)
    assert.equal(await text(ben, 'canal-title'), s.tie)
    assert.equal(await text(ben, 'canal-actual'), s.actual + ' ' + d('5.0') + ' m')
    const lines = async (p, id) => (await text(p, id)).split('\n').map(x => x.trim()).filter(Boolean).join(' | ')
    assert.equal(await lines(ben, 'canal-you'), s.you + ' ' + d('5.4') + ' m | ' + d('0.4') + ' m ' + s.long)
    assert.equal(await lines(ben, 'canal-friend'), s.friend + ' ' + d('4.6') + ' m | ' + d('0.4') + ' m ' + s.short)
    assert.equal(await text(ben, 'canal-apart'), s.longer(d('0.8')))
    await inspect(ben.page, tag + ' friend compare')
    await snap(ben.page, tag + '-friend-compare')
    if (!game) assert.equal(await ben.page.evaluate(() => window.completed), 1, 'the screen is told once that the estimate is in')

    // The sender learns it without asking, mirrored.
    await until(ann, 'canal-invite-title', s.tieShort)
    assert.equal(await text(ann, 'canal-invite-note'), s.friend + ' ' + d('5.4') + ' m (+' + d('0.4') + ' m)')
    await openSheet(ann)
    assert.equal(await text(ann, 'canal-title'), s.tie)
    assert.equal(await lines(ann, 'canal-you'), s.you + ' ' + d('4.6') + ' m | ' + d('0.4') + ' m ' + s.short)
    assert.equal(await lines(ann, 'canal-friend'), s.friend + ' ' + d('5.4') + ' m | ' + d('0.4') + ' m ' + s.long)
    assert.equal(await text(ann, 'canal-apart'), s.shorter(d('0.8')))
    await inspect(ann.page, tag + ' sender compare')
    await snap(ann.page, tag + '-sender-compare')

    // A third player holding the link cannot take the place.
    const cy = await join('third', {w: 430, h: 932, locale: 'hr'})
    await cy.page.goto(pages.friend(token, cy.o))
    await until(cy, 'canal-fault', 'Ovaj poziv je već zauzet.')
    assert.equal(await cy.page.getByTestId('canal-start').count(), 0)
    assert.ok(blind(await told(cy, host)))
    await inspect(cy.page, tag + ' third player')
    await snap(cy.page, tag + '-third-player')

    // The friend asks for a rematch: another canal, measured blind.
    assert.equal(await ben.page.getByTestId('canal-rematch').innerText(), s.rematch)
    const before = (await told(ben, host)).length
    await ben.press('canal-rematch')
    await ben.page.getByTestId('survey-lock').waitFor()
    const next = (await told(ben, host)).slice(before).findLast(r => r.ok && r.crossing.round === 1).crossing
    const canal = crossing(next.seed), span = Math.round(canal.span * 10)
    assert.ok(next.seed >= 2 ** 32 && next.token !== token && !('span' in next) && !('mine' in next), JSON.stringify(next))
    assert.equal(num(await text(ben, 'rail-metres')), canal.reference)
    assert.ok(canal.reference !== 2 && canal.span !== 5, 'a fresh rail and a fresh gap: ' + JSON.stringify(canal))
    assert.match(ben.page.url(), new RegExp('crossing=' + next.token))
    await snap(ben.page, tag + '-rematch-canal')

    // The sender is told that a rematch waits, and plays the same canal.
    await until(ann, 'canal-next', s.rematchReady)
    assert.equal(await ann.page.getByTestId('canal-rematch').innerText(), s.playRematch)
    await snap(ann.page, tag + '-sender-rematch-waits')
    await ann.press('canal-rematch')
    await ann.page.getByTestId('survey-lock').waitFor()
    assert.equal(num(await text(ann, 'rail-metres')), canal.reference, 'the same rail for both')

    // The sender locks first, 0.3 m off. The gap is shown to the sender only; the friend still sees nothing.
    const off = span + 3 <= 85 ? span + 3 : span - 3
    await measure(ann, off)
    await until(ann, 'canal-invite-title', s.waitShort)
    assert.equal(await text(ann, 'canal-invite-note'), s.lockedLine)
    await inspect(ann.page, tag + ' rematch sender locked')
    await openSheet(ann)
    assert.equal(await text(ann, 'canal-title'), s.title)
    assert.equal(await text(ann, 'canal-status'), s.waitEstimate)
    assert.equal(await text(ann, 'canal-actual'), s.actual + ' ' + d((span / 10).toFixed(1)) + ' m')
    assert.ok((await text(ann, 'canal-link')).endsWith('crossing=' + next.token))
    await inspect(ann.page, tag + ' rematch sender waits')
    await snap(ann.page, tag + '-rematch-sender-waits')
    await closeSheet(ann)
    assert.ok(blind((await told(ben, host)).slice(before)), 'the rematch told the friend nothing before the friend\'s own lock')

    // The friend is exact. Closer by 0.3 m, said to both.
    await measure(ben, span)
    await until(ben, 'canal-invite-title', s.closerYou)
    await openSheet(ben)
    assert.equal(await text(ben, 'canal-title'), s.closerYou + s.by(d('0.3')))
    assert.equal(await lines(ben, 'canal-you'), s.you + ' ' + d((span / 10).toFixed(1)) + ' m | ' + s.exact)
    await inspect(ben.page, tag + ' rematch friend compare')
    await snap(ben.page, tag + '-rematch-friend-compare')
    await closeSheet(ben)
    await until(ann, 'canal-invite-title', s.closerFriend)
    await snap(ann.page, tag + '-rematch-sender-result')

    // "Done" leads the friend to the invite's page, which now shows the result, in the friend's own language. A reload shows it again.
    await ben.press('survey-next')
    await until(ben, 'canal-title', f.closerYou)
    assert.equal(await ben.page.getByTestId('canal-rematch').innerText(), f.rematch)
    await inspect(ben.page, tag + ' friend back on the invite')
    await snap(ben.page, tag + '-friend-back')
    await ben.page.reload()
    await until(ben, 'canal-title', f.closerYou)
    // The first link still works for the friend: its own result, and the way to the rematch already played.
    const old = ben.watch(await ben.ctx.newPage())
    await old.goto(pages.friend(token, ben.o))
    await until(ben, 'canal-title', f.tie, old)
    assert.equal(await text(ben, 'canal-next', old), f.played)
    assert.equal(await old.getByTestId('canal-rematch').innerText(), f.see)
    await ben.press('canal-rematch', old)
    await until(ben, 'canal-title', f.closerYou, old)
    await old.close()

    // Back on the sender's own survey, the invite made from that estimate is found again, with its result.
    await ann.page.goto(pages.sender(ann.o))
    await ann.page.getByTestId('survey-answer').waitFor()
    await until(ann, 'canal-invite-title', s.tieShort)
    await openSheet(ann)
    assert.equal(await text(ann, 'canal-next'), s.rematchPlayed)
    assert.equal(await ann.page.getByTestId('canal-rematch').innerText(), s.seeRematch)
    await ann.press('canal-rematch')
    await until(ann, 'canal-title', s.closerFriend + s.by(d('0.3')))
    await snap(ann.page, tag + '-sender-restored')
    if (host) {
      const uids = [await ann.uid(), await ben.uid(), await cy.uid()]
      assert.ok(uids.every(Boolean) && new Set(uids).size === 3, 'three browsers are three guests')
      const said = JSON.stringify(host.state.log.map(entry => entry.reply))
      for (const uid of uids) assert.ok(!said.includes(uid), 'no reply names a guest')
    }
    console.log('PASS', tag, 'invite on demand, blind friend, tie in metres, third player refused, rematch on', canal.reference + ' m / ' + canal.span + ' m, restore')
  } catch (e) {
    // What each player was looking at, and what the browsers complained about.
    for (const p of made) await p.page.screenshot({path: resolve(shots, 'failed-' + tag + '-' + p.name + '.png')}).catch(() => {})
    console.log(trouble.slice(-12).join(' | '))
    throw e
  } finally { for (const p of made) await p.ctx.close() }
}

// ---------------------------------------------------------------- what only this file's host can do
async function hardships(browser, host) {
  const engine = browser.browserType().name(), tag = engine + '-hard', made = []
  const join = async (name, o) => { const p = await player(browser, name, o); made.push(p); return p }
  try {
    // An answer lost on the way: the invite exists on the host, the retry gets the same one.
    const dana = await join('lost', {w: 360, h: 740, locale: 'bs', large: true})
    await dana.page.goto(pages.sender(dana.o))
    await measure(dana, 50)
    const size = host.crossings.size()
    host.state.drop = 1
    await openSheet(dana)
    await until(dana, 'canal-fault', 'Lokalni server nije odgovorio.')
    assert.equal(host.crossings.size(), size + 1, 'the host made it')
    assert.equal(await dana.page.getByTestId('canal-link').count(), 0)
    await inspect(dana.page, tag + ' lost answer')
    await snap(dana.page, tag + '-lost-answer')
    await dana.press('canal-retry')
    await dana.page.getByTestId('canal-link').waitFor()
    const creates = dana.asks.filter(a => a.op === 'create'), uid = await dana.uid()
    const answers = host.state.log.filter(e => e.uid === uid && e.ask.op === 'create').map(e => e.reply.crossing.token)
    assert.equal(creates.length, 2)
    assert.deepEqual(creates[0], creates[1], 'the same request again')
    assert.ok(answers.length === 2 && answers[0] === answers[1] && (await text(dana, 'canal-link')).endsWith(answers[0]), 'is the same invite')
    assert.equal(host.crossings.size(), size + 1)
    await closeSheet(dana)

    // A host that no longer knows this browser: said plainly, no retry that cannot help, a reload reconnects.
    const eve = await join('forgotten', {w: 390, h: 844, locale: 'hr'})
    await eve.page.goto(pages.sender(eve.o))
    await measure(eve, 40)
    host.state.people.delete(await eve.uid())
    await openSheet(eve)
    await until(eve, 'canal-fault', 'Osvježi stranicu za ponovno povezivanje.')
    assert.equal(await eve.page.getByTestId('canal-retry').count(), 0)
    await snap(eve.page, tag + '-unknown-browser')
    await eve.page.reload()
    await eve.page.getByTestId('survey-answer').waitFor()
    await openSheet(eve)
    await eve.page.getByTestId('canal-link').waitFor()
    const first = (await text(eve, 'canal-link')).slice(-22)

    // Seven days later the invite has expired, for the friend who opens it and for the sender who waits.
    host.state.skew += CROSSING_LIFETIME + 1000
    const fay = await join('late', {w: 320, h: 568, locale: 'sr', large: true})
    await fay.page.goto(pages.friend(first, fay.o))
    await until(fay, 'canal-fault', 'Овај позив је истекао.')
    assert.equal(await fay.page.getByTestId('canal-start').count(), 0)
    await inspect(fay.page, tag + ' expired link')
    await snap(fay.page, tag + '-expired-link')
    await until(eve, 'canal-fault', 'Ovaj poziv je istekao.')
    assert.equal(await eve.page.getByTestId('canal-link').count(), 0)
    await snap(eve.page, tag + '-expired-for-sender')
    await eve.press('canal-again')                       // and a new one can be made in its place
    await eve.page.getByTestId('canal-link').waitFor()
    assert.notEqual((await text(eve, 'canal-link')).slice(-22), first)
    // A link nobody made.
    await fay.page.goto(pages.friend('A'.repeat(22), fay.o))
    await until(fay, 'canal-fault', 'Овај позив не постоји.')
    await snap(fay.page, tag + '-unknown-link')
    console.log('PASS', tag, 'lost answer retried into one invite, unknown browser, expiry after 7 days, unknown link')
  } finally { for (const p of made) await p.ctx.close() }
}

// ---------------------------------------------------------------- every state, size and language, from canned answers
const sizes = {small: {w: 320, h: 568, large: true}, phone: {w: 390, h: 844}, tall: {w: 430, h: 932}, desk: {w: 1366, h: 768}, wide: {w: 360, h: 740, large: true}}
const states = [
  // [mode, fake, extra query, opens a sheet, what must be on it]
  ['invite', 'waiting', '', true, 'canal-link'], ['invite', 'measuring', '&restore=1', true, 'canal-link'], ['invite', 'win', '&restore=1', true, 'canal-rematch'],
  ['invite', 'offline', '', true, 'canal-retry'], ['challenge', 'tie', '', true, 'canal-rematch'], ['challenge', 'lose', '', true, 'canal-rematch'],
  ['challenge', 'exact', '', true, 'canal-rematch'], ['challenge', 'far', '', true, 'canal-rematch'], ['challenge', 'next', '', true, 'canal-rematch'],
  ['challenge', 'played', '', true, 'canal-rematch'], ['challenge', 'roundwait', '', true, 'canal-link'], ['challenge', 'expired', '', true, 'canal-fault'],
  ['arrival', 'visitor', '', false, 'canal-start'], ['arrival', 'round', '', false, 'canal-start'], ['arrival', 'win', '', false, 'canal-rematch'],
  ['arrival', 'far', '', false, 'canal-rematch'], ['arrival', 'waiting', '', false, 'canal-link'], ['arrival', 'roundwait', '', false, 'canal-link'],
  ['arrival', 'missing', '', false, 'canal-fault'], ['arrival', 'full', '', false, 'canal-fault'], ['arrival', 'revision', '', false, 'canal-fault'],
  ['arrival', 'limit', '', false, 'canal-retry'], ['arrival', 'offline', '', false, 'canal-retry'], ['arrival', 'login', '', false, 'canal-fault'],
]
/** Every length is said to the tenth, like the ruler: 4.0 m too short, never 4 m. */
async function tenths(page, label) {
  for (const id of ['canal-you', 'canal-friend', 'canal-apart']) {
    const said = plain(await page.getByTestId(id).innerText())
    assert.match(said, /\d[.,]\d m/, label + ' ' + id)
    assert.doesNotMatch(said, /(^|[^.,\d])\d+ m/, label + ' ' + id + ' says a length without its tenth: ' + said)
  }
}
async function layout(browser, plan) {
  const engine = browser.browserType().name()
  let count = 0
  for (const [size, locale, pick] of plan) {
    const {w, h, large = false} = sizes[size], touch = w < 500
    const ctx = await browser.newContext({viewport: {width: w, height: h}, hasTouch: touch, isMobile: touch, serviceWorkers: 'block', reducedMotion: 'reduce'})
    follow(ctx)
    await ctx.route('**/*', r => here(r.request().url()) ? r.continue() : r.abort())
    const page = await ctx.newPage()
    page.setDefaultTimeout(12000)
    page.on('pageerror', e => errors.push(engine + ' layout: ' + e.message))
    const press = id => touch ? page.getByTestId(id).tap() : page.getByTestId(id).click()
    try {
      for (const [mode, fake, extra, sheet, expect] of states) {
        if (pick && !pick.includes(fake)) continue
        const label = [engine, size, locale, mode, fake].join(' '), file = [engine, size, locale, mode, fake].join('-')
        await page.goto(origin + '/?fake=' + fake + '&mode=' + mode + extra + '&locale=' + locale + '&reduced=1' + (large ? '&large=1' : '') +
          (mode === 'arrival' ? '&crossing=StoryTokenStoryToken-_' : ''))
        if (mode === 'arrival') {
          await page.getByTestId(expect).waitFor()
          const r = await inspect(page, label)
          if (fake === 'far') await tenths(page, label)
          // An invitation shows all it says without scrolling, on the smallest screen with the largest text.
          if (fake === 'visitor') assert.equal(r.card[2], 0, label + ' scrolls by ' + r.card[2] + ' px')
          await snap(page, file)
        } else {
          await page.getByTestId('canal-invite').waitFor()
          await page.waitForFunction(() => !document.querySelector('[data-testid="canal-invite-title"]').innerText.endsWith('…'))     // its answer is in
          await inspect(page, label + ' row')
          await snap(page, file + '-row')
          if (sheet) {
            await press('canal-invite')
            await page.getByRole('dialog').waitFor()
            await page.getByTestId(expect).waitFor()
            await inspect(page, label + ' sheet')
            if (fake === 'far') await tenths(page, label)
            await snap(page, file + '-sheet')
            await page.keyboard.press('Escape')              // the way out for a keyboard
            await page.getByTestId('canal-sheet').waitFor({state: 'detached'})
          }
        }
        count++
      }
    } finally { await ctx.close() }
  }
  console.log('PASS', engine, 'layout:', count, 'states, each with every control 44 px or more, inside the screen, no label cut, no sideways scroll')
}

// ---------------------------------------------------------------- run
await mkdir(shots, {recursive: true})
if (!game && !(flag('reuse') && existsSync(join(dist, 'index.html')))) await build()
const host = game ? undefined : await storyHost(), served = game ? await gameHost(game) : host
try {
  for (const engine of engines) {
    const browser = await engine.launch({headless: true}), first = engine === engines[0]
    try {
      if (!flag('no-flow')) {
        // Once with the invite made in Serbian by a phone and played on the smallest screen with large text; once from a desktop in English.
        if (first) await flow(browser, host, {w: 390, h: 844, locale: 'sr'}, {w: 320, h: 568, locale: 'en', large: true})
        else await flow(browser, host, {w: 1366, h: 768, locale: 'en'}, {w: 430, h: 932, locale: 'bs', reduced: false})
        if (host && first) await hardships(browser, host)
      }
      if (host && !flag('no-layout')) {
        await layout(browser, first ? [['small', 'sr'], ['small', 'en'], ['small', 'bs'], ['small', 'hr'], ['phone', 'en', ['waiting', 'tie', 'far', 'visitor', 'win']],
          ['tall', 'hr', ['waiting', 'tie', 'far', 'visitor', 'win']], ['desk', 'bs', ['waiting', 'tie', 'far', 'visitor', 'win']], ['wide', 'sr', ['waiting', 'tie', 'far', 'visitor', 'win', 'roundwait']]]
          : [['small', 'sr'], ['phone', 'en', ['waiting', 'tie', 'far', 'visitor', 'win']]])
      }
    } finally { await browser.close() }
  }
  assert.deepEqual(errors, [])
  await writeFile(join(proof, game ? 'game-proof.json' : 'proof.json'), JSON.stringify(measured, null, 1))
  console.log('PASS private crossings on ' + origin + (game ? ' through the whole game' : ' on their own page') + ': ' + shot + ' screenshots in ' + shots)
} finally { await served.close() }
