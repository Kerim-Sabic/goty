// Public looks: what one player may see of another. A hero and an outfit, checked against the
// shop's own record every time somebody looks, and never a name, an id, an inventory or a save.
//
// The engine tests run twice: on the local in-memory server (createLocal, the mock the app and
// the QA host use) and on the real SQL (play_looks from the looks migration, on the scratch
// PostgreSQL of server/testkit.mjs). Without a scratch database the SQL half is skipped and says so.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rng, seedFor} from '../packages/game-core/common.ts'
import {roles} from '../packages/game-core/progress.ts'
import {LOOK_PROOF_MS, SKINS, fallbackLook, lookOf, lookProduct, publicLook, readLook} from '../packages/game-core/publicLook.ts'
import {CAPTURES} from '../server/engine.ts'
import {createLocal} from '../server/local.ts'
import {LOOK_RETRY_MS, LOOK_TTL_MS, lookResolver} from '../server/looks.ts'
import {createRooms} from '../server/rooms.ts'
import {sqlLooks} from '../server/supabase.ts'
import {DAY, T0, fakes, openSql, u} from '../server/testkit.mjs'

const TTL = LOOK_TTL_MS + 1
const finish = (t, score) => ({op: 'round.finish', key: t.key, moves: {seed: t.seed, score}})
const alias = (w, id) => 'p' + seedFor(w.seed, id).toString(36)
/** The neutral hex a crew can attack from the first minute. */
const starter = (w, crew) => w.crews[crew].visible.find(id => w.tiles[id].owner === null)
const everyId = Object.values(u)
/** No account id, and nothing of what a player owns, in anything sent to a player. */
const clean = (...sent) => cleanFor(null, ...sent)
/** The same for an answer that names its own reader, as a finished War round does: nobody else is named. */
function cleanFor(own, ...sent) {
  const text = JSON.stringify(sent)
  for (const id of everyId) assert.ok(id === own || !text.includes(id), 'an account id was sent')
  assert.doesNotMatch(text, /owned|starter|divine-|monthly-|plus-|checked|"user"|"save"/)
  JSON.stringify(sent, (key, value) => {
    if (key === 'look' && value) assert.deepEqual(Object.keys(value).sort(), ['role', 'skin'])
    return value
  })
}

// ------------------------------------------------------------------ the two servers
const sql = await openSql()
test.after(async () => { await sql.close?.() })
let ready
/** The scratch database gets the two migrations the looks rest on, once. */
const migrated = () => ready ??= (async () => {
  for (const file of ['20261231200000_save_and_store', '20270101003000_public_looks']) {
    await sql.admin.query(readFileSync(new URL(`../supabase/migrations/${file}.sql`, import.meta.url), 'utf8'))
  }
})()
const stores = [{
  name: 'memory',
  async fresh() {
    let at = T0
    const clock = {now: () => at, tick: ms => { at += ms; return at }}
    const shop = new Map(), errors = []
    const local = createLocal({now: clock.now, random: rng(7), registry: fakes, small: true,
      rights: user => shop.get(user), onError: e => errors.push(e)})
    const call = async (user, ask) => {
      const reply = await local.call(user, ask)
      if (reply.status === 500) throw errors.at(-1) ?? new Error('server error')
      return reply
    }
    return {clock, call, as: user => async ask => (await call(user, ask)).body, store: local.store, looks: local.looks, errors, local,
      grant: async (user, owned, when = at) => { shop.set(user, {owned, at: when}) },
      revoke: async user => { shop.delete(user) }}
  },
}, sql.skip ? {name: 'sql', skip: sql.skip} : {
  name: 'sql',
  async fresh() {
    await migrated()
    const s = await sql.fresh()
    return {...s, looks: s.engine.looks,
      grant: (user, owned, when = s.clock.now()) => sql.admin.query(`insert into public.store_snapshots (user_id, owned, checked_ms)
        values ($1, $2, $3) on conflict (user_id) do update set owned = excluded.owned, checked_ms = excluded.checked_ms`, [user, owned, when]),
      revoke: user => sql.admin.query('delete from public.store_snapshots where user_id = $1', [user])}
  },
}]
const it = (name, fn) => { for (const b of stores) test(`${b.name}: ${name}`, {skip: b.skip}, async () => fn(await b.fresh())) }

