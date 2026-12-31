// Two real browsers and two scripted guests on a disposable loopback host: 127.0.0.1:8285, in memory.
// Each player picks a hero in the app. The other player then sees that hero and outfit in Duels, Rooms,
// Siege and Crew, can open it, and is led to the shop page of an outfit that is sold. A paid outfit is
// shown only while this test's stand-in for the shop says it is owned. No browser receives another
// player's id or inventory, and the app sends nothing about a player but {role, skin}.
// A third browser, set to Serbian at 320x568 with large text, then looks at the same screens.
//
// Usage: node tests/looks/hosted.mjs [web export folder] [screenshot folder]
// The export is a fresh `expo export --platform web` of the working tree. No account, payment or network.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {mkdir, readFile, realpath, stat, writeFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {extname, resolve, sep} from 'node:path'
import {chromium} from 'playwright'
import {createLocal} from '../../server/local.ts'
import {createRooms} from '../../server/rooms.ts'
import {translate} from '../../src/words.ts'

const PORT = 8285, origin = 'http://127.0.0.1:' + PORT, cookie = 'witlands_looks_' + PORT
const root = await realpath(resolve(process.argv[2] || '.cache/main-commerce/web'))
const shots = resolve(process.argv[3] || '.cache/main-commerce/shots')
await mkdir(shots, {recursive: true})

// ------------------------------------------------------------------ the host
// What the shop has verified, as this test pretends it. Only ids put here own anything: no browser does,
// because a browser on a local host has no shop to be verified by.
const shop = new Map()
const faults = []
const local = createLocal({rights: user => shop.get(user), lookTtl: 1500, onError: e => faults.push(String(e?.stack ?? e))})
const rooms = createRooms({looks: local.looks})
const types = {'.webp': 'image/webp', '.ico': 'image/x-icon', '.html': 'text/html;charset=UTF-8', '.js': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.wasm': 'application/wasm', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2'}
const people = new Set()
const index = (await readFile(resolve(root, 'index.html'), 'utf8')).replace('<head>', '<head><meta name="witlands-local" content="in-memory">')
const server = createServer(async (req, res) => {
  const send = (n, s = '') => { res.writeHead(n); res.end(s) }
  try {
    if (req.headers.host !== '127.0.0.1:' + PORT) return send(403)
    const path = decodeURIComponent(new URL(req.url, origin).pathname)
    res.setHeader('Cache-Control', 'no-store')
    const uid = req.headers.cookie?.split(/; */).find(x => x.startsWith(cookie + '='))?.split('=')[1]
    if (path === '/_play' || path === '/_rooms') {
      if (req.method !== 'POST' || req.headers.origin !== origin || !req.headers['content-type']?.startsWith('application/json')) return send(403)
      if (!people.has(uid)) return send(401)
      let message = ''
      req.setEncoding('utf8')
      for await (const chunk of req) { message += chunk; if (message.length > 262144) return send(413) }
      res.setHeader('Content-Type', 'application/json')
      if (path === '/_rooms') return send(200, JSON.stringify(await rooms.call(uid, JSON.parse(message))))
      const r = await local.call(uid, JSON.parse(message))
      return send(r.status, JSON.stringify(r.body))
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405)
    if (path === '/' || path === '/index.html') {
      if (!people.has(uid)) {
        const id = randomUUID()
        people.add(id)
        res.setHeader('Set-Cookie', cookie + '=' + id + '; Path=/; HttpOnly; SameSite=Strict')
      }
      res.setHeader('Content-Type', types['.html'])
      return send(200, index)
    }
    const file = await realpath(resolve(root, '.' + path)), mime = types[extname(file)]
    if (!file.startsWith(root + sep) || !mime || !(await stat(file)).isFile()) return send(404)
    res.setHeader('Content-Type', mime)
    res.setHeader('Cache-Control', 'private, max-age=1800')
    res.writeHead(200)
    if (req.method === 'HEAD') return res.end()
    createReadStream(file).on('error', () => res.destroy()).pipe(res)
  } catch (e) { if (!res.headersSent) send(e?.code === 'ENOENT' ? 404 : 400); else res.destroy() }
})
await new Promise((ready, fail) => server.once('error', fail).listen(PORT, '127.0.0.1', ready))

