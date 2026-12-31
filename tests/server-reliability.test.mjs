// What a player sees when things go wrong around them: a reply that is lost and sent again, an
// app that was closed mid-match, a friend who joins late, midnight, a crowded realm. The shared
// rules run on every store. The random traffic at the end runs in memory only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {ids, rng} from '../packages/game-core/common.ts'
import {chain, scale} from '../packages/game-core/scale.ts'
import {gradeFlash} from '../packages/game-core/siege.ts'
import {buildings, phrases, targets} from '../packages/game-core/world.ts'
import {createRooms} from '../server/rooms.ts'
import {DAY, T0, names, onEachStore, u} from '../server/testkit.mjs'

const MIN = 60_000, HOUR = 60 * MIN
/** Saturday 2027-01-02 10:00 UTC, when crews may meet in Siege. */
const SATURDAY = Date.UTC(2027, 0, 2, 10)
const finish = (t, score) => ({op: 'round.finish', key: t.key, moves: {seed: t.seed, score}})
const truth = async (s, realm) => (await s.store.doc('realm', realm)).data.world
/** The neutral hex a crew can attack from the first minute. */
const starter = (w, crew) => w.crews[crew].visible.find(id => w.tiles[id].owner === null)
const news = async (s, id) => (await s.as(id)({op: 'sync', after: 0})).items.map(item => [item.type, item.data.kind])
const blue = ['ann', 'bob', 'cy', 'dee', 'eve'].map(n => u[n]), red = ['fay', 'gus', 'hal', 'ivy', 'jon'].map(n => u[n])
/** Two full crews in one realm, with a shared border. */
async function border(s) {
  let realm
  for (const id of blue) realm = (await s.as(id)({op: 'war.join', crew: 0})).realm
  for (const id of red) await s.as(id)({op: 'war.join', crew: 1})
  await s.edit('realm', realm, data => {
    const w = data.world, hex = starter(w, 0)
    w.tiles[hex].owner = 0
    w.tiles[w.adj[hex].find(id => w.tiles[id].owner === null && !w.tiles[id].water)].owner = 1
  })
  return realm
}