// ------------------------------------------------------------------ the rule itself
test('a look is exactly a known hero and a whole outfit number', () => {
  for (const role of roles) for (let skin = 0; skin < SKINS; skin++) assert.deepEqual(readLook({role, skin}), {role, skin})
  const refused = [undefined, null, 'mage', 3, true, [], ['mage', 2], {}, {role: 'mage'}, {skin: 2}, {role: 'king', skin: 0},
    {role: 'Mage', skin: 0}, {role: ['mage'], skin: 0}, {role: 'mage', skin: SKINS}, {role: 'mage', skin: -1}, {role: 'mage', skin: 1.5},
    {role: 'mage', skin: '2'}, {role: 'mage', skin: null}, {role: 'mage', skin: NaN}, {role: 'mage', skin: Infinity},
    {role: 'mage', skin: 2, owned: ['starter']}, {role: 'mage', skin: 2, name: 'Ann'}, {role: 'mage', skin: 2, id: u.ann},
    JSON.parse('{"role":"mage","skin":2,"__proto__":{"owned":["starter"]}}'), Object.create({role: 'mage', skin: 2})]
  for (const value of refused) assert.equal(readLook(value), undefined, JSON.stringify(value))
  // What comes back is a new object with the two fields and nothing a caller smuggled in.
  const given = {role: 'rogue', skin: 3}
  assert.notEqual(readLook(given), given)
  assert.deepEqual(lookOf({role: 'rogue', skin: 3, owned: ['starter'], history: [1]}), {role: 'rogue', skin: 3})
  assert.deepEqual(lookOf({role: 'pirate', skin: 99}), {role: 'knight', skin: 0}, 'a broken save shows the first hero')
})

test('free outfits pass as chosen, a paid one only with the shop\'s proof, and only its own hero', () => {
  const now = Date.UTC(2026, 11, 31, 10), proof = (owned, ago = 0) => ({owned, at: now - ago})
  const see = (role, skin, p) => publicLook({role, skin}, p, now)?.skin
  for (const role of roles) for (let skin = 0; skin < 4; skin++) assert.equal(see(role, skin, undefined), skin)
  for (const role of roles) for (let skin = 4; skin < SKINS; skin++) {
    assert.equal(see(role, skin, undefined), 0, 'no record of ownership')
    assert.equal(see(role, skin, proof([])), 0, 'owns nothing')
    assert.equal(see(role, skin, proof(['season', 'deluxe', 'festival', 'comet', 'capital-sun'])), 0, 'owns other things')
  }
  // The shop exclusive belongs to one hero.
  for (const role of roles) for (const other of roles) assert.equal(see(role, 4, proof(['divine-' + other])), role === other ? 4 : 0)
  // First Flight dresses all four.
  for (const role of roles) assert.equal(see(role, 17, proof(['starter'], 400 * DAY)), 17, 'a purchase does not lapse with time')
  // A claimed monthly look stays, for the hero it was made for.
  for (let month = 0; month < 12; month++) for (const role of roles) {
    assert.equal(see(role, 5 + month, proof(['monthly-' + month], 400 * DAY)), role === roles[month % 4] ? 5 + month : 0)
    assert.equal(see(role, 5 + month, proof(['monthly-' + (month + 1) % 12])), 0, 'another month was claimed')
  }
  // This month's look on a running subscription: December is the barbarian's, and the check must be recent.
  for (const plan of ['plus-month', 'plus-year']) {
    assert.equal(see('barbarian', 16, proof([plan])), 16)
    assert.equal(see('barbarian', 16, proof([plan], LOOK_PROOF_MS)), 16)
    assert.equal(see('barbarian', 16, proof([plan], LOOK_PROOF_MS + 1)), 0, 'checked more than a day ago')
    assert.equal(see('barbarian', 16, proof([plan], -61_000)), 0, 'a check from the future is not a check')
    assert.equal(see('rogue', 15, proof([plan])), 0, 'last month, never claimed')
    assert.equal(see('knight', 16, proof([plan])), 0, 'not the hero this look was made for')
  }
  // Whatever stands in for a record that is not one proves nothing, and never throws.
  for (const junk of [null, {}, {owned: 'starter', at: now}, {owned: [['starter']], at: now}, {owned: [{id: 'starter'}], at: now},
    {owned: ['STARTER', ' starter', 'starter '], at: now}]) assert.equal(see('mage', 17, junk), 0, JSON.stringify(junk))
  assert.equal(see('mage', 17, {owned: ['starter'], at: NaN}), 17, 'a one-time purchase needs no date')
  assert.equal(publicLook({role: 'mage', skin: 17, owned: ['starter']}, proof(['starter']), now), undefined, 'a claim with baggage is no claim')
  assert.deepEqual(publicLook({role: 'mage', skin: 17}, proof([]), now), {role: 'mage', skin: 0}, 'the hero stays, the outfit goes')
})