// ------------------------------------------------------------------ the players
const browser = await chromium.launch({args: ['--enable-unsafe-swiftshader']})
const errors = [], devices = [], proof = {origin, export: root}
async function device(name, width, height, large, locale = 'en-US') {
  const context = await browser.newContext({viewport: {width, height}, isMobile: true, hasTouch: true, colorScheme: 'dark', locale,
    reducedMotion: large ? 'reduce' : 'no-preference'})
  const p = await context.newPage()
  p.setDefaultTimeout(15000)
  const sent = [], got = []
  p.on('pageerror', e => errors.push(name + ': ' + e.message.slice(0, 200)))
  p.on('request', r => { if (/\/_(play|rooms)$/.test(r.url())) sent.push(r.postDataJSON()) })
  p.on('response', r => {
    if (r.status() >= 400) errors.push([name, r.url().split('/').at(-1), r.status()])
    if (/\/_(play|rooms)$/.test(r.url())) r.text().then(t => got.push(t), () => {})
  })
  // Nothing but this host is ever contacted.
  await p.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort())
  const url = (query = '') => origin + '/?' + [query, large ? 'large=1' : ''].filter(Boolean).join('&')
  const id = t => p.getByTestId(t), tap = t => id(t).tap(), see = t => id(t).waitFor()
  const gone = t => id(t).waitFor({state: 'detached'})
  const choose = t => p.getByRole('button', {name: t, exact: true}).first().tap()
  const label = async t => await id(t).getAttribute('aria-label') ?? ''
  const text = async t => (await id(t).innerText()).trim()
  const call = body => p.evaluate(async body => (await fetch('/_play', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body)})).json(), body)
  const shot = async file => {
    await p.evaluate(() => Promise.all([document.fonts.ready, ...Array.from(document.images, i => i.decode().catch(() => null))]))
    await p.screenshot({path: resolve(shots, file + '.png')})
  }
  /** Every face and sheet button is a full touch target and inside the screen, and the page does not scroll sideways. */
  const fits = async where => assert.deepEqual(await p.evaluate(() => {
    const out = []
    if (document.documentElement.scrollWidth > innerWidth) out.push('the page is wider than the screen')
    for (const el of document.querySelectorAll('[data-testid^="room-face-"],[data-testid^="duel-face-"],[data-testid^="live-face-"],' +
      '[data-testid^="crew-face-"],[data-testid^="crew-capture-face-"],[data-testid="look-close"],[data-testid="look-shop"],[data-testid="live-continue"]')) {
      const r = el.getBoundingClientRect()
      if (r.width < 44 || r.height < 44) out.push(el.dataset.testid + ' is ' + Math.round(r.width) + 'x' + Math.round(r.height))
      if (r.left < 0 || r.right > innerWidth + .5) out.push(el.dataset.testid + ' leaves the screen')
    }
    return out
  }), [], name + ' ' + where)
  /** Open a face and read the sheet. */
  const sheet = async (face, want) => {
    await tap(face)
    await see('look-sheet')
    await p.getByRole('dialog').waitFor({timeout: 3000})      // focus is held inside it and Escape closes it
    assert.deepEqual({who: await text('look-who'), title: await text('look-title'), hero: await text('look-hero'),
      origin: await text('look-origin'), shop: await id('look-shop').count()}, want, name + ' ' + face)
    await fits('sheet of ' + face)
  }
  const home = async () => { await p.goto(url()); await see('map') }
  /** Choose a hero in the app's own wardrobe. The app then tells the server, and tells it only this. */
  const wear = async hero => {
    await choose('Hero')
    await choose(hero)
    const role = hero.toLowerCase()
    const asked = p.waitForRequest(r => r.url().endsWith('/_play') && r.postDataJSON()?.op === 'look.set' && r.postDataJSON().look?.role === role)
    await tap('choose-hero')
    assert.deepEqual((await asked).postDataJSON(), {op: 'look.set', look: {role, skin: 0}})
  }
  await p.goto(url(), {waitUntil: 'domcontentloaded'})
  await see('drop')
  assert.ok(await p.locator('meta[name=witlands-local]').count())
  await tap('drop')
  await see('map')
  const uid = (await context.cookies()).find(c => c.name === cookie).value
  const d = {name, p, uid, sent, got, url, id, tap, see, gone, choose, label, text, call, shot, fits, sheet, home, wear}
  devices.push(d)
  return d
}
/** A player that exists only on the server: it asks exactly what an app would. */
const guest = () => {
  const id = randomUUID()
  return {id, ask: async ask => (await local.call(id, ask)).body, room: ask => rooms.call(id, ask)}
}
const faces = d => d.p.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('[data-testid*="face-"]'),
  e => [e.dataset.testid, e.getAttribute('aria-label')])))