await onEachStore(test, (it, store) => {
  it('keeps a live duel open while its rounds are running, and never changes a result it has shown', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    const made = (await ann({op: 'duel.create', game: 'line', locale: 'en', sync: true})).duel
    s.clock.tick(13 * MIN)                                  // the friend opens the invitation late
    await bob({op: 'duel.join', code: made.code})
    await ann({op: 'duel.ready', duel: made.id})
    const go = (await bob({op: 'duel.ready', duel: made.id})).duel
    assert.deepEqual([go.state, go.startAt, go.expiresAt], ['live', T0 + 13 * MIN + 3000, T0 + 15 * MIN])
    s.clock.set(go.startAt)
    const ta = (await ann({op: 'duel.start', duel: made.id})).ticket
    s.clock.tick(3 * MIN)                                   // three minutes into the rounds, past the duel's own deadline
    const tb = (await bob({op: 'duel.start', duel: made.id})).ticket
    assert.deepEqual([tb.seed, tb.issuedAt, tb.expiresAt], [ta.seed, go.startAt, go.startAt + 10 * MIN], 'a ticket fetched late is still the shared round')
    const mid = (await bob({op: 'duel.state', duel: made.id})).duel
    assert.deepEqual([mid.state, mid.winner], ['live', null], 'a duel is not over while a round is being played')
    assert.deepEqual([(await ann({op: 'hello'})).duels, (await bob({op: 'hello'})).duels], [[made.id], [made.id]])
    const fa = await ann(finish(ta, 40))
    assert.deepEqual([fa.score, fa.duel.state, fa.duel.winner, fa.duel.rival.score], [40, 'live', null, null], 'the first to finish is not told a result')
    s.clock.tick(MIN)
    const fb = await bob(finish(tb, 90))
    assert.deepEqual([fb.duel.state, fb.duel.winner, fb.duel.rival.score], ['done', 1, 40])
    const seen = (await ann({op: 'duel.state', duel: made.id})).duel
    assert.deepEqual([seen.state, seen.winner, seen.rival.score], ['done', 1, 90])
    assert.deepEqual([(await ann({op: 'hello'})).duels, (await bob({op: 'hello'})).duels], [[], []])

    // A rival who never plays forfeits when their own round runs out. Not earlier, and not later.
    const two = (await ann({op: 'duel.create', game: 'line', locale: 'en', sync: true})).duel
    s.clock.tick(14 * MIN)
    await bob({op: 'duel.join', code: two.code})
    await bob({op: 'duel.ready', duel: two.id})
    const start = (await ann({op: 'duel.ready', duel: two.id})).duel.startAt
    s.clock.set(start)
    const tc = (await ann({op: 'duel.start', duel: two.id})).ticket
    s.clock.tick(2 * MIN)
    assert.equal((await ann(finish(tc, 30))).duel.state, 'live')
    s.clock.set(start + 10 * MIN)
    assert.equal((await ann({op: 'duel.state', duel: two.id})).duel.state, 'live', 'the last millisecond of the round still counts')
    s.clock.tick(1)
    const lost = (await bob({op: 'duel.state', duel: two.id})).duel
    assert.deepEqual([lost.state, lost.winner, lost.me.done, lost.me.score], ['done', 0, true, 0])
    assert.equal((await bob({op: 'duel.start', duel: two.id})).error, 'duel')

    // A live duel that nobody got going ends at its deadline, as before.
    const three = (await ann({op: 'duel.create', game: 'line', locale: 'en', sync: true})).duel
    await bob({op: 'duel.join', code: three.code})
    await ann({op: 'duel.ready', duel: three.id})
    s.clock.tick(15 * MIN + 1)
    const dead = (await ann({op: 'duel.state', duel: three.id})).duel
    assert.deepEqual([dead.state, dead.winner], ['done', null])
    assert.equal((await bob({op: 'duel.ready', duel: three.id})).error, 'duel')
  })

  it('counts a round that began before an open duel ran out, and deals none after it', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const made = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
    await s.play(u.ann, (await ann({op: 'duel.start', duel: made.id})).ticket, 50)
    await bob({op: 'duel.join', code: made.code})
    s.clock.set(T0 + DAY - 2 * MIN)
    const tb = (await bob({op: 'duel.start', duel: made.id})).ticket
    assert.equal(tb.target, 50)
    s.clock.set(T0 + DAY + MIN)
    const seen = (await ann({op: 'duel.state', duel: made.id})).duel
    assert.deepEqual([seen.state, seen.winner], ['live', null], 'the rival is still inside their round')
    const fb = await bob(finish(tb, 90))
    assert.deepEqual([fb.duel.state, fb.duel.winner], ['done', 1])
    assert.deepEqual([(await ann({op: 'duel.state', duel: made.id})).duel.winner, (await ann({op: 'hello'})).duels], [1, []])

    // Nobody begins after the deadline: not the rival who sat down in time, not a newcomer.
    const base = s.clock.now()
    const two = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
    await bob({op: 'duel.join', code: two.code})
    const three = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
    s.clock.set(base + DAY - MIN)
    const ta = (await ann({op: 'duel.start', duel: two.id})).ticket, tc = (await ann({op: 'duel.start', duel: three.id})).ticket
    s.clock.set(base + DAY + MIN)
    assert.equal((await bob({op: 'duel.start', duel: two.id})).error, 'duel', 'too late to begin')
    assert.equal((await cy({op: 'duel.join', code: three.code})).error, 'duel', 'too late to join')
    assert.deepEqual([(await bob({op: 'duel.state', duel: two.id})).duel.state, (await ann({op: 'duel.state', duel: three.id})).duel.state], ['live', 'open'])
    const fa = await ann(finish(ta, 10))
    assert.deepEqual([fa.duel.state, fa.duel.winner], ['done', 0], 'the only round played wins')
    const fc = await ann(finish(tc, 10))
    assert.deepEqual([fc.duel.state, fc.duel.winner], ['done', null])
  })

  it('ignores a second duel.ready, and leaves a duel undecided while the player a deleted account left behind still plays', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    const made = (await ann({op: 'duel.create', game: 'line', locale: 'en', sync: true})).duel
    await bob({op: 'duel.join', code: made.code})
    await ann({op: 'duel.ready', duel: made.id})
    const go = (await bob({op: 'duel.ready', duel: made.id})).duel
    const v = (await s.store.doc('duel', made.id)).v
    s.clock.tick(500)
    assert.deepEqual((await bob({op: 'duel.ready', duel: made.id})).duel, go, 'the reply was lost and the app asked again')
    assert.equal((await s.store.doc('duel', made.id)).v, v, 'nothing was written')
    assert.deepEqual([await news(s, u.ann), await news(s, u.bob)], [[['duel', 'joined'], ['duel', 'start']], [['duel', 'ready'], ['duel', 'start']]])

    const open = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
    await bob({op: 'duel.join', code: open.code})
    const tb = (await bob({op: 'duel.start', duel: open.id})).ticket
    await s.store.forget(u.ann)
    const mid = (await bob({op: 'duel.state', duel: open.id})).duel
    assert.deepEqual([mid.state, mid.winner], ['live', null], 'not decided while the remaining player is in their round')
    assert.ok((await bob({op: 'hello'})).duels.includes(open.id), 'and the app still leads back to it')
    const fb = await s.play(u.bob, tb, 20)
    assert.deepEqual([fb.duel.state, fb.duel.winner, fb.duel.seat], ['done', 1, 1])
    assert.equal((await bob({op: 'duel.state', duel: open.id})).duel.winner, 1)
    assert.equal((await bob({op: 'hello'})).duels.includes(open.id), false)

    // The round a deleted account left unfinished never counts: what the other player was shown stays.
    const cy = s.as(u.cy), last = (await cy({op: 'duel.create', game: 'top', locale: 'en'})).duel
    await bob({op: 'duel.join', code: last.code})
    await cy({op: 'duel.start', duel: last.id})
    await s.store.forget(u.cy)
    const told = (await bob({op: 'duel.state', duel: last.id})).duel
    assert.deepEqual([told.state, told.winner], ['done', null])
    s.clock.tick(11 * MIN)                                  // past the time the abandoned round had
    const later = (await bob({op: 'duel.state', duel: last.id})).duel
    assert.deepEqual([later.state, later.winner], ['done', null], 'no forfeit is scored for an account that is gone')
    assert.equal((await bob({op: 'duel.start', duel: last.id})).error, 'duel')
  })

  it('seats a player in the kind of Siege they asked for, not in a lobby they walked away from', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy), dee = s.as(u.dee)
    const a = (await ann({op: 'siege.join', size: 1})).match
    s.clock.tick(5 * MIN)                                   // the app was closed in the lobby, without siege.leave
    assert.equal((await ann({op: 'hello'})).siege, null)
    const b = (await ann({op: 'siege.join', size: 5})).match
    assert.deepEqual([b.id !== a.id, b.size, b.status, b.humans, b.state.players.length], [true, 5, 'lobby', 1, 10])
    assert.deepEqual([await s.store.doc('siege', a.id), (await ann({op: 'hello'})).siege], [null, b.id], 'the old lobby is given up')
    s.clock.tick(5 * MIN)
    assert.equal((await ann({op: 'siege.join', size: 5})).match.id, b.id, 'the same kind is a reconnect')
    const c = (await ann({op: 'siege.join', size: 1, bots: true})).match
    assert.deepEqual([c.id !== b.id, c.size, c.status, c.bots, await s.store.doc('siege', b.id)], [true, 1, 'live', [1], null],
      'asking for a bot match of another size starts that one')
    assert.equal((await ann({op: 'siege.join', size: 5})).match.id, c.id, 'a live match is returned to, whatever is asked for')

    // Walking away from a shared lobby frees the seat. Bots still need everyone who stays.
    const d = (await bob({op: 'siege.join', size: 5})).match
    assert.equal((await cy({op: 'siege.join', size: 5})).match.id, d.id)
    assert.equal((await bob({op: 'siege.join', size: 5, bots: true})).match.status, 'lobby', 'one of two agreed to bots')
    const e = (await cy({op: 'siege.join', size: 1})).match
    assert.deepEqual([e.id !== d.id, e.size, e.status, e.humans], [true, 1, 'lobby', 1])
    const left = (await bob({op: 'siege.state', match: d.id})).match
    assert.deepEqual([left.status, left.humans, left.bots.length, left.consent], ['live', 1, 9, 1], 'everyone still seated had agreed')
    assert.equal((await cy({op: 'siege.state', match: d.id})).error, 'match')
    assert.deepEqual((await news(s, u.bob)).filter(x => x[0] === 'siege'), [['siege', 'start']])

    // Opening the app is not a heartbeat: a lobby seat is only kept by asking for the match.
    const f = (await dee({op: 'siege.join', size: 5})).match
    const shown = []
    for (let i = 0; i < 4; i++) { s.clock.tick(10_000); shown.push((await dee({op: 'hello'})).siege) }
    assert.deepEqual(shown, [f.id, f.id, f.id, null])
    assert.notEqual((await s.as(u.eve)({op: 'siege.join', size: 5})).match.id, f.id)
    assert.equal(await s.store.doc('siege', f.id), null)
  })

  it('records a crew Siege that ran out while nobody was asking, when one of its players opens the app', async s => {
    const realm = await border(s), ann = s.as(u.ann), fay = s.as(u.fay), ask = {op: 'siege.join', size: 5, crew: true, bots: true}
    await ann(ask)
    const go = (await fay(ask)).match
    assert.deepEqual([go.status, go.bots.length, go.humans], ['live', 8, 2])
    s.clock.set(go.startAt + 30_000)
    assert.equal((await ann({op: 'siege.state', match: go.id})).match.status, 'live')
    s.clock.set(go.startAt + 5 * MIN)                       // both apps were closed before the end
    assert.equal((await truth(s, realm)).flags.length, 0)
    assert.equal((await fay({op: 'hello'})).siege, null)
    const w = await truth(s, realm), kept = (await s.store.doc('siege', go.id)).data, [a, b] = kept.state.hp
    assert.deepEqual([kept.status, kept.state.ended, kept.recorded, w.flags.length], ['done', true, true, 1])
    assert.notEqual(a, b, 'this seed has a winner')
    assert.deepEqual([w.flags[0].winner, w.flags[0].loser], a > b ? [0, 1] : [1, 0])
    for (const id of [...blue, ...red]) assert.deepEqual((await news(s, id)).filter(x => x[0] === 'siege').at(-1), ['siege', 'flag'])
    assert.equal((await ann({op: 'hello'})).siege, null)
    assert.equal((await truth(s, realm)).flags.length, 1, 'one flag, however many players return')
    assert.equal((await ann({op: 'siege.state', match: go.id})).match.outcome, a > b ? 'win' : 'loss')
    assert.equal((await ann({...ask, bots: false})).reason, 'No Saturday match', 'the pair has played this Saturday')
  }, {at: SATURDAY})

  it('records a finished crew Siege before its players may look for another', async s => {
    const realm = await border(s), ann = s.as(u.ann), fay = s.as(u.fay), ask = {op: 'siege.join', size: 5, crew: true, bots: true}
    await ann(ask)
    const go = (await fay(ask)).match
    s.clock.set(go.startAt + 5 * MIN)
    const again = await ann({op: 'siege.join', size: 5, crew: true})
    assert.deepEqual([again.error, again.reason, (await truth(s, realm)).flags.length], ['rule', 'No Saturday match', 1])
    const next = (await ann({op: 'siege.join', size: 1, bots: true})).match
    assert.deepEqual([next.id !== go.id, next.status], [true, 'live'])
    assert.equal((await truth(s, realm)).flags.length, 1)
  }, {at: SATURDAY})

  it('plants no flag for a crew Siege that nobody came back to on its own Saturday', async s => {
    const realm = await border(s), ann = s.as(u.ann), fay = s.as(u.fay), ask = {op: 'siege.join', size: 5, crew: true, bots: true}
    await ann(ask)
    const go = (await fay(ask)).match
    s.clock.set(SATURDAY + 7 * DAY)                         // the next Saturday
    assert.equal((await fay({op: 'hello'})).siege, null)
    const kept = (await s.store.doc('siege', go.id)).data
    assert.deepEqual([kept.status, kept.recorded, (await truth(s, realm)).flags.length], ['done', true, 0], 'last week is over')
    assert.equal((await news(s, u.bob)).filter(x => x[1] === 'flag').length, 0)
    const lobby = (await ann({...ask, bots: false})).match
    assert.deepEqual([lobby.id !== go.id, lobby.status, lobby.size], [true, 'lobby', 5], 'and this week can still be played')
  }, {at: SATURDAY})

  it('keeps today’s banner balance and Daily entry when a game client tries to purge its active player', async s => {
    const ann = s.as(u.ann)
    const {realm} = await ann({op:'war.join', crew:0})
    const hex = starter(await truth(s, realm), 0)
    const attempt = (await ann({op:'war.attack',hex})).ticket
    assert.equal((await s.play(u.ann,attempt,100)).war.me.banners,4)
    const day = {op:'round.start',game:'top',mode:'daily',locale:'en'}
    await s.play(u.ann,(await ann(day)).ticket,81)
    const response = await ann({op:'account.forget'})
    assert.equal((await ann({op:'war.join',crew:0})).me.banners,4)
    assert.equal((await ann(day)).error,'daily_used')
    assert.equal(response.error,'unknown_op')
  })

  it('forfeits the open attack of a player who leaves a realm, and gives no banners back that day', async s => {
    const ann = s.as(u.ann), {realm} = await ann({op: 'war.join', crew: 0}), hex = starter(await truth(s, realm), 0)
    const t1 = (await ann({op: 'war.attack', hex})).ticket
    assert.deepEqual(await ann({op: 'war.leave'}), {ok: true, now: T0})
    assert.equal((await ann(finish(t1, 100))).error, 'expired', 'the round that was walked away from is lost')
    const back = await ann({op: 'war.join', crew: 0})
    assert.deepEqual([back.realm, back.me], [realm, {id: u.ann, crew: 0, banners: 4, scouts: 0}], 'and it cost its banner')
    const t2 = (await ann({op: 'war.attack', hex})).ticket
    assert.notEqual(t2.seed, t1.seed, 'so the same round is not dealt again')
    assert.deepEqual([(await s.play(u.ann, t2, 100)).war.me.banners, (await truth(s, realm)).tiles[hex].owner], [3, 0])
    await ann({op: 'war.leave'})
    assert.deepEqual(await ann({op: 'war.leave'}), {ok: true, now: T0 + 5000})
    assert.equal((await ann({op: 'war.join', crew: 2})).me.banners, 3, 'whichever crew is joined next')
    s.clock.set(T0 + DAY)
    assert.equal((await ann({op: 'war.state'})).me.banners, 5)
    await ann({op: 'war.leave'})
    assert.equal((await ann({op: 'war.join'})).me.banners, 5, 'a new day brings them back, as for everyone')
  })

  it('loses an attack that is dealt at the very moment its player leaves the realm', async s => {
    const ann = s.as(u.ann), {realm} = await ann({op: 'war.join', crew: 0}), hex = starter(await truth(s, realm), 0), commit = s.store.commit
    let slipped
    s.store.commit = async batch => {                        // from another device, while war.leave is on its way to the store
      if (!slipped && batch.docs?.some(d => d.kind === 'player' && d.data.realm === null)) slipped = (await ann({op: 'war.attack', hex})).ticket
      return commit(batch)
    }
    assert.deepEqual(await ann({op: 'war.leave'}), {ok: true, now: T0})
    s.store.commit = commit
    assert.equal((await ann(finish(slipped, 100))).error, 'expired', 'it does not outlive the leaving')
    assert.deepEqual([(await ann({op: 'hello'})).war, (await ann({op: 'war.join', crew: 0})).me.banners], [undefined, 4])
  })

  it('tells a returning player where their unfinished war round is, until it is settled, runs out or is left behind', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), {realm} = await ann({op: 'war.join', crew: 0})
    await bob({op: 'war.join', crew: 0})
    const w0 = await truth(s, realm), hex = starter(w0, 0), war = async call => (await call({op: 'hello'})).war
    assert.equal(await war(ann), undefined)
    const t = (await ann({op: 'war.attack', hex, locale: 'hr'})).ticket
    s.clock.tick(4 * MIN)                                   // the player backed out of the round, and the app asks where they were
    assert.deepEqual(await war(ann), {hex, kind: 'war', expiresAt: T0 + 10 * MIN}, 'the place and the deadline, never the round')
    assert.equal(await war(bob), undefined, 'only its own player is told')
    assert.equal((await ann({op: 'war.attack', hex: hex ? 0 : 1})).error, 'busy')
    assert.deepEqual((await ann({op: 'war.attack', hex})).ticket, t, 'asking for that hex resumes the same round, still timed from its first deal')
    const lost = await ann(finish(t, 1))
    assert.deepEqual([lost.elapsedMs, lost.war.captured, lost.war.me.banners], [4 * MIN, false, 4])
    assert.equal(await war(ann), undefined, 'cleared when the round is settled')

    const t2 = (await ann({op: 'war.attack', hex})).ticket
    assert.deepEqual(await war(ann), {hex, kind: 'war', expiresAt: t2.expiresAt})
    await ann({op: 'war.leave'})
    assert.equal(await war(ann), undefined, 'none for a realm the player has left')
    await ann({op: 'war.join', crew: 0})
    assert.equal(await war(ann), undefined)

    const ruin = w0.tiles.find(x => x.feature === 'ruins').id
    await s.edit('realm', realm, data => { data.world.crews[0].visible.push(ruin) })
    const r = (await ann({op: 'war.raid', hex: ruin})).ticket
    assert.deepEqual(await war(ann), {hex: ruin, kind: 'raid', expiresAt: r.expiresAt})
    s.clock.set(r.expiresAt)
    assert.deepEqual(await war(ann), {hex: ruin, kind: 'raid', expiresAt: r.expiresAt}, 'the last millisecond still counts')
    s.clock.tick(1)
    assert.equal(await war(ann), undefined, 'gone once it can no longer be finished')
    assert.equal((await ann(finish(r, 100))).error, 'expired')
  })

  it('settles a round once when the same request arrives twice at the same moment', async s => {
    const ann = s.as(u.ann), cy = s.as(u.cy), daily = {op: 'round.start', game: 'top', mode: 'daily', locale: 'en'}
    // Two devices ask for the same deal: one round exists.
    let seen = s.race(2)
    const [d1, d2] = await Promise.all([ann(daily), ann(daily)])
    assert.deepEqual([d1.ticket.key, seen.slice(0, 2).sort()], [d2.ticket.key, ['daily_used', 'ok']])
    // The app sends the result again while the first copy is still on its way. Outside a realm only the ticket decides.
    s.clock.tick(5000)
    seen = s.race(2)
    const sent = await Promise.all([ann(finish(d1.ticket, 70)), ann(finish(d1.ticket, 70))])
    assert.deepEqual([sent.map(x => x.score), sent.map(x => x.daily.streak), sent.filter(x => x.repeat).length, seen.slice(0, 2).sort()],
      [[70, 70], [1, 1], 1, ['ok', 'settled']])
    assert.deepEqual((await ann({op: 'daily.status'})).games.top, {state: 'done', score: 70})

    const {realm} = await ann({op: 'war.join', crew: 0})
    await cy({op: 'war.join', crew: 0})
    const hex = starter(await truth(s, realm), 0)
    s.race(2)
    const [c1, c2] = await Promise.all([cy({op: 'war.attack', hex}), cy({op: 'war.attack', hex})])
    assert.equal(c1.ticket.key, c2.ticket.key, 'one attack round, not two')
    const t = (await ann({op: 'war.attack', hex})).ticket
    s.clock.tick(5000)
    s.race(2)
    const [a, b] = await Promise.all([ann(finish(t, 90)), ann(finish(t, 90))])
    assert.deepEqual([a.war.captured, b.war.captured, [a, b].filter(x => x.repeat).length, a.war.me.banners, b.war.me.banners], [true, true, 1, 4, 4])
    const w = await truth(s, realm)
    assert.deepEqual([w.tiles[hex].owner, w.events.length, w.players[u.ann].banners, w.players[u.ann].scouts], [0, 1, 4, 1], 'one capture, one banner, one scout')
    assert.equal((await news(s, u.cy)).filter(x => x[1] === 'flip').length, 1, 'and the crew hears of it once')

    const duel = (await ann({op: 'duel.create', game: 'line', locale: 'en'})).duel
    s.race(2)
    const [s1, s2] = await Promise.all([ann({op: 'duel.start', duel: duel.id}), ann({op: 'duel.start', duel: duel.id})])
    assert.equal(s1.ticket.key, s2.ticket.key)
    s.race(2)
    const [m1, m2] = await Promise.all([cy({op: 'siege.join', size: 1}), cy({op: 'siege.join', size: 1})])
    assert.deepEqual([m1.match.id, m1.match.seat, m1.match.humans, (await s.store.tagged('siege', 'lobby:1', 4)).length], [m2.match.id, m2.match.seat, 1, 1])
    assert.deepEqual([await cy({op: 'siege.leave', match: m1.match.id}), await cy({op: 'siege.leave', match: m1.match.id})],
      [{ok: true, now: s.clock.now()}, {ok: true, now: s.clock.now()}], 'leaving twice is leaving once')
  })

  it('counts a daily dealt before UTC midnight and finished after it for the day it was dealt', async s => {
    const ann = s.as(u.ann), daily = {op: 'round.start', game: 'top', mode: 'daily', locale: 'en'}
    const t = (await ann(daily)).ticket
    s.clock.set(Date.UTC(2027, 0, 1, 0, 5))
    const before = await ann({op: 'daily.status'})
    assert.deepEqual([before.day, before.games.top, before.streak], ['2027-01-01', {state: 'open'}, 0])
    const next = (await ann(daily)).ticket                   // the new day's round is dealt while yesterday's still runs
    assert.deepEqual([next.day, next.key !== t.key], ['2027-01-01', true])
    const late = await ann(finish(t, 60))
    assert.deepEqual([late.elapsedMs, late.daily], [9 * MIN, {day: '2026-12-31', streak: 1}])
    s.clock.tick(5000)
    assert.deepEqual((await ann(finish(next, 80))).daily, {day: '2027-01-01', streak: 2})
    const after = await ann({op: 'daily.status'})
    assert.deepEqual([after.games.top, after.streak], [{state: 'done', score: 80}, 2])
    assert.deepEqual(await ann(finish(t, 100)), {...late, now: s.clock.now(), repeat: true}, 'a replay of the older round still answers its own day')
  }, {at: Date.UTC(2026, 11, 31, 23, 56)})

  it('settles every round exactly once when twelve players of one realm finish at the same moment', async s => {
    const players = names.slice(0, 12).map(n => u[n]), tickets = []
    let realm
    for (const id of players) realm = (await s.as(id)({op: 'war.join'})).realm
    for (const id of players) tickets.push((await s.as(id)({op: 'round.start', game: 'top', mode: 'endless', locale: 'en'})).ticket)
    s.clock.tick(5000)
    s.race(12)
    const replies = await Promise.all(players.map((id, i) => s.as(id)(finish(tickets[i], 50 + i))))
    const refused = replies.filter(x => !x.ok)
    assert.ok(refused.every(x => x.error === 'conflict'), 'a crowded realm may ask a player to send again, and nothing else')
    assert.ok(replies.length - refused.length >= 8, 'every try that is lost is lost to somebody who got through')
    for (const [i, id] of players.entries()) {              // the app's Retry sends the same request again
      const again = await s.as(id)(finish(tickets[i], 50 + i))
      assert.deepEqual([again.score, again.repeat], [50 + i, replies[i].ok ? true : undefined])
      assert.equal((await s.as(id)(finish(tickets[i], 0))).repeat, true)
    }
    const w = await truth(s, realm)
    assert.deepEqual(players.map(id => w.players[id].scouts), players.map(() => 1), 'one scout each, however often it was sent')
  })

  // Seeded random traffic of twelve players, with the promises above checked after every burst.
  // Each of these seeds breaks one of them on the server as it was before this file.
  if (store.name === 'memory') for (const seed of [1, 2, 10, 11, 14, 23]) {
    it('keeps its promises under random traffic, seed ' + seed, s => traffic(s, seed, 260), {dice: seed + 1, at: SATURDAY})
  }
})