test('a seat without a look gets a hero by its number, and an outfit leads to the page that sells it', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 7, 19].map(n => fallbackLook(n).role), ['knight', 'mage', 'rogue', 'barbarian', 'knight', 'barbarian', 'barbarian'])
  for (const n of [-1, -5, 1.5, NaN, Infinity, undefined]) assert.ok(roles.includes(fallbackLook(n).role) && fallbackLook(n).skin === 0)
  assert.deepEqual([0, 3, 4, 5, 16, 17].map(skin => lookProduct({role: 'mage', skin})), [undefined, undefined, 'divine-mage', 'plus-month', 'plus-month', 'starter'])
})

test('the resolver asks once while it remembers, again afterwards, and rests when the source fails', async () => {
  let at = 1000, down = false
  const asked = [], heard = []
  const rows = {a: {look: {role: 'mage', skin: 1}}, b: {look: {role: 'mage', skin: 17}, owned: ['starter'], at: 1000},
    c: {look: {role: 'mage', skin: 17}}, d: {look: {role: 'mage', skin: 2, owned: ['starter']}}}
  const source = async users => {
    asked.push(users)
    if (down) throw new Error('database away')
    return Object.fromEntries(users.filter(x => rows[x]).map(x => [x, rows[x]]))
  }
  const looks = lookResolver(source, {now: () => at, ttl: 500, onError: e => heard.push(e.message)})
  const all = ['a', 'b', 'c', 'd', 'e', '', null, undefined, 'a', '__proto__', 'constructor']
  const first = await looks.of(all)
  assert.deepEqual([...first], [['a', {role: 'mage', skin: 1}], ['b', {role: 'mage', skin: 17}], ['c', {role: 'mage', skin: 0}]])
  assert.deepEqual(asked, [['a', 'b', 'c', 'd', 'e', '__proto__', 'constructor']], 'one question, each player once, nobody without an id')
  at += 499
  assert.deepEqual([...await looks.of(all)], [...first])
  assert.equal(asked.length, 1, 'remembered')
  rows.b = {look: {role: 'mage', skin: 17}}                    // refunded
  looks.drop('a')
  await looks.of(all)
  assert.deepEqual(asked[1], ['a'], 'only the player who chose again is asked about')
  at += 1
  assert.deepEqual((await looks.of(['b'])).get('b'), {role: 'mage', skin: 0}, 'the refund shows when the memory ends')
  // The source fails: nobody is shown unchecked, one error is reported, and the source is left alone for a while.
  down = true
  at += 500
  assert.deepEqual([...await looks.of(['a', 'b'])], [])
  assert.deepEqual([...await looks.of(['a', 'b'])], [])
  assert.deepEqual([heard, asked.length], [['database away'], 4])
  down = false
  at += LOOK_RETRY_MS - 1
  assert.deepEqual([...await looks.of(['a'])], [])
  at += 1
  assert.deepEqual([...await looks.of(['a'])], [['a', {role: 'mage', skin: 1}]])
  // A logger that throws changes nothing.
  const frail = lookResolver(async () => { throw new Error('x') }, {onError: () => { throw new Error('logger') }})
  assert.deepEqual([...await frail.of(['a'])], [])
})

test('a database from before the looks migration simply has no looks', async () => {
  const calls = []
  const absent = code => sqlLooks(async (fn, args) => { calls.push([fn, args]); throw new Error('play_looks: ' + code + ' not found') })
  for (const code of ['PGRST202', '42883']) {
    const source = absent(code)
    assert.deepEqual([await source(['a']), await source(['a', 'b'])], [{}, {}])
  }
  assert.equal(calls.length, 2, 'asked once per server, not on every poll')
  assert.deepEqual(calls[0], ['play_looks', {players: ['a']}])
  await assert.rejects(sqlLooks(async () => { throw new Error('play_looks: 57014 canceling statement') })(['a']), /57014/)
  assert.deepEqual(await sqlLooks(async () => { throw new Error('never asked') })([]), {})
})

