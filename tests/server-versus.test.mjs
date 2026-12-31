// Duels, Siege and forgetting an account, on the memory store and on the real SQL.
import test from 'node:test'
import assert from 'node:assert/strict'
import {SIEGE_MS, gradeFlash} from '../packages/game-core/siege.ts'
import {DAY, T0, onEachStore, u} from '../server/testkit.mjs'

const MIN = 60_000
const idle = {ready: false, started: false, done: false, progress: 0, score: null, ms: null}
const news = async (s, id) => (await s.as(id)({op: 'sync', after: 0})).items.map(item => [item.type, item.data.kind])
/** The value that wins a flash when sent two seconds after it appeared. */
function solve(flash) {
  if (flash.kind === 'line') {
    const orders = cells => cells.length < 2 ? [cells] : cells.flatMap((c, i) => orders(cells.filter((_, j) => j !== i)).map(rest => [c, ...rest]))
    return orders([0, 1, 2, 3, 4, 5, 6, 7, 8].filter(c => !flash.path.includes(c))).find(tail => gradeFlash(flash, tail, 2000))
  }
  for (let value = 0; value <= 1000; value++) if (gradeFlash(flash, value, 2000) === true) return value
  throw new Error('no winning answer for ' + flash.kind)
}

await onEachStore(test, it => {
  it('retries a lost invitation on the same host and rejects changed rules', async s => {
    const ann = s.as(u.ann)
    const args = {op:'duel.create',game:'scale',locale:'en',sync:true,attempt:'invite-1029384756'}
    const both = await Promise.all([ann(args),ann(args)])
    assert.ok(both.every(r => r.ok))
    assert.deepEqual(both[0].duel, both[1].duel)
    const again = await ann(args)
    assert.equal(again.duel.code,both[0].duel.code)
    assert.equal((await ann({op:'hello'})).duels.length,1)
    assert.equal((await s.call(u.ann,{...args,sync:false})).status,400)
    assert.notEqual((await s.as(u.bob)(args)).duel.code,again.duel.code)
    assert.notEqual((await ann({...args,attempt:'invite-1029384757'})).duel.code,again.duel.code)
  })

  it('plays an open duel on one server seed: the first score becomes the target', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const made = (await ann({op: 'duel.create', game: 'top', locale: 'en', variant: 'calm'})).duel
    assert.match(made.code, /^[2-9A-Z]{6}$/)
    assert.deepEqual(made, {id: made.id, code: made.code, game: 'top', difficulty: 'medium', sync: false, state: 'open', startAt: null,
      expiresAt: T0 + DAY, seat: 0, me: idle, rival: null, winner: null}, 'an untimed variant is never ranked')
    assert.deepEqual((await ann({op: 'hello'})).duels, [made.id])

    const ta = (await ann({op: 'duel.start', duel: made.id})).ticket
    assert.deepEqual(ta, {key: ta.key, kind: 'duel', id: 'top', mode: 'duel', seed: ta.seed, difficulty: 'medium', locale: 'en', duel: made.id,
      issuedAt: T0, expiresAt: T0 + 10 * MIN})
    assert.deepEqual((await ann({op: 'duel.start', duel: made.id})).ticket, ta)
    const fa = await s.play(u.ann, ta, 70, 8000)
    assert.deepEqual([fa.score, fa.duel.state, fa.duel.me, fa.duel.winner], [70, 'open', {...idle, started: true, done: true, score: 70, ms: 8000}, null])

    assert.equal((await cy({op: 'duel.join', code: 'ZZZZZZ'})).error, 'duel')
    assert.equal((await cy({op: 'duel.state', duel: made.id})).error, 'duel', 'only the two players see a duel')
    const joined = (await bob({op: 'duel.join', code: made.code.toLowerCase()})).duel
    assert.deepEqual([joined.seat, joined.state, joined.rival], [1, 'live', {...idle, started: true, done: true, score: 70, ms: 8000}])
    assert.deepEqual((await bob({op: 'duel.join', code: made.code})).duel, joined)
    assert.equal((await cy({op: 'duel.join', code: made.code})).error, 'duel', 'a duel has two seats')

    const tb = (await bob({op: 'duel.start', duel: made.id, locale: 'hr'})).ticket
    assert.deepEqual([tb.seed, tb.difficulty, tb.locale, tb.target, tb.duel], [ta.seed, 'medium', 'hr', 70, made.id])
    assert.notEqual(tb.key, ta.key)
    const fb = await s.play(u.bob, tb, 70, 6000)
    assert.deepEqual([fb.duel.state, fb.duel.winner, fb.duel.me.ms, fb.duel.rival.score], ['done', 1, 6000, 70], 'equal scores: the faster round wins')
    const seen = (await ann({op: 'duel.state', duel: made.id})).duel
    assert.deepEqual([seen.state, seen.winner, seen.seat, seen.rival], ['done', 1, 0, {...idle, started: true, done: true, score: 70, ms: 6000}])
    assert.deepEqual([(await ann({op: 'hello'})).duels, (await bob({op: 'hello'})).duels], [[], []])
    assert.deepEqual([await news(s, u.ann), await news(s, u.bob)], [[['duel', 'joined'], ['duel', 'done']], []])
    assert.equal((await ann({op: 'round.finish', key: ta.key, moves: {seed: ta.seed, score: 100}})).duel.winner, 1, 'a replay cannot change the result')
  })

  it('ends a duel by forfeit, by expiry, and caps how many one player may open', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    const one = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
    await bob({op: 'duel.join', code: one.code})
    await s.play(u.ann, (await ann({op: 'duel.start', duel: one.id})).ticket, 40)
    await bob({op: 'duel.start', duel: one.id})
    s.clock.tick(10 * MIN + 1)
    const forfeit = (await bob({op: 'duel.state', duel: one.id})).duel
    assert.deepEqual([forfeit.state, forfeit.winner, forfeit.me.score, forfeit.me.done], ['done', 0, 0, true], 'a round that ran out scores nothing')

    const two = (await ann({op: 'duel.create', game: 'top', locale: 'en'})).duel
    await bob({op: 'duel.join', code: two.code})
    s.clock.tick(DAY + 1)
    const lapsed = (await ann({op: 'duel.state', duel: two.id})).duel
    assert.deepEqual([lapsed.state, lapsed.winner], ['done', null])
    assert.equal((await ann({op: 'duel.start', duel: two.id})).error, 'duel')

    for (let i = 0; i < 8; i++) assert.equal((await ann({op: 'duel.create', game: 'line', locale: 'en'})).ok, true)
    assert.equal((await ann({op: 'duel.create', game: 'line', locale: 'en'})).error, 'limit')
    assert.equal((await s.call(u.ann, {op: 'duel.create', game: 'line', locale: 'en', variant: 'nope'})).status, 400)
  })

  it('starts a live duel for both players at one server instant and hides scores until both finish', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    const made = (await ann({op: 'duel.create', game: 'line', locale: 'en', sync: true, difficulty: 'hard', variant: 'big'})).duel
    assert.deepEqual([made.sync, made.variant, made.difficulty, made.expiresAt], [true, 'big', 'hard', T0 + 15 * MIN])
    await bob({op: 'duel.join', code: made.code})
    assert.deepEqual(await ann({op: 'duel.start', duel: made.id}), {ok: false, now: T0, error: 'wait'})
    const ready = (await ann({op: 'duel.ready', duel: made.id})).duel
    assert.deepEqual([ready.state, ready.startAt, ready.me.ready, ready.rival.ready], ['ready', null, true, false])
    s.clock.tick(1000)
    const go = (await bob({op: 'duel.ready', duel: made.id})).duel, startAt = T0 + 4000
    assert.deepEqual([go.state, go.startAt], ['live', startAt])
    assert.deepEqual(await ann({op: 'duel.start', duel: made.id}), {ok: false, now: T0 + 1000, error: 'wait', startAt})

    s.clock.set(startAt)
    const ta = (await ann({op: 'duel.start', duel: made.id})).ticket
    s.clock.tick(2000)
    const tb = (await bob({op: 'duel.start', duel: made.id})).ticket
    for (const t of [ta, tb]) {
      assert.deepEqual([t.seed, t.issuedAt, t.expiresAt, t.variant, t.difficulty, t.target], [ta.seed, startAt, startAt + 10 * MIN, 'big', 'hard', undefined],
        'both rounds are timed from the shared start, whenever the ticket is fetched')
    }
    assert.deepEqual(await ann({op: 'duel.progress', duel: made.id, count: 3}), {ok: true, now: startAt + 2000})
    assert.equal((await bob({op: 'duel.state', duel: made.id})).duel.rival.progress, 3)
    const live = (await s.heard()).filter(m => m.topic === 'user:' + u.bob && m.payload.data.kind === 'progress')
    assert.deepEqual(live.map(m => [m.event, m.payload]), [['duel', {id: 0, at: startAt + 2000, type: 'duel', data: {duel: made.id, kind: 'progress', count: 3}}]])

    s.clock.set(startAt + 20_000)
    const fa = await ann({op: 'round.finish', key: ta.key, moves: {seed: ta.seed, score: 80}})
    assert.deepEqual([fa.elapsedMs, fa.duel.me.score, fa.duel.rival.score, fa.duel.winner, fa.duel.state], [20_000, 80, null, null, 'live'])
    const hidden = (await bob({op: 'duel.state', duel: made.id})).duel.rival
    assert.deepEqual(hidden, {...idle, ready: true, started: true, done: true, progress: 3}, 'the first score stays hidden')
    s.clock.set(startAt + 25_000)
    const fb = await bob({op: 'round.finish', key: tb.key, moves: {seed: tb.seed, score: 90}})
    assert.deepEqual([fb.elapsedMs, fb.duel.winner, fb.duel.rival.score, fb.duel.state], [25_000, 1, 80, 'done'])
    assert.deepEqual((await ann({op: 'duel.state', duel: made.id})).duel.rival.score, 90)
    assert.deepEqual(await news(s, u.ann), [['duel', 'joined'], ['duel', 'start'], ['duel', 'done']])
    assert.deepEqual(await news(s, u.bob), [['duel', 'ready'], ['duel', 'start'], ['duel', 'played']])
  })

  it('plays a 1v1 Siege against a labeled bot on the server clock', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    const m = (await ann({op: 'siege.join', size: 1, bots: true})).match, startAt = T0 + 3000
    assert.deepEqual(m, {id: m.id, size: 1, v: 1, status: 'live', startAt, seat: 0, bots: [1], humans: 1, consent: 1, consented: true,
      state: {seed: 0, size: 1, at: 0, ended: false, hp: [20, 20], shields: [false, false], events: [],
        players: [{seq: 0, readyAt: 0, streak: 0, round: null}, {seq: 0, readyAt: 0, streak: 0, round: null}]}, outcome: null})
    assert.notEqual((await s.store.doc('siege', m.id)).data.state.seed, 0, 'the seed stays on the server')
    assert.equal((await ann({op: 'hello'})).siege, m.id)
    const move = (seq, more) => ({op: 'siege.move', match: m.id, move: {seq, ...more}})

    const early = await ann(move(0, {type: 'choose', action: 'light'}))
    assert.deepEqual([early.accepted, early.match.v, early.match.state.at], [false, 1, 0], 'nothing moves before the start')
    assert.deepEqual([(await bob({op: 'siege.state', match: m.id})).error, (await bob(move(0, {type: 'choose', action: 'light'}))).error], ['match', 'match'])

    s.clock.set(startAt + 600)
    const chosen = await ann(move(0, {type: 'choose', action: 'light'}))
    const mine = chosen.match.state.players[0]
    assert.deepEqual([chosen.accepted, chosen.match.state.at, mine.seq, mine.round.action, mine.round.started, mine.round.expires], [true, 600, 1, 'light', 600, 5200])
    assert.ok(chosen.match.v > 1)
    const replay = await ann(move(0, {type: 'choose', action: 'heavy'}))
    assert.deepEqual([replay.accepted, replay.match.v, replay.match.state.players[0].round.action], [false, chosen.match.v, 'light'], 'a replayed move is ignored')
    for (const bad of [null, 7, {}, {type: 'answer', seq: 1}, {type: 'answer', seq: 1, value: 'x'}, {type: 'answer', seq: 1, value: 0, at: 99}]) {
      assert.equal((await ann({op: 'siege.move', match: m.id, move: bad})).accepted, false, JSON.stringify(bad))
    }

    s.clock.set(startAt + 2600)
    const answered = await ann(move(1, {type: 'answer', value: solve(mine.round.flash)}))
    const shot = answered.match.state.events.find(e => e.seat === 0)
    assert.deepEqual([answered.accepted, shot.at, shot.action, shot.target, ['hit', 'blocked'].includes(shot.result)], [true, 2600, 'light', 1, true])
    assert.ok(answered.match.state.players[1].seq > 0, 'the bot plays on the same clock')

    const same = (await ann({op: 'siege.state', match: m.id})).match
    assert.deepEqual([same.v, same.state.at], [answered.match.v, 2600], 'asking again at the same instant writes nothing')
    s.clock.set(startAt + 2700)
    const back = (await ann({op: 'siege.state', match: (await ann({op: 'hello'})).siege})).match
    assert.equal(back.state.at, 2700, 'a returning player gets the state at the server clock')

    s.clock.set(startAt + SIEGE_MS + 5000)
    const over = (await ann({op: 'siege.state', match: m.id})).match
    assert.deepEqual([over.status, over.state.ended, over.state.at <= SIEGE_MS], ['done', true, true])
    const [me, bot] = over.state.hp
    assert.equal(over.outcome, me === bot ? 'draw' : me > bot ? 'win' : 'loss')
    assert.ok(over.state.events.some(e => e.seat === 1), 'the bot acted')
    const after = await ann(move(over.state.players[0].seq, {type: 'choose', action: 'light'}))
    assert.deepEqual([after.accepted, after.match.v], [false, over.v])
    assert.equal((await ann({op: 'hello'})).siege, null)
    assert.equal((await ann({op: 'siege.join', size: 1, bots: true})).match.id !== m.id, true)
  })

  it('offers a finished Siege only to its own seats until Continue or the next join', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const {match: lobby} = await ann({op:'siege.join', size:1})
    const {match: live} = await bob({op:'siege.join', size:1})
    assert.equal(live.id, lobby.id)
    const hello = user => user({op:'hello'})
    const check = async (user, active, finished) => {
      const info = await hello(user)
      assert.deepEqual([info.siege, info.siegeResult],[active, finished])
    }
    await check(ann, live.id, undefined)
    s.clock.set(live.startAt + SIEGE_MS + 1)
    await check(ann, null, live.id) // nobody polled the last turn
    await check(bob, null, live.id)
    await check(cy, null, undefined)
    const read = {op:'siege.state',match:live.id}
    assert.equal((await cy(read)).error,'match')
    const verdict = (await ann(read)).match
    assert.equal(verdict.status,'done')
    assert.ok(verdict.state.ended)
    await check(ann, null, live.id) // a state reply can still get lost
    const ack = {op:'siege.leave',match:live.id}
    assert.equal((await ann(ack)).ok,true)
    await check(ann, null, undefined)
    await check(bob, null, live.id)
    assert.deepEqual((await ann(read)).match,verdict)
    const {match: next} = await bob({op:'siege.join',size:5})
    assert.notEqual(next.id,live.id)
    assert.equal((await bob(ack)).ok,true)
    await check(bob, next.id, undefined) // acknowledgement raced a newer join
    assert.equal((await ann(ack)).ok,true)
    await check(ann, null, undefined)
  })

  it('times out the result offer one day after the actual finish and omits abandoned lobbies', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    await bob({op:'siege.join',size:5})
    const {match} = await ann({op:'siege.join',size:1,bots:true})
    s.clock.set(match.startAt + SIEGE_MS + 1)
    const final = (await ann({op:'siege.state',match:match.id})).match
    const info = await bob({op:'hello'})
    assert.equal(info.siege,null)
    assert.equal(info.siegeResult,undefined)
    s.clock.set(match.startAt + final.state.at + DAY - 1)
    assert.equal((await ann({op:'hello'})).siegeResult,match.id)
    s.clock.tick(1)
    assert.equal((await ann({op:'hello'})).siegeResult,undefined)
  })

  it('seats humans only, and fills with bots only when every seated player agreed', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy), dee = s.as(u.dee)
    const a = (await ann({op: 'siege.join', size: 1})).match
    assert.deepEqual([a.status, a.startAt, a.seat, a.humans, a.bots, a.consent, a.consented], ['lobby', null, 0, 1, [], 0, false])
    for (let i = 0; i < 6; i++) {
      s.clock.tick(10_000)
      assert.equal((await ann({op: 'siege.state', match: a.id})).match.status, 'lobby', 'waiting never starts a match with bots')
    }
    const b = (await bob({op: 'siege.join', size: 1})).match
    assert.deepEqual([b.id, b.seat, b.status, b.startAt, b.bots, b.humans], [a.id, 1, 'live', T0 + 63_000, [], 2])
    assert.deepEqual([await news(s, u.ann), await news(s, u.bob)], [[['siege', 'start']], [['siege', 'start']]])
    assert.deepEqual((await s.heard()).filter(x => x.topic === 'siege:' + a.id).map(x => [x.event, x.payload.status, x.payload.startAt]), [['state', 'live', T0 + 63_000]])

    // A five a side lobby: two players, then a third, each must agree before bots fill it.
    const c = (await cy({op: 'siege.join', size: 5})).match
    assert.notEqual(c.id, a.id)
    const d = (await dee({op: 'siege.join', size: 5})).match
    assert.deepEqual([d.id, d.seat, d.humans, d.status], [c.id, 5, 2, 'lobby'], 'the second player sits on the other side')
    const yes = (await cy({op: 'siege.join', size: 5, bots: true})).match
    assert.deepEqual([yes.status, yes.consent, yes.consented], ['lobby', 1, true])
    const wait = (await dee({op: 'siege.state', match: c.id})).match
    assert.deepEqual([wait.status, wait.consent, wait.consented], ['lobby', 1, false])
    const eve = (await s.as(u.eve)({op: 'siege.join', size: 5})).match
    assert.deepEqual([eve.id, eve.seat, eve.humans, eve.consent], [c.id, 1, 3, 1])
    assert.equal((await dee({op: 'siege.join', size: 5, bots: true})).match.status, 'lobby', 'two of three agreed')
    const go = (await s.as(u.eve)({op: 'siege.join', size: 5, bots: true})).match
    assert.deepEqual([go.status, go.bots, go.humans, go.consent, go.startAt], ['live', [2, 3, 4, 6, 7, 8, 9], 3, 3, s.clock.now() + 3000])

    // Asking for bots without a seat is a private match that starts at once.
    const solo = (await s.as(u.fay)({op: 'siege.join', size: 5, bots: true})).match
    assert.deepEqual([solo.status, solo.bots, solo.humans], ['live', [1, 2, 3, 4, 5, 6, 7, 8, 9], 1])
    assert.equal((await s.call(u.fay, {op: 'siege.join', size: 3})).status, 400)
  })

  it('frees a lobby seat that went silent, and lets players leave a lobby but not a live match', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const a = (await ann({op: 'siege.join', size: 1})).match
    s.clock.tick(30_001)
    const b = (await bob({op: 'siege.join', size: 1})).match
    assert.deepEqual([b.id !== a.id, b.status, b.seat, b.humans], [true, 'lobby', 0, 1], 'the silent player is not matched')
    assert.deepEqual([(await ann({op: 'siege.state', match: a.id})).error, (await ann({op: 'hello'})).siege], ['match', null])
    assert.equal(await s.store.doc('siege', a.id), null)

    assert.deepEqual(await bob({op: 'siege.leave', match: b.id}), {ok: true, now: T0 + 30_001})
    assert.deepEqual([(await bob({op: 'hello'})).siege, await s.store.doc('siege', b.id)], [null, null])
    const c = (await cy({op: 'siege.join', size: 1})).match
    assert.equal((await ann({op: 'siege.join', size: 1})).match.id, c.id)
    assert.deepEqual(await ann({op: 'siege.leave', match: c.id}), {ok: false, now: T0 + 30_001, error: 'rule', reason: 'Match is live'})
    assert.equal((await ann({op: 'siege.join', size: 1})).match.id, c.id, 'joining again returns to the live match')
  })

  it('plays a crew Siege on Saturday and plants the flag once', async s => {
    const blue = ['ann', 'bob', 'cy', 'dee', 'eve'].map(n => u[n]), red = ['fay', 'gus', 'hal', 'ivy', 'jon'].map(n => u[n])
    let realm
    for (const id of blue) realm = (await s.as(id)({op: 'war.join', crew: 0})).realm
    for (const id of red) await s.as(id)({op: 'war.join', crew: 1})
    const ann = s.as(u.ann), fay = s.as(u.fay)
    const ask = {op: 'siege.join', size: 5, crew: true}
    assert.deepEqual(await ann(ask), {ok: false, now: s.clock.now(), error: 'rule', reason: 'No Saturday match'})
    assert.equal((await s.as(u.kim)(ask)).error, 'no_realm')
    // Fixture: the two crews share a border.
    await s.edit('realm', realm, data => {
      const w = data.world, hex = w.crews[0].visible.find(id => w.tiles[id].owner === null)
      w.tiles[hex].owner = 0
      w.tiles[w.adj[hex].find(id => w.tiles[id].owner === null && !w.tiles[id].water)].owner = 1
    })
    assert.equal((await ann({...ask, size: 1})).error, 'rule')
    const a = (await ann(ask)).match
    assert.deepEqual([a.status, a.seat, a.crews, a.humans], ['lobby', 0, [0, 1], 1])
    assert.equal((await ann({...ask, bots: true})).match.status, 'lobby', 'bots never stand in for a whole crew')
    const f = (await fay(ask)).match
    assert.deepEqual([f.id, f.seat, f.status, f.consent], [a.id, 5, 'lobby', 1])
    const go = (await fay({...ask, bots: true})).match
    assert.deepEqual([go.status, go.bots, go.humans], ['live', [1, 2, 3, 4, 6, 7, 8, 9], 2])

    s.clock.set(go.startAt + SIEGE_MS)
    const over = (await ann({op: 'siege.state', match: a.id})).match
    const [mine, theirs] = over.state.hp
    assert.equal(over.status, 'done')
    assert.notEqual(mine, theirs, 'this seed has a winner')
    const winner = mine > theirs ? 0 : 1, flags = (await s.store.doc('realm', realm)).data.world.flags
    assert.deepEqual(flags.map(x => [x.winner, x.loser]), [[winner, 1 - winner]])
    assert.equal((await fay({op: 'siege.state', match: a.id})).match.outcome, winner === 1 ? 'win' : 'loss')
    assert.equal((await s.store.doc('realm', realm)).data.world.flags.length, 1, 'one flag, however often the result is read')
    for (const id of [...blue, ...red]) assert.deepEqual((await news(s, id)).filter(x => x[0] === 'siege').at(-1), ['siege', 'flag'])
    assert.equal((await ann(ask)).reason, 'No Saturday match', 'one crew Siege per pair and Saturday')
  }, {at: Date.UTC(2027, 0, 2, 10)})

  it('forgets an account everywhere', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const {realm} = await cy({op: 'war.join'})
    await ann({op: 'war.join', crew: 0})
    await cy({op: 'war.chat', code: 'thanks'})
    const open = (await cy({op: 'round.start', game: 'top', mode: 'daily', locale: 'en'})).ticket
    await s.play(u.cy, (await cy({op: 'round.start', game: 'line', mode: 'daily', locale: 'en'})).ticket, 50)
    await cy({op: 'round.report', prompt: 'countries', text: 'Atlantis', locale: 'en'})
    const duel = (await cy({op: 'duel.create', game: 'top', locale: 'en'})).duel
    await bob({op: 'duel.join', code: duel.code})
    const lobby = (await cy({op: 'siege.join', size: 5})).match
    await ann({op: 'siege.join', size: 5})
    assert.ok((await cy({op: 'hello'})).feed > 0)

    await s.store.forget(u.cy)
    assert.deepEqual(await cy({op: 'hello'}), {ok: true, now: s.clock.now(), user: u.cy, day: '2026-12-31', realm: null, siege: null, duels: [], feed: 0, wire: 2})
    assert.deepEqual([(await cy({op: 'reports.mine'})).reports, (await cy({op: 'sync', after: 0})).items], [[], []])
    assert.equal((await cy({op: 'round.finish', key: open.key, moves: {seed: open.seed, score: 100}})).error, 'ticket')
    const status = await cy({op: 'daily.status'})
    assert.deepEqual([status.streak, status.games.line, status.games.top], [0, {state: 'open'}, {state: 'open'}])
    for (const [kind, id] of [['realm', realm], ['duel', duel.id], ['siege', lobby.id]]) {
      assert.ok(!JSON.stringify(await s.store.doc(kind, id)).includes(u.cy), kind + ' no longer names the player')
    }
    assert.equal(await s.store.doc('player', u.cy), null)
    const home = await ann({op: 'war.state'})
    assert.deepEqual([home.world.crews[0].members, Object.keys(home.world.players), home.world.chat], [[u.ann], [u.ann], []])
    const ended = (await bob({op: 'duel.state', duel: duel.id})).duel
    assert.deepEqual([ended.state, ended.winner, ended.seat], ['done', null, 1])
    const seat = (await ann({op: 'siege.state', match: lobby.id})).match
    assert.deepEqual([seat.status, seat.humans, seat.seat], ['lobby', 1, 5])
    assert.equal((await cy({op: 'war.join'})).realm, realm, 'a forgotten player can start again')
  })
})