/** The value that wins a Siege flash when sent ms after it appeared. */
function solve(flash, ms) {
  if (flash.kind === 'line') {
    const orders = cells => cells.length < 2 ? [cells] : cells.flatMap((c, i) => orders(cells.filter((_, j) => j !== i)).map(rest => [c, ...rest]))
    return orders([0, 1, 2, 3, 4, 5, 6, 7, 8].filter(c => !flash.path.includes(c))).find(tail => gradeFlash(flash, tail, ms)) ?? [0]
  }
  for (let value = 0; value <= 1000; value++) if (gradeFlash(flash, value, ms) === true) return value
  return 0
}

/** Twelve players do whatever the dice say, a few at the same moment, while the clock jumps
 * by seconds, minutes, days and sometimes a season. Throws when the server breaks a promise. */
async function traffic(s, seed, bursts) {
  const r = rng(seed), int = n => Math.floor(r() * n), pick = list => list[int(list.length)], chance = p => r() < p
  const users = names.slice(0, 12).map(n => u[n]), short = id => id.slice(0, 8)
  const mem = Object.fromEntries(users.map(id => [id, {tickets: [], duels: [], match: null, view: null, todo: []}]))
  const realms = new Set(), duels = new Map(), matches = new Map(), codes = []
  const finished = new Map(), verdicts = new Map(), shown = [], gone = new Set(), banners = new Map()
  const fail = (what, detail) => { throw new Error(`seed ${seed}: ${what} ${JSON.stringify(detail)}`) }

  // Two full crews with a shared border, and every ruin in sight.
  let home
  for (const [i, id] of users.slice(0, 10).entries()) home = (await s.as(id)({op: 'war.join', crew: i % 2})).realm
  realms.add(home)
  await s.edit('realm', home, data => {
    const w = data.world, hex = starter(w, 0)
    w.tiles[hex].owner = 0
    w.tiles[w.adj[hex].find(id => w.tiles[id].owner === null && !w.tiles[id].water)].owner = 1
    for (const c of w.crews) for (const t of w.tiles) if (t.feature === 'ruins' && !c.visible.includes(t.id)) c.visible.push(t.id)
  })

  async function ask(user) {
    const m = mem[user]
    // The next step of a flow this player is in: join, ready, start and finish a duel.
    while (m.todo.length && chance(.75)) { const next = m.todo.shift()(); if (next) return next }
    const roll = r()
    if (roll < .05) return {op: 'hello'}
    if (roll < .08) return {op: 'sync', after: int(3)}
    if (roll < .11) return {op: 'daily.status'}
    if (roll < .21) return {op: 'round.start', game: pick(ids), mode: chance(.5) ? 'daily' : 'endless', locale: 'en'}
    if (roll < .37) {
      const pool = chance(.9) ? m.tickets : users.flatMap(id => mem[id].tickets)
      if (!pool.length) return {op: 'hello'}
      const t = chance(.7) ? pool.at(-1) : pick(pool)
      return {op: 'round.finish', key: t.key, moves: chance(.93) ? {seed: t.seed, score: int(101)} : {seed: t.seed + 1, score: 5}}
    }
    if (roll < .41) return {op: 'war.join', ...(chance(.6) ? {crew: int(4)} : {})}
    if (roll < .45) return {op: 'war.state', ...(chance(.5) ? {v: int(40)} : {})}
    if (roll < .455) return {op: 'war.leave'}
    if (roll < .49) return {op: 'war.scout', hex: int(91)}
    if (roll < .51) return {op: 'war.build', building: pick(buildings), region: pick(ids)}
    if (roll < .53) return {op: 'war.chat', code: pick(phrases), ...(chance(.5) ? {hex: int(91)} : {})}
    if (roll < .64) {
      const p = await s.store.doc('player', user), w = p?.data.realm ? (await s.store.doc('realm', p.data.realm))?.data.world : null
      let hex = int(91)
      if (w?.players[user] && chance(.8)) { try { const open = targets(w, user); if (open.length) hex = pick(open) } catch { /* a stale view */ } }
      const ruins = w && chance(.25) ? w.tiles.filter(t => t.feature === 'ruins') : []
      return ruins.length ? {op: 'war.raid', hex: pick(ruins).id} : {op: 'war.attack', hex}
    }
    if (roll < .68) return {op: 'duel.create', game: pick(ids), locale: 'en', sync: chance(.5)}
    if (roll < .73) return codes.length ? {op: 'duel.join', code: pick(codes)} : {op: 'hello'}
    if (roll < .83) {
      if (!m.duels.length) return {op: 'hello'}
      const duel = chance(.7) ? m.duels.at(-1) : pick(m.duels)
      return chance(.35) ? {op: 'duel.ready', duel} : chance(.6) ? {op: 'duel.start', duel} : chance(.5) ? {op: 'duel.state', duel} : {op: 'duel.progress', duel, count: int(9)}
    }
    if (roll < .89) return {op: 'siege.join', size: chance(.6) ? 1 : 5, ...(chance(.45) ? {bots: true} : {}), ...(chance(.25) ? {crew: true} : {})}
    if (roll < .995) {
      if (!m.match) return {op: 'siege.join', size: 1, bots: chance(.5)}
      const v = m.view
      if (chance(.3) || !v || v.status !== 'live' || v.seat < 0) return chance(.06) ? {op: 'siege.leave', match: m.match} : {op: 'siege.state', match: m.match}
      const p = v.state.players[v.seat]
      if (!p.round) return {op: 'siege.move', match: m.match, move: {type: 'choose', seq: p.seq, action: pick(['light', 'heavy', 'shield'])}}
      const ms = Math.max(100, s.clock.now() - v.startAt - p.round.started)
      return {op: 'siege.move', match: m.match, move: {type: 'answer', seq: p.seq, value: chance(.8) ? solve(p.round.flash, ms) : int(4)}}
    }
    return {op: 'fixture.deleteUser'}
  }

  /** Once a player was shown a finished duel, its result stays what they were shown. Replies of one
   * burst may overtake each other, so each is held against what was shown before the burst began. */
  function judge(user, d) {
    const key = d.id + '|' + user, was = verdicts.get(key)
    if (was && d.state !== 'done') fail('a finished duel went back to ' + d.state, {duel: d.id})
    if (was && was.winner !== d.winner) fail('a finished duel changed its winner', {duel: d.id, was: was.winner, now: d.winner})
    if (d.state === 'done') shown.push([key, d.id, d.winner])
  }
  function remember() {
    for (const [key, duel, winner] of shown.splice(0)) {
      const was = verdicts.get(key)
      if (was && was.winner !== winner) fail('a finished duel changed its winner', {duel, was: was.winner, now: winner})
      verdicts.set(key, {winner})
    }
  }
  function learn(user, sent, reply, mine) {
    const m = mem[user]
    if (sent.op === 'fixture.deleteUser' && reply.ok) { Object.assign(m, {tickets: [], duels: [], match: null, view: null, todo: []}); banners.delete(user); return }
    // A key answers one result for ever: nothing is played or paid twice, and a settled round never turns into
    // a refusal. Requests that cross the deletion of their own account prove nothing either way.
    if (sent.op === 'round.finish' && !gone.has(user)) {
      const was = finished.get(sent.key)
      if (!mine && reply.ok) fail('a round was settled by another player', {key: sent.key})
      if (mine && reply.ok) {
        if (was !== undefined && (was !== reply.score || reply.repeat !== true)) fail('a settled round was settled again', {key: sent.key, was, now: reply.score})
        finished.set(sent.key, reply.score)
      } else if (mine && was !== undefined) fail('a settled round was refused', {key: sent.key, error: reply.error})
    }
    if (!reply.ok) return
    if (reply.ticket) m.tickets.push({key: reply.ticket.key, seed: reply.ticket.seed})
    if (typeof reply.realm === 'string' && sent.op.startsWith('war.')) realms.add(reply.realm)
    if (sent.op === 'duel.create') {
      const duel = reply.duel.id, rival = pick(users.filter(id => id !== user)), last = id => () => {
        const t = mem[id].tickets.at(-1)
        return t ? {op: 'round.finish', key: t.key, moves: {seed: t.seed, score: int(101)}} : null
      }
      mem[rival].todo.push(() => ({op: 'duel.join', code: reply.duel.code}), () => ({op: 'duel.ready', duel}), () => ({op: 'duel.start', duel}),
        () => ({op: 'duel.start', duel}), last(rival), last(rival))
      m.todo.push(() => ({op: 'duel.ready', duel}), () => ({op: 'duel.start', duel}), () => ({op: 'duel.start', duel}), last(user), last(user))
    }
    if (sent.op === 'siege.join' && reply.match.status === 'lobby' && (reply.match.size !== sent.size || !!reply.match.crews !== (sent.crew === true))) {
      fail('asked for one kind of Siege and was seated in a lobby of another', {asked: sent, got: [reply.match.size, !!reply.match.crews]})
    }
    if (reply.duel) {
      if (!m.duels.includes(reply.duel.id)) m.duels.push(reply.duel.id)
      if (!duels.has(reply.duel.id)) { duels.set(reply.duel.id, new Set()); codes.push(reply.duel.code) }
      duels.get(reply.duel.id).add(user)
      judge(user, reply.duel)
    }
    if (reply.match) {
      Object.assign(m, {match: reply.match.id, view: reply.match})
      if (!matches.has(reply.match.id)) matches.set(reply.match.id, {last: null})
    }
    if (sent.op === 'siege.leave') Object.assign(m, {match: null, view: null})
  }

  async function check() {
    if (s.errors.length) fail('server error', String(s.errors[0]?.stack ?? s.errors[0]))
    for (const id of realms) {
      const doc = await s.store.doc('realm', id)
      if (!doc) fail('a realm vanished', id)
      const w = doc.data.world, roll = w.crews.flatMap(c => c.members).sort()
      if (JSON.stringify(roll) !== JSON.stringify(Object.keys(w.players).sort()) || new Set(roll).size !== roll.length) fail('crew rolls and players differ', {id})
      for (const c of w.crews) if (c.members.length > w.limit || c.gold < 0) fail('a crew is over its limit or in debt', {id, crew: c.id})
      for (const [name, p] of Object.entries(w.players)) {
        if (!Number.isInteger(p.banners) || p.banners < 0 || p.banners > 5 || !Number.isInteger(p.scouts) || p.scouts < 0) fail('impossible banners or scouts', {id, p})
        if (!w.crews[p.crew]?.members.includes(name)) fail('a player is not on the roll of their crew', {id, name: short(name)})
        const day = Math.floor(w.now / DAY), was = banners.get(name)
        if (was && was.day === day && p.banners > was.banners) fail('banners came back within one day', {name: short(name), was: was.banners, now: p.banners})
        if (!was || was.day <= day) banners.set(name, {day, banners: p.banners})
      }
      if (w.now > w.end) fail('a world is past its season', {id})
      const pairs = w.flags.map(f => [Math.floor(f.at / DAY), Math.min(f.winner, f.loser), Math.max(f.winner, f.loser)].join())
      if (new Set(pairs).size !== pairs.length) fail('two flags for one pair and day', {id, pairs})
      if ((doc.tag === 'open') !== (w.now < w.end && w.crews.some(c => c.members.length < w.limit))) fail('a realm is listed wrongly as open or full', {id, tag: doc.tag})
    }
    for (const user of users) {
      const p = (await s.store.doc('player', user))?.data
      if (!p) continue
      if (p.realm && !(await s.store.doc('realm', p.realm))?.data.world.players[user]) fail('a player points at a realm that does not hold them', {user: short(user)})
      const open = p.war ? await s.store.ticket(p.war) : null
      if (p.war && (!open || open.user !== user || !['war', 'raid'].includes(open.kind) || open.settledAt !== null)) fail('a player holds a war round that is not open', {user: short(user)})
      if (p.duels.length > 8) fail('too many duels', {user: short(user), n: p.duels.length})
      const items = (await s.store.feed(user, 0, 1000)).map(f => f.id)
      if (items.some((id, i) => i && id <= items[i - 1])) fail('news ids do not increase', {user: short(user)})
    }
    for (const [id, seats] of duels) {
      const doc = await s.store.doc('duel', id)
      if (!doc || doc.data.seats.length < 1 || doc.data.seats.length > 2) fail('a duel vanished or has a third seat', {id})
      // What the two players are told agrees, and stays agreed.
      const views = []
      for (const user of seats) {
        const reply = await s.as(user)({op: 'duel.state', duel: id})
        if (reply.ok) { judge(user, reply.duel); remember(); views.push(reply.duel) }
      }
      if (views.length === 2 && (views[0].state !== views[1].state || views[0].winner !== views[1].winner)) fail('two players see different results of one duel', {id})
    }
    const rank = {lobby: 0, live: 1, done: 2}
    for (const [id, seen] of matches) {
      const doc = await s.store.doc('siege', id), was = seen.last
      if (!doc) { if (was && was.status !== 'lobby') fail('a started match vanished', {id}); continue }
      const d = doc.data, humans = d.seats.flatMap((x, i) => x ? [i] : [])
      if (was) {
        if (rank[d.status] < rank[was.status] || doc.v < was.v) fail('a match went backwards', {id, from: was.status, to: d.status})
        if (was.status !== 'lobby') {
          if (d.startAt !== was.startAt || JSON.stringify(d.bots) !== JSON.stringify(was.bots)) fail('a running match changed its start or its bots', {id})
          if (d.seats.some((x, i) => x !== was.seats[i] && x !== null)) fail('a running match changed its seats', {id})
          if (d.state.at < was.state.at || d.state.hp.some((hp, i) => hp > was.state.hp[i])) fail('a fight went backwards', {id})
        }
      }
      if (d.status === 'live' && (!was || was.status === 'lobby')) {
        if (d.bots.length && !humans.every(i => d.wants[i])) fail('bots were seated without every player agreeing', {id})
        if (d.bots.length + humans.length !== d.seats.length) fail('a match started with an empty seat', {id})
        if (d.crews && ![0, 1].every(side => humans.some(i => Math.floor(i / d.size) === side))) fail('a crew match started without both crews', {id})
      }
      seen.last = {status: d.status, v: doc.v, startAt: d.startAt, bots: d.bots, seats: d.seats, state: {at: d.state.at, hp: d.state.hp}}
    }
  }

  for (let i = 0; i < bursts; i++) {
    const calls = []
    for (let k = 1 + int(chance(.2) ? 8 : 3); k > 0; k--) {
      const user = pick(users), sent = await ask(user), mine = sent.op === 'round.finish' && mem[user].tickets.some(t => t.key === sent.key)
      if (sent.op === 'fixture.deleteUser') {
        gone.add(user)
        calls.push(s.store.forget(user).then(() => learn(user, sent, {ok:true}, mine)))
      } else calls.push(s.as(user)(sent).then(reply => learn(user, sent, reply, mine)))
    }
    await Promise.all(calls)
    gone.clear()
    remember()
    await check()
    const t = r()
    s.clock.tick(t < .5 ? int(1500) : t < .75 ? int(9000) : t < .87 ? int(70_000) : t < .975 ? int(14 * MIN) : t < .996 ? int(30 * HOUR) : int(31 * DAY))
  }
  // Everybody opens the app once more. It leads nobody back to a duel that is over, and no match
  // whose time is up may still be waiting for its result.
  s.clock.tick(5 * MIN)
  for (const user of users) {
    for (const duel of (await s.as(user)({op: 'hello'})).duels) {
      const reply = await s.as(user)({op: 'duel.state', duel})
      if (!reply.ok || reply.duel.state === 'done') fail('the app was led back to a duel that is over', {user: short(user), duel})
    }
  }
  for (const [id] of matches) {
    const d = (await s.store.doc('siege', id))?.data
    if (d && d.status === 'live' && d.seats.some(Boolean)) fail('a match that ran out was never recorded', {id})
  }
  await check()
}