// ------------------------------------------------------------------ the server
it('shows both players of a duel the hero and outfit each chose, and names nobody', async s => {
  const ann = s.as(u.ann), bob = s.as(u.bob)
  assert.deepEqual(await ann({op: 'look.set', look: {role: 'mage', skin: 2}}), {ok: true, now: T0, look: {role: 'mage', skin: 2}})
  await bob({op: 'look.set', look: {role: 'rogue', skin: 3}})
  const made = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
  assert.deepEqual([made.me.look, made.rival], [{role: 'mage', skin: 2}, null])
  const joined = (await bob({op: 'duel.join', code: made.code})).duel
  assert.deepEqual([joined.me.look, joined.rival.look], [{role: 'rogue', skin: 3}, {role: 'mage', skin: 2}])
  const seen = (await ann({op: 'duel.state', duel: made.id})).duel
  assert.deepEqual([seen.me.look, seen.rival.look], [{role: 'mage', skin: 2}, {role: 'rogue', skin: 3}])
  // A change of outfit is seen at the rival's next poll, and by the player at once.
  assert.deepEqual((await bob({op: 'look.set', look: {role: 'knight', skin: 0}})).look, {role: 'knight', skin: 0})
  assert.deepEqual((await ann({op: 'duel.state', duel: made.id})).duel.rival.look, {role: 'knight', skin: 0})
  // The looks ride along on every answer that carries the duel, to the end.
  const ta = await ann({op: 'duel.start', duel: made.id}), tb = await bob({op: 'duel.start', duel: made.id})
  s.clock.tick(5000)
  const fa = await ann(finish(ta.ticket, 70)), fb = await bob(finish(tb.ticket, 90))
  assert.deepEqual([fb.duel.state, fb.duel.winner, fb.duel.me.look, fb.duel.rival.look], ['done', 1, {role: 'knight', skin: 0}, {role: 'mage', skin: 2}])
  const again = await ann(finish(ta.ticket, 70))
  assert.deepEqual([again.repeat, again.duel.rival.look], [true, {role: 'knight', skin: 0}], 'the stored result is shown with the looks of now')
  clean(made, joined, seen, ta, tb, fa, fb, again)
  assert.deepEqual(s.errors, [])
})

it('sends nothing about looks while nobody chose one, exactly as before looks existed', async s => {
  const ann = s.as(u.ann), bob = s.as(u.bob)
  const made = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
  const joined = (await bob({op: 'duel.join', code: made.code})).duel
  const match = (await ann({op: 'siege.join', size: 1})).match, both = (await bob({op: 'siege.join', size: 1})).match
  const a = await ann({op: 'war.join', crew: 0}), b = await bob({op: 'war.join', crew: 0})
  const t = (await ann({op: 'war.attack', hex: starter(a.world, 0)})).ticket
  s.clock.tick(5000)
  const won = await ann(finish(t, 100))
  assert.equal(won.war.captured, true)
  const room = await createRooms({looks: s.looks}).call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5})
  for (const sent of [made, joined, match, both, a, b, room.room.standings, await bob({op: 'hello'})]) assert.doesNotMatch(JSON.stringify(sent), /look/)
  // The capture is remembered without a look: there was none to remember.
  assert.deepEqual(won.war.captures, [{at: T0 + 5000, hex: t.hex, crew: 0}])
  assert.equal(won.war.looks, undefined)
})

it('takes only a hero and an outfit number, and keeps nothing of a refused request', async s => {
  const refused = [undefined, null, 'mage', 3, [], ['mage', 2], {}, {role: 'mage'}, {skin: 2}, {role: 'king', skin: 0}, {role: 'Mage', skin: 0},
    {role: 'mage', skin: SKINS}, {role: 'mage', skin: -1}, {role: 'mage', skin: 1.5}, {role: 'mage', skin: '2'}, {role: 'mage', skin: null},
    {role: 'mage', skin: 2, owned: ['starter']}, {role: 'mage', skin: 17, proof: true}, {role: 'mage', skin: 2, name: 'Ann'}, {role: ['mage'], skin: 2}]
  for (const look of refused) {
    const reply = await s.call(u.ann, {op: 'look.set', look})
    assert.deepEqual([reply.status, reply.body.error], [400, 'bad_request'], JSON.stringify(look))
  }
  for (const extra of [{owned: ['starter']}, {save: {skin: 17, owned: ['starter']}}, {user: u.bob}, {as: 'bob'}, {skin: 17}]) {
    const reply = await s.call(u.ann, {op: 'look.set', look: {role: 'mage', skin: 2}, ...extra})
    assert.deepEqual([reply.status, reply.body.error], [400, 'bad_request'], JSON.stringify(extra))
  }
  assert.equal(await s.store.doc('player', u.ann), null, 'a refused look writes nothing')
  assert.deepEqual(await s.store.looks([u.ann]), {})
  assert.equal((await s.call(null, {op: 'look.set', look: {role: 'mage', skin: 2}})).status, 401, 'nobody without a session has a look')
  // What is kept of an accepted one: the two fields, in the player's own document, and no more.
  await s.as(u.ann)({op: 'look.set', look: {role: 'mage', skin: 17}})
  const kept = await s.store.doc('player', u.ann)
  assert.deepEqual([kept.data.look, kept.v], [{role: 'mage', skin: 17}, 1])
  await s.as(u.ann)({op: 'look.set', look: {role: 'mage', skin: 17}})
  assert.equal((await s.store.doc('player', u.ann)).v, 1, 'choosing the same look again writes nothing')
  assert.deepEqual(await s.store.looks([u.ann, u.bob]), {[u.ann]: {look: {role: 'mage', skin: 17}}}, 'the claim is stored as made; what is shown is decided on reading')
})