const enterDuel = async (d, code) => {
  await d.p.goto(d.url('duel=' + encodeURIComponent(code)))
  await d.see('duel-entry')
  assert.equal(await d.id('duel-entry').inputValue(), code)
  await d.tap('duel-join')
  await d.see('duel-face-rival')
}
const FLIGHT = {who: 'Rival', title: 'First Flight', hero: 'Barbarian', origin: 'From the First Flight set'}

try {
  const [a, b] = await Promise.all([device('a', 390, 844, false), device('b', 320, 568, true)])
  assert.notEqual(a.uid, b.uid)

  // ---------------------------------------------------------------- each picks a hero in the app
  await Promise.all([a.wear('Mage'), b.wear('Rogue')])
  await Promise.all([a.home(), b.home()])

  // ---------------------------------------------------------------- Duels: each sees the other's choice
  await a.choose('Play'); await a.tap('pick-scale'); await a.tap('mode-duel'); await a.tap('launch'); await a.see('duels')
  await a.tap('duel-later'); await a.see('duel-code')
  const code = await a.text('duel-code')
  await enterDuel(b, code)
  await a.see('duel-face-rival')
  assert.match(await a.label('duel-face-me'), /^You · Mage · Cloudbreak\. /)
  assert.match(await a.label('duel-face-rival'), /^Rival · Rogue · Cloudbreak\. /)
  assert.match(await b.label('duel-face-me'), /^You · Rogue · Cloudbreak\. /)
  assert.match(await b.label('duel-face-rival'), /^Rival · Mage · Cloudbreak\. /)
  await a.fits('duel'); await b.fits('duel')
  await a.shot('01-duel-390'); await b.shot('02-duel-320-large')
  // A free outfit has no shop page. The sheet closes with Escape, with its button and with a tap beside it.
  await a.sheet('duel-face-rival', {who: 'Rival', title: 'Cloudbreak', hero: 'Rogue', origin: 'Starting outfit', shop: 0})
  await a.shot('03-sheet-free-390')
  await a.p.keyboard.press('Escape'); await a.gone('look-sheet')
  await a.sheet('duel-face-me', {who: 'You', title: 'Cloudbreak', hero: 'Mage', origin: 'Starting outfit', shop: 0})
  await a.p.touchscreen.tap(8, 8); await a.gone('look-sheet')
  await b.sheet('duel-face-rival', {who: 'Rival', title: 'Cloudbreak', hero: 'Mage', origin: 'Starting outfit', shop: 0})
  await b.shot('04-sheet-free-320-large')
  await b.tap('look-close'); await b.gone('look-sheet')
  proof.duel = {a: await faces(a), b: await faces(b)}
  console.log('Duels: both players see the hero the other chose in the app')

  // ---------------------------------------------------------------- a verified paid outfit, and the way to its shop page
  const flight = guest(), claim = guest()
  shop.set(flight.id, {owned: ['starter'], at: Date.now()})
  assert.deepEqual((await flight.ask({op: 'look.set', look: {role: 'barbarian', skin: 17}})).look, {role: 'barbarian', skin: 17})
  await enterDuel(a, (await flight.ask({op: 'duel.create', game: 'scale', locale: 'en', sync: false})).duel.code)
  assert.match(await a.label('duel-face-rival'), /^Rival · Barbarian · First Flight\. /)
  await a.shot('05-duel-first-flight-390')
  await a.sheet('duel-face-rival', {...FLIGHT, shop: 1})
  await a.shot('06-sheet-first-flight-390')
  await a.tap('look-shop'); await a.see('storefront')
  await a.shot('07-shop-from-duel-390')
  await a.tap('shop-back'); await a.see('duels'); await a.see('duel-face-rival')
  console.log('Duels: a verified First Flight is shown, opens, leads to the shop and back to the duel')

  // ---------------------------------------------------------------- the same claim without proof is not shown
  assert.deepEqual((await claim.ask({op: 'look.set', look: {role: 'knight', skin: 17}})).look, {role: 'knight', skin: 0})
  const unproven = (await claim.ask({op: 'duel.create', game: 'scale', locale: 'en', sync: false})).duel
  await enterDuel(b, unproven.code)
  assert.match(await b.label('duel-face-rival'), /^Rival · Knight · Cloudbreak\. /)
  assert.deepEqual((await b.call({op: 'duel.state', duel: unproven.id})).duel.rival.look, {role: 'knight', skin: 0})
  await b.sheet('duel-face-rival', {who: 'Rival', title: 'Cloudbreak', hero: 'Knight', origin: 'Starting outfit', shop: 0})
  await b.tap('look-close'); await b.gone('look-sheet')
  const rivalWears = name => b.p.waitForFunction(name => document.querySelector('[data-testid="duel-face-rival"]')
    ?.getAttribute('aria-label')?.includes(name), name, {timeout: 9000})
  // The shop confirms the purchase. The guest sends nothing again: the next looks find it.
  shop.set(claim.id, {owned: ['starter'], at: Date.now()})
  await rivalWears('First Flight')
  await b.shot('08-duel-proof-arrived-320-large')
  // A refund: the record is gone, and so is the outfit.
  shop.delete(claim.id)
  await rivalWears('Cloudbreak')
  console.log('Duels: an unproven paid claim is hidden, appears with proof and goes with a refund')

  // ---------------------------------------------------------------- Rooms
  await a.home(); await a.choose('Play'); await a.tap('pick-scale'); await a.tap('play-room'); await a.tap('room-create'); await a.see('room-code')
  const room = await a.text('room-code')
  await b.p.goto(b.url('room=' + room)); await b.see('room-code-input'); await b.tap('room-join'); await b.see('room-code')
  assert.equal((await flight.room({op: 'join', code: room})).ok, true)
  assert.equal((await claim.room({op: 'join', code: room})).ok, true)
  const names = async d => Promise.all([1, 2, 3, 4].map(n => d.text('room-name-' + n)))
  await a.see('room-name-4'); await b.see('room-name-4')
  assert.deepEqual(await names(a), ['Mage 1', 'Rogue 2', 'Barbarian 3', 'Knight 4'])
  assert.deepEqual(await names(b), ['Mage 1', 'Rogue 2', 'Barbarian 3', 'Knight 4'])
  assert.match(await a.label('room-face-3'), /^Barbarian 3 · Barbarian · First Flight\. /)
  assert.match(await a.label('room-face-4'), /^Knight 4 · Knight · Cloudbreak\. /)
  await a.fits('room'); await b.fits('room')
  await a.shot('09-room-390'); await b.shot('10-room-320-large')
  await b.sheet('room-face-2', {who: 'Rogue 2 · You', title: 'Cloudbreak', hero: 'Rogue', origin: 'Starting outfit', shop: 0})
  await b.tap('look-close'); await b.gone('look-sheet')
  await b.sheet('room-face-3', {...FLIGHT, who: 'Barbarian 3', shop: 1})
  await b.shot('11-room-sheet-320-large')
  await b.tap('look-close'); await b.gone('look-sheet')
  await a.p.setViewportSize({width: 1280, height: 800})
  await a.see('room-name-4'); await a.fits('room on a desktop')
  await a.shot('12-room-desktop')
  await a.p.setViewportSize({width: 390, height: 844})
  // To the shop page of the outfit and back: the room the player was looking at opens again.
  await a.sheet('room-face-3', {...FLIGHT, who: 'Barbarian 3', shop: 1})
  await a.tap('look-shop'); await a.see('storefront')
  await a.tap('shop-back'); await a.see('rooms'); await a.see('room-name-4')
  assert.equal(await a.text('room-code'), room)
  proof.room = {a: await faces(a), b: await faces(b)}
  console.log('Rooms: four seats show their real heroes, the paid one only with proof, at 320 large and on a desktop')

  // A finished room: the winner stands there in their own hero.
  await a.tap('room-back'); await a.tap('play-room'); await a.tap('room-create'); await a.see('room-code')
  const second = await a.text('room-code')
  assert.notEqual(second, room)
  await b.p.goto(b.url('room=' + second)); await b.see('room-code-input'); await b.tap('room-join'); await b.see('room-code')
  await a.see('room-name-2'); await a.tap('room-start')
  for (const d of [a, b]) { await d.tap('room-play'); await d.see('guess'); await d.tap('drop') }
  await a.see('room-winner'); await b.see('room-winner')
  const winner = await a.label('room-winner')
  assert.match(winner, /^(Mage 1|Rogue 2) · Cloudbreak$/)
  assert.equal(await b.label('room-winner'), winner)
  await a.shot('13-room-final-390'); await b.shot('14-room-final-320-large')
  await a.tap('room-winner'); await a.see('look-sheet')
  assert.equal(await a.text('look-hero'), winner.startsWith('Mage') ? 'Mage' : 'Rogue')
  await a.tap('look-close'); await a.gone('look-sheet')
  proof.winner = winner
  console.log('Rooms: the finished room shows the winner as', winner)

  // ---------------------------------------------------------------- Siege: line-ups before, result after
  await a.home(); await a.choose('Crew'); await a.see('crew-live'); await a.choose('Siege'); await a.tap('live-1'); await a.see('live-join')
  assert.equal((await flight.ask({op: 'siege.join', size: 1})).match.status, 'lobby')      // the guest waits for a rival
  await a.tap('live-join'); await a.see('live-cast')
  const intro = await faces(a)
  await a.shot('15-siege-intro-390')
  assert.match(intro['live-face-0'], /^Rivals · Barbarian · First Flight\. /)
  assert.match(intro['live-face-1'], /^You · Mage · Cloudbreak\. /)
  proof.siegeIntro = intro
  // While that battle runs its minute, the other player waits alone in a lobby: own face, one open seat.
  await b.home(); await b.choose('Crew'); await b.see('crew-live'); await b.choose('Siege'); await b.tap('live-1'); await b.tap('live-join')
  await b.see('live-cast')
  assert.match(await b.label('live-face-0'), /^You · Rogue · Cloudbreak\. /)
  assert.equal(await b.p.getByLabel('Open seat').count(), 1)
  await b.fits('siege lobby'); await b.shot('16-siege-lobby-320-large')
  // In a lobby the sheet never offers the shop: leaving would give up a seat in a battle about to start.
  await b.sheet('live-face-0', {who: 'You', title: 'Cloudbreak', hero: 'Rogue', origin: 'Starting outfit', shop: 0})
  await b.tap('look-close'); await b.gone('look-sheet')
  await b.tap('live-leave'); await b.see('siege-lobby')
  await a.id('live-result').waitFor({timeout: 90000})
  assert.equal(await a.text('live-result-title'), 'Draw')
  const result = await faces(a)
  assert.match(result['live-face-0'], /^Rivals · Barbarian · First Flight\. /)
  assert.match(result['live-face-1'], /^You · Mage · Cloudbreak\. /)
  await a.fits('siege result'); await a.shot('17-siege-result-390')
  await a.sheet('live-face-1', {who: 'You', title: 'Cloudbreak', hero: 'Mage', origin: 'Starting outfit', shop: 0})
  await a.tap('look-close'); await a.gone('look-sheet')
  await a.sheet('live-face-0', {...FLIGHT, who: 'Rivals', shop: 1})
  await a.shot('18-siege-result-sheet-390')
  await a.tap('look-shop'); await a.see('storefront')
  await a.tap('shop-back')
  await a.p.locator('[data-testid="siege-lobby"],[data-testid="live-siege"]').first().waitFor()
  proof.siegeReturn = await a.id('siege-lobby').count() ? 'siege-lobby' : 'live-siege'
  assert.equal((await a.call({op: 'hello'})).siege, null, 'the battle is over for the server too')
  console.log('Siege: line-ups in the countdown and on the result, shop only after the battle; back from the shop lands on', proof.siegeReturn)

  // ---------------------------------------------------------------- Crew: members and captures
  for (const d of [a, b]) { await d.home(); await d.choose('Crew'); await d.see('crew-live'); await d.tap('crew-live'); await d.see('map') }
  const [ra, rb] = await Promise.all([a, b].map(d => d.call({op: 'war.state', as: 'traveller'})))
  assert.deepEqual([rb.realm, rb.me.crew], [ra.realm, ra.me.crew])
  assert.equal((await flight.ask({op: 'war.join', crew: ra.me.crew, as: 'traveller'})).realm, ra.realm)
  await a.choose('Crew'); await a.see('crew-face-2')
  await b.choose('Crew'); await b.see('crew-face-2')
  const crewA = await faces(a), crewB = await faces(b)
  assert.match(crewA['crew-face-0'], /^You · Mage · Cloudbreak\. /)
  assert.match(crewA['crew-face-1'], /^Crew mate · Rogue · Cloudbreak\. /)
  assert.match(crewA['crew-face-2'], /^Crew mate · Barbarian · First Flight\. /)
  assert.match(crewB['crew-face-0'], /^Crew mate · Mage · Cloudbreak\. /)
  assert.match(crewB['crew-face-1'], /^You · Rogue · Cloudbreak\. /)
  await a.fits('crew'); await b.fits('crew')
  await a.shot('19-crew-members-390')
  await a.sheet('crew-face-2', {...FLIGHT, who: 'Crew mate', shop: 1})
  await a.tap('look-close'); await a.gone('look-sheet')
  // A real attack from the app. Whether one drop takes the hex is the game's business: if it does, the
  // capture carries what the attacker wore.
  await a.choose('Map'); await a.see('map'); await a.tap('attack'); await a.see('drop'); await a.tap('drop'); await a.see('map')
  const played = (await a.call({op: 'war.state', as: 'traveller'})).captures ?? []
  proof.realCapture = played
  if (played.length) assert.deepEqual(played.map(c => [c.crew, c.look]), [[ra.me.crew, {role: 'mage', skin: 0}]])
  // FIXTURE, not play: one more capture is written into the realm as a First Flight wearer would leave it,
  // so the list and its flag can be looked at. The server still checks it on the way out.
  const doc = await local.store.doc('realm', ra.realm)
  const hex = ra.world.crews[ra.me.crew].visible[0]
  const seeded = {at: Date.now(), hex, crew: ra.me.crew, look: {role: 'barbarian', skin: 17}, user: flight.id, owned: ['starter']}
  assert.equal(await local.store.commit({docs: [{...doc, data: {...doc.data, captures: [...(doc.data.captures ?? []), seeded]}}]}), 'ok')
  await a.choose('Crew'); await a.see('crew-captures')
  // The app hears of it with its next look at the realm; the newest capture is listed first.
  await a.p.waitForFunction(() => document.querySelector('[data-testid="crew-capture-face-0"]')?.getAttribute('aria-label')?.includes('First Flight'),
    null, {timeout: 9000})
  assert.match(await a.label('crew-capture-face-0'), / · Barbarian · First Flight\. /)
  if (played.length) assert.match(await a.label('crew-capture-face-1'), / · Mage · Cloudbreak\. /)
  assert.deepEqual((await a.call({op: 'war.state', as: 'traveller'})).captures.at(-1), {at: seeded.at, hex, crew: ra.me.crew, look: seeded.look})
  await a.id('crew-captures').scrollIntoViewIfNeeded()
  await a.fits('crew captures'); await a.shot('20-crew-captures-390')
  await a.sheet('crew-capture-face-0', {...FLIGHT, who: await a.p.getByTestId('crew-capture-0').locator('div[dir="auto"]').first().innerText(), shop: 1})
  await a.tap('look-shop'); await a.see('storefront'); await a.tap('shop-back'); await a.see('crew-members')
  await b.home(); await b.choose('Crew'); await b.see('crew-live'); await b.tap('crew-live'); await b.see('map')
  await b.choose('Crew'); await b.see('crew-captures')
  await b.id('crew-members').scrollIntoViewIfNeeded()
  await b.fits('crew'); await b.shot('21-crew-members-320-large')
  await b.id('crew-captures').scrollIntoViewIfNeeded()
  await b.fits('crew captures'); await b.shot('22-crew-captures-320-large')
  proof.crew = {a: crewA, b: crewB}
  console.log('Crew: members and captures show real heroes; real capture by play:', played.length ? 'yes' : 'no (the drop did not take the hex)')

  // ---------------------------------------------------------------- the same in Serbian, 320x568, large text
  // A third player whose phone is set to Serbian. The expected words come from the app's own dictionary.
  const sr = text => translate('sr', text), VIEW = '. Погледај одећу'
  const c = await device('c', 320, 568, true, 'sr-RS')
  await enterDuel(c, (await flight.ask({op: 'duel.create', game: 'scale', locale: 'en', sync: false})).duel.code)
  assert.equal(await c.label('duel-face-me'), `${sr('You')} · ${sr('Knight')} · Cloudbreak${VIEW}`)
  assert.equal(await c.label('duel-face-rival'), `${sr('Rival')} · ${sr('Barbarian')} · ${sr('First Flight')}${VIEW}`)
  await c.fits('duel in Serbian'); await c.shot('23-duel-320-large-sr')
  await c.sheet('duel-face-rival', {who: sr('Rival'), title: sr('First Flight'), hero: sr('Barbarian'), origin: 'Из комплета Први лет', shop: 1})
  assert.equal(await c.label('look-close'), 'Затвори')
  assert.ok((await c.text('look-shop')).includes(sr('Preview in shop')))
  await c.shot('24-sheet-320-large-sr')
  await c.tap('look-close'); await c.gone('look-sheet')
  // The fifth seat of the first room.
  await c.p.goto(c.url('room=' + room)); await c.see('room-code-input'); await c.tap('room-join'); await c.see('room-name-5')
  assert.deepEqual(await Promise.all([1, 2, 3, 4, 5].map(n => c.text('room-name-' + n))),
    ['Mage', 'Rogue', 'Barbarian', 'Knight', 'Knight'].map((hero, n) => sr(hero) + ' ' + (n + 1)))
  await c.fits('room in Serbian'); await c.shot('25-room-320-large-sr')
  await c.id('room-face-5').scrollIntoViewIfNeeded()
  await c.fits('room in Serbian, last seats'); await c.shot('26-room-seats-320-large-sr')
  // A Siege lobby.
  await c.home(); await c.choose(sr('Crew')); await c.see('crew-live'); await c.choose(sr('Siege')); await c.tap('live-1'); await c.tap('live-join')
  await c.see('live-cast')
  assert.equal(await c.label('live-face-0'), `${sr('You')} · ${sr('Knight')} · Cloudbreak${VIEW}`)
  assert.equal(await c.p.getByLabel('Слободно место').count(), 1)
  await c.fits('siege lobby in Serbian'); await c.shot('27-siege-lobby-320-large-sr')
  await c.tap('live-leave'); await c.see('siege-lobby')
  // The crew page of the shared realm.
  await c.home(); await c.choose(sr('Crew')); await c.see('crew-live'); await c.tap('crew-live'); await c.see('map')
  await c.choose(sr('Crew')); await c.see('crew-members')
  const crewC = await faces(c)
  assert.ok(Object.values(crewC).includes(`${sr('You')} · ${sr('Knight')} · Cloudbreak${VIEW}`), JSON.stringify(crewC))
  await c.fits('crew in Serbian'); await c.shot('28-crew-320-large-sr')
  proof.serbian = {crew: crewC}
  console.log('Serbian at 320x568 with large text: duel, sheet, room of five, Siege lobby and crew fit the screen')

  // ---------------------------------------------------------------- nobody learned who anybody is
  const ids = {a: a.uid, b: b.uid, c: c.uid, flight: flight.id, claim: claim.id}
  for (const d of devices) {
    const answers = d.got.join('\n'), asked = JSON.stringify(d.sent)
    for (const [who, id] of Object.entries(ids)) {
      assert.ok(id === d.uid || !answers.includes(id), `${d.name} was sent the account id of ${who}`)
      assert.ok(!asked.includes(id), `the app of ${d.name} sent the account id of ${who}`)
    }
    assert.doesNotMatch(answers, /"owned"|"starter"|"checked|plus-month|plus-year|divine-|monthly-/, d.name + ' was sent an inventory')
    const told = d.sent.filter(x => x?.op === 'look.set')
    assert.ok(told.length >= (d === c ? 1 : 2), 'the look is sent at the start and after a change')
    for (const x of told) assert.deepEqual([Object.keys(x).sort(), Object.keys(x.look).sort()], [['look', 'op'], ['role', 'skin']])
    proof[d.name + 'Sent'] = {requests: d.sent.length, answers: d.got.length, looks: told.map(x => x.look)}
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(faults, [])
  await writeFile(resolve(shots, 'proof.json'), JSON.stringify(proof, null, 2) + '\n')
  console.log('PASS public looks on a real local host: 3 browsers (390x844 en, 320x568 large en and sr, reduced motion) and 2 scripted guests')
} catch (e) {
  for (const d of devices) {
    console.log(d.name, (await d.p.locator('body').innerText().catch(() => '')).slice(-500))
    await d.p.screenshot({path: resolve(shots, 'error-' + d.name + '.png')}).catch(() => {})
  }
  console.log('page errors', errors, 'server faults', faults)
  throw e
} finally {
  await browser.close()
  server.close()
}