test('rooms: a request sent again after a lost reply takes no second seat, start, clock or score', async () => {
  let now = T0
  const {call} = createRooms({now: () => now}), host = 'room-host', friends = ['friend-a', 'friend-b', 'friend-c', 'friend-d']
  const twice = async (user, ask) => {
    const first = await call(user, ask), second = await call(user, ask)
    assert.deepEqual(second, first, ask.op + ' sent twice')
    return first
  }
  const {code} = (await call(host, {op: 'create', game: 'scale', locale: 'en', capacity: 5})).room
  // A lost reply to create leaves a room the host has never seen. It stays in their list.
  const orphan = (await call(host, {op: 'create', game: 'scale', locale: 'en', capacity: 5})).room.code
  assert.deepEqual((await call(host, {op: 'recent'})).recent.sort(), [code, orphan].sort())
  const seats = []
  for (const friend of friends) seats.push((await twice(friend, {op: 'join', code})).room.me)
  assert.deepEqual(seats, [2, 3, 4, 5])
  assert.equal((await call('friend-e', {op: 'join', code})).error, 'full')
  assert.equal((await twice(host, {op: 'start', code})).room.phase, 'playing')

  const everyone = [host, ...friends], tickets = []
  for (const user of everyone) tickets.push((await twice(user, {op: 'play', code})).ticket)
  for (const t of tickets) assert.deepEqual(t, tickets[0], 'one deal for every seat')
  const round = scale.generate(tickets[0].seed, tickets[0].difficulty, tickets[0].locale, tickets[0].mode), piece = chain[round.piece]
  const good = {guess: piece.truth}, poor = {guess: Math.ceil(piece.lo / piece.step) * piece.step}
  // All five finish at the same moment, and each sends it twice.
  now += 4000
  const replies = await Promise.all(everyone.flatMap((user, i) => [0, 1].map(() => call(user, {op: 'finish', code, moves: i === 4 ? poor : good}))))
  assert.ok(replies.every(x => x.ok))
  now += 9000
  const end = await twice(host, {op: 'finish', code, moves: poor})            // a later, worse copy changes nothing
  assert.equal(end.room.phase, 'done')
  assert.deepEqual(end.room.standings.map(x => [x.seat, x.score, x.ms]), [[1, 100, 4000], [2, 100, 4000], [3, 100, 4000], [4, 100, 4000], [5, end.room.standings[4].score, 4000]])
  assert.ok(end.room.standings[4].score < 100)
  assert.equal((await twice(host, {op: 'play', code})).ticket, undefined, 'a finished seat gets no second round')
})