it('shows a paid outfit only while the shop itself says it is owned, and hides it again after a refund', async s => {
  const ann = s.as(u.ann), bob = s.as(u.bob)
  const made = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
  await bob({op: 'duel.join', code: made.code})
  const seen = async () => (await bob({op: 'duel.state', duel: made.id})).duel.rival.look
  const wear = async (role, skin) => (await ann({op: 'look.set', look: {role, skin}})).look.skin
  // No record at the shop: the hero is shown in the first outfit, to the player's own app too.
  assert.equal(await wear('mage', 17), 0)
  assert.deepEqual(await seen(), {role: 'mage', skin: 0})
  // The purchase is verified a moment later. Nothing is sent again: the next look finds it.
  await s.grant(u.ann, ['starter'])
  s.clock.tick(TTL)
  assert.deepEqual(await seen(), {role: 'mage', skin: 17})
  const now = s.clock.now(), hour = 3_600_000
  for (const [role, skin, owned, ago, shown] of [
    ['knight', 4, ['divine-knight'], 0, 4], ['knight', 4, ['divine-mage'], 0, 0], ['knight', 4, [], 0, 0],
    ['rogue', 17, ['starter'], 40 * DAY, 17], ['rogue', 17, ['plus-year', 'divine-rogue', 'monthly-11'], 0, 0],
    ['barbarian', 16, ['plus-month'], 0, 16], ['barbarian', 16, ['plus-month'], 25 * hour, 0], ['barbarian', 16, ['monthly-11'], 40 * DAY, 16],
    ['knight', 16, ['plus-year', 'monthly-11'], 0, 0], ['mage', 6, ['plus-year'], 0, 0], ['mage', 6, ['monthly-1'], 0, 6], ['rogue', 3, [], 0, 3],
  ]) {
    await s.grant(u.ann, owned, now - ago)
    assert.equal(await wear(role, skin), shown, `${role} ${skin} owning ${owned} checked ${ago / hour} h ago`)
    assert.deepEqual(await seen(), {role, skin: shown})
  }
  // A refund: the shop's record changes, the player sends nothing, and within the resolver's memory the outfit is gone.
  await s.grant(u.ann, ['starter'])
  assert.equal(await wear('mage', 17), 17)
  await s.revoke(u.ann)
  assert.deepEqual(await seen(), {role: 'mage', skin: 17}, 'remembered for at most ten seconds')
  s.clock.tick(TTL)
  assert.deepEqual(await seen(), {role: 'mage', skin: 0})
  assert.deepEqual((await ann({op: 'duel.state', duel: made.id})).duel.me.look, {role: 'mage', skin: 0}, 'the player sees what the others see')
  // Proof belongs to its owner: bob claiming the same outfit gains nothing from ann's purchase.
  await s.grant(u.ann, ['starter'])
  assert.equal((await bob({op: 'look.set', look: {role: 'mage', skin: 17}})).look.skin, 0)
  clean(made, await bob({op: 'duel.state', duel: made.id}), await ann({op: 'duel.state', duel: made.id}))
})

it('gives every seated Siege player a face once somebody chose one, and none to bots or empty seats', async s => {
  const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
  await ann({op: 'look.set', look: {role: 'rogue', skin: 1}})
  const a = (await ann({op: 'siege.join', size: 1})).match
  assert.deepEqual([a.status, a.looks], ['lobby', [{role: 'rogue', skin: 1}, null]])
  const b = (await bob({op: 'siege.join', size: 1})).match          // bob never chose: the hero of his seat
  assert.deepEqual([b.id, b.status, b.seat, b.looks], [a.id, 'live', 1, [{role: 'rogue', skin: 1}, fallbackLook(1)]])
  s.clock.tick(4000)
  const moved = await ann({op: 'siege.move', match: a.id, move: {seq: 0, type: 'choose', action: 'light'}})
  assert.deepEqual([moved.accepted, moved.match.looks], [true, b.looks])
  assert.deepEqual((await bob({op: 'siege.state', match: a.id})).match.looks, b.looks)
  // A table with bots: the one player has a face, the nine bots have none.
  await s.grant(u.cy, ['divine-mage'])
  await cy({op: 'look.set', look: {role: 'mage', skin: 4}})
  const c = (await cy({op: 'siege.join', size: 5, bots: true})).match
  assert.deepEqual([c.bots.length, c.looks], [9, [{role: 'mage', skin: 4}, ...Array(9).fill(null)]])
  clean(a, b, moved, c)
})

it('lists the looks of a realm under the names of its map, never under an account', async s => {
  const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
  await ann({op: 'look.set', look: {role: 'mage', skin: 2}})
  await bob({op: 'look.set', look: {role: 'barbarian', skin: 17}})          // bob owns nothing
  const a = await ann({op: 'war.join', crew: 0, as: 'traveller'})
  assert.deepEqual(a.looks, {traveller: {role: 'mage', skin: 2}})
  const b = await bob({op: 'war.join', crew: 0, as: 'traveller'})
  const c = await cy({op: 'war.join', crew: 1, as: 'traveller'})             // cy never chose a look
  const w = (await s.store.doc('realm', a.realm)).data.world
  assert.deepEqual(b.looks, {traveller: {role: 'barbarian', skin: 0}, [alias(w, u.ann)]: {role: 'mage', skin: 2}})
  assert.deepEqual(c.looks, {[alias(w, u.ann)]: {role: 'mage', skin: 2}, [alias(w, u.bob)]: {role: 'barbarian', skin: 0}}, 'rival crews are seen too')
  const view = await ann({op: 'war.state', as: 'traveller'})
  assert.deepEqual(view.world.crews[0].members, ['traveller', alias(w, u.bob)])
  for (const name of Object.keys(view.looks)) assert.ok(Object.hasOwn(view.world.players, name), 'every look belongs to a name on the map')
  // Scouting and chat answer with the realm, looks included. A poll that finds nothing new stays small.
  const chat = await bob({op: 'war.chat', code: 'thanks', as: 'traveller'})
  assert.deepEqual(chat.looks, b.looks)
  assert.deepEqual(await ann({op: 'war.state', as: 'traveller', v: chat.v}), {ok: true, now: T0, realm: a.realm, v: chat.v, same: true})
  // Leaving takes the name off the map, and the look with it.
  await ann({op: 'war.leave'})
  assert.deepEqual((await bob({op: 'war.state', as: 'traveller'})).looks, {traveller: {role: 'barbarian', skin: 0}})
  clean(a, b, c, view, chat)
})

it('remembers what the captor of a hex wore, and not who it was', async s => {
  const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy), me = {as: 'traveller'}
  await s.grant(u.ann, ['starter'])
  await ann({op: 'look.set', look: {role: 'knight', skin: 17}})
  const a = await ann({op: 'war.join', crew: 0, ...me})
  await bob({op: 'war.join', crew: 0, ...me})
  const c = await cy({op: 'war.join', crew: 1, ...me})                       // a rival crew, and no look chosen
  const hex = starter(a.world, 0), t = (await ann({op: 'war.attack', hex})).ticket
  s.clock.tick(5000)
  const won = await ann(finish(t, 100)), first = {at: T0 + 5000, hex, crew: 0, look: {role: 'knight', skin: 17}}
  assert.deepEqual([won.war.captured, won.war.captures], [true, [first]])
  assert.deepEqual((await ann(finish(t, 100))).war.captures, [first], 'asked again, the stored result comes with the same capture')
  // A crew mate sees it. A refund later does not rewrite what was worn that day.
  await s.revoke(u.ann)
  s.clock.tick(TTL)
  const seen = await bob({op: 'war.state', ...me})
  assert.deepEqual([seen.captures, Object.values(seen.looks)], [[first], [{role: 'knight', skin: 0}]])
  // Other writes to the realm keep it, and a second capture joins it, newest last.
  await bob({op: 'war.chat', code: 'thanks', ...me})
  const other = starter(c.world, 1), t2 = (await cy({op: 'war.attack', hex: other})).ticket
  s.clock.tick(5000)
  const second = await cy(finish(t2, 100)), both = [first, {at: s.clock.now(), hex: other, crew: 1}]
  assert.deepEqual([second.war.captured, second.war.captures], [true, both], 'cy never chose a look: that capture has none')
  assert.deepEqual((await bob({op: 'war.state', ...me})).captures, both, 'every crew reads the same list')
  // What the realm keeps names nobody, and survives the captor's account.
  const kept = (await s.store.doc('realm', a.realm)).data.captures
  assert.deepEqual(kept, both)
  for (const id of everyId) assert.ok(!JSON.stringify(kept).includes(id))
  await s.store.forget(u.ann)
  const after = await bob({op: 'war.state', ...me})
  assert.deepEqual([after.captures, after.looks], [both, undefined])
  // A stored list that somebody tampered with is cut back to what a capture may hold.
  const doc = await s.store.doc('realm', a.realm), at = s.clock.now()
  const forged = [...kept, {at, hex: other, crew: 0, look: {role: 'mage', skin: 17, owned: ['starter']}, user: u.bob},
    {at: 1, hex: other, crew: 0}, {at, hex: 99999, crew: 0}, {at, hex: other, crew: 77}, {at: 1.5, hex, crew: 0}, {at, hex: '3', crew: 0}, 'x', 7, null]
  assert.equal(await s.store.commit({docs: [{...doc, data: {...doc.data, captures: forged}}]}), 'ok')
  const cut = (await bob({op: 'war.state', ...me})).captures
  assert.deepEqual(cut, [...both, {at, hex: other, crew: 0}])
  // The next season starts with an empty list.
  s.clock.tick(29 * DAY)
  const later = await bob({op: 'war.state', ...me})
  assert.deepEqual([later.captures, later.world.start > at], [undefined, true])
  cleanFor(u.ann, won)
  cleanFor(u.cy, second)
  clean(seen, after, cut, later)
})

it('keeps at most twelve captures', async s => {
  const ann = s.as(u.ann)
  await ann({op: 'look.set', look: {role: 'rogue', skin: 2}})
  const a = await ann({op: 'war.join', crew: 0})
  const doc = await s.store.doc('realm', a.realm), hex = starter(a.world, 0)
  const old = Array.from({length: CAPTURES + 3}, (_, i) => ({at: T0 + i, hex, crew: 1}))
  assert.equal(await s.store.commit({docs: [{...doc, data: {...doc.data, captures: old}}]}), 'ok')
  assert.deepEqual((await ann({op: 'war.state'})).captures, old.slice(-CAPTURES))
  const t = (await ann({op: 'war.attack', hex})).ticket
  s.clock.tick(5000)
  const won = await ann(finish(t, 100))
  assert.deepEqual(won.war.captures, [...old.slice(-CAPTURES + 1), {at: T0 + 5000, hex, crew: 0, look: {role: 'rogue', skin: 2}}])
  assert.equal((await s.store.doc('realm', a.realm)).data.captures.length, CAPTURES)
})

it('takes a look away with its player', async s => {
  const ann = s.as(u.ann), bob = s.as(u.bob)
  await ann({op: 'look.set', look: {role: 'mage', skin: 2}})
  await bob({op: 'look.set', look: {role: 'rogue', skin: 1}})
  const made = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
  await bob({op: 'duel.join', code: made.code})
  const match = (await ann({op: 'siege.join', size: 5})).match
  await bob({op: 'siege.join', size: 5})
  await s.store.forget(u.ann)
  assert.deepEqual(await s.store.looks([u.ann, u.bob]), {[u.bob]: {look: {role: 'rogue', skin: 1}}})
  const duel = (await bob({op: 'duel.state', duel: made.id})).duel
  assert.deepEqual([duel.me.look, duel.rival.look], [{role: 'rogue', skin: 1}, undefined], 'the empty seat has no face')
  const table = (await bob({op: 'siege.state', match: match.id})).match
  assert.deepEqual(table.looks.filter(Boolean), [{role: 'rogue', skin: 1}])
  clean(duel, table)
})

it('shows the same checked looks in a private room, which takes and keeps none itself', async s => {
  const {call} = createRooms({now: s.clock.now, looks: s.looks})
  await s.as(u.ann)({op: 'look.set', look: {role: 'mage', skin: 17}})           // claimed, not owned
  await s.as(u.bob)({op: 'look.set', look: {role: 'rogue', skin: 2}})
  const made = await call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5})
  assert.deepEqual(made.room.standings, [{seat: 1, started: false, score: null, ms: null, look: {role: 'mage', skin: 0}}])
  const code = made.room.code
  await call(u.bob, {op: 'join', code})
  await call(u.cy, {op: 'join', code})                                          // cy never chose a look
  const looks = async user => (await call(user, {op: 'state', code})).room.standings.map(x => x.look)
  assert.deepEqual(await looks(u.cy), [{role: 'mage', skin: 0}, {role: 'rogue', skin: 2}, undefined])
  await s.grant(u.ann, ['starter'])
  s.clock.tick(TTL)
  assert.deepEqual(await looks(u.bob), [{role: 'mage', skin: 17}, {role: 'rogue', skin: 2}, undefined])
  // A room has no way to be told a look: the request is refused whole.
  for (const op of ['state', 'join', 'start']) {
    assert.deepEqual(await call(u.cy, {op, code, look: {role: 'mage', skin: 17}}), {ok: false, error: 'invalid'})
  }
  assert.deepEqual(await call(u.cy, {op: 'create', game: 'scale', locale: 'en', capacity: 5, look: {role: 'mage', skin: 17}}), {ok: false, error: 'invalid'})
  clean(made, await call(u.bob, {op: 'state', code}), await call(u.cy, {op: 'state', code}))
  // Looks that cannot be read never cost anybody their room.
  const broken = createRooms({now: s.clock.now, looks: async () => { throw new Error('looks are down') }})
  const lonely = await broken.call(u.ann, {op: 'create', game: 'scale', locale: 'en', capacity: 5})
  assert.deepEqual(lonely.room.standings, [{seat: 1, started: false, score: null, ms: null}])
})

// ------------------------------------------------------------------ the local server only
test('memory: the local server shows no paid outfit unless a test stands in for the shop', async () => {
  const local = createLocal({now: () => T0, random: rng(3), registry: fakes})
  const ann = local.as('ann'), bob = local.as('bob')
  for (let skin = 0; skin < SKINS; skin++) {
    const shown = (await ann({op: 'look.set', look: {role: 'barbarian', skin}})).look
    assert.deepEqual(shown, {role: 'barbarian', skin: skin < 4 ? skin : 0})
  }
  // The same looks reach a room beside it, through local.looks.
  await bob({op: 'look.set', look: {role: 'mage', skin: 3}})
  const rooms = createRooms({looks: local.looks})
  const code = (await rooms.call('ann', {op: 'create', game: 'scale', locale: 'en', capacity: 5})).room.code
  assert.deepEqual((await rooms.call('bob', {op: 'join', code})).room.standings.map(x => x.look), [{role: 'barbarian', skin: 0}, {role: 'mage', skin: 3}])
})

test('memory: crew() reads where a player stands without writing or masking', async () => {
  const local = createLocal({now: () => T0, random: rng(3), registry: fakes})
  assert.equal(await local.crew('ann'), null)
  const a = await local.as('ann')({op: 'war.join', crew: 2}), b = await local.as('bob')({op: 'war.join', crew: 2})
  await local.as('cy')({op: 'war.join', crew: 1})
  const before = (await local.store.doc('realm', a.realm)).v
  assert.deepEqual([await local.crew('ann'), await local.crew('bob'), await local.crew('cy'), await local.crew('nobody')],
    [{realm: a.realm, crew: 2}, {realm: b.realm, crew: 2}, {realm: a.realm, crew: 1}, null])
  assert.equal((await local.store.doc('realm', a.realm)).v, before)
  await local.as('ann')({op: 'war.leave'})
  assert.equal(await local.crew('ann'), null)
})

// ------------------------------------------------------------------ the database only
test('sql: only the server may read looks and ownership, and odd input reads nothing', {skip: sql.skip}, async () => {
  await migrated()
  const s = await sql.fresh()
  await s.as(u.ann)({op: 'look.set', look: {role: 'mage', skin: 17}})
  await s.as(u.bob)({op: 'war.join'})                                           // a player document without a look
  await sql.admin.query(`insert into public.store_snapshots (user_id, owned, checked_ms) values ($1, $2, $3)`, [u.ann, ['starter', 'plus-year'], T0])
  assert.deepEqual(await sql.rpc('play_looks', {players: [u.ann, u.bob, u.cy, u.ann, 'not-a-uuid', '']}),
    {[u.ann]: {look: {role: 'mage', skin: 17}, owned: ['starter', 'plus-year'], at: T0}})
  for (const odd of ['text', 7, {a: 1}, null, [], [[u.ann]], [7]]) assert.deepEqual(await sql.rpc('play_looks', {players: odd}) ?? {}, {}, JSON.stringify(odd))
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(sql.asRole(role, u.ann, query => query(`select public.play_looks('[]'::jsonb)`)), /permission denied/)
  }
  // A player may still read their own inventory row and nobody else's: that policy is the shop's, untouched here.
  const own = await sql.asRole('authenticated', u.bob, query => query('select user_id from public.store_snapshots'))
  assert.deepEqual(own.rows, [])
  // Deleting the account removes the choice and the record with it.
  await sql.admin.query('delete from auth.users where id = $1', [u.ann])
  assert.deepEqual(await sql.rpc('play_looks', {players: [u.ann]}), {})
  assert.deepEqual(sql.warnings.filter(w => /play_forget/.test(w)), [])
})
