// Rounds, the daily, Nobody Said That snapshots and answer reports, on every store.
import test from 'node:test'
import assert from 'node:assert/strict'
import {dailySeed} from '../packages/game-core/common.ts'
import {nobody, nobodyPanel, reviewedRoster, snapshotFromHistory} from '../packages/game-core/nobody.ts'
import {chain, scale} from '../packages/game-core/scale.ts'
import {top, topTurns} from '../packages/game-core/top.ts'
import {registry} from '../server/registry.ts'
import {DAY, FLOOR, T0, fakes, onEachStore, u} from '../server/testkit.mjs'

const MIN = 60_000
const daily = (game = 'top') => ({op: 'round.start', game, mode: 'daily', locale: 'en'})
const endless = (game = 'top', more = {}) => ({op: 'round.start', game, mode: 'endless', locale: 'en', ...more})
const finish = (t, score, more = {}) => ({op: 'round.finish', key: t.key, moves: {seed: t.seed, score}, ...more})

await onEachStore(test, it => {
  it('refuses callers without a session, and asks it cannot read', async s => {
    assert.deepEqual(await s.call(null, {op: 'hello'}), {status: 401, body: {ok: false, now: T0, error: 'auth'}})
    for (const user of ['', '__proto__', 'constructor', 'a b', 'x'.repeat(129), 7, {}]) {
      assert.equal((await s.call(user, {op: 'hello'})).status, 401)
    }
    for (const ask of [null, [], {}, {op: 5}, 'hello']) {
      assert.deepEqual((await s.call(u.ann, ask)), {status: 400, body: {ok: false, now: T0, error: 'bad_request'}})
    }
    for (const op of ['nope', 'toString', '__proto__', 'round']) {
      assert.deepEqual((await s.call(u.ann, {op})), {status: 400, body: {ok: false, now: T0, error: 'unknown_op'}})
    }
    for (const ask of [{op: 'round.start', game: 'chess', mode: 'daily', locale: 'en'}, {op: 'round.start', game: 'top', mode: 'war', locale: 'en'},
      {op: 'round.start', game: 'top', mode: 'daily', locale: 'de'}, {op: 'round.finish', key: 5}, {op: 'sync', after: -1}, {op: 'sync'}]) {
      assert.equal((await s.call(u.ann, ask)).status, 400, JSON.stringify(ask))
    }
    assert.deepEqual(await s.as(u.ann)({op: 'hello'}),
      {ok: true, now: T0, user: u.ann, day: '2026-12-31', realm: null, siege: null, duels: [], feed: 0, wire: 2})
  })

  it('deals one daily per game and UTC day from the server seed, and settles it once', async s => {
    const ann = s.as(u.ann)
    // The seed, the level and the absence of a variant are the server's choice, whatever is asked for.
    const t = (await ann({...daily(), difficulty: 'easy', variant: 'calm'})).ticket
    assert.deepEqual(t, {key: t.key, kind: 'daily', id: 'top', mode: 'daily', seed: dailySeed('top', '2026-12-31'), difficulty: 'medium',
      locale: 'en', day: '2026-12-31', issuedAt: T0, expiresAt: T0 + 15 * MIN})
    s.clock.tick(2000)
    const same = (await ann({...daily(), locale: 'hr'})).ticket
    assert.deepEqual(same, t, 'asking again returns the running round, still timed from its first deal')
    assert.deepEqual((await ann({op: 'daily.status'})).games.top, {state: 'started'})

    const done = await s.play(u.ann, t, 80, 3000)
    assert.deepEqual(done, {ok: true, now: T0 + 5000, score: 80, elapsedMs: 5000, daily: {day: '2026-12-31', streak: 1}})
    const again = await ann(finish(t, 100))
    assert.deepEqual(again, {...done, repeat: true}, 'a replayed key answers the stored result')
    assert.deepEqual(await ann(daily()), {ok: false, now: T0 + 5000, error: 'daily_used'})

    const status = await ann({op: 'daily.status'})
    assert.deepEqual([status.day, status.resetAt, status.streak], ['2026-12-31', Date.UTC(2027, 0, 1), 1])
    assert.deepEqual(status.games.top, {state: 'done', score: 80})
    assert.deepEqual(status.games.scale, {state: 'open'})

    const bob = (await s.as(u.bob)(daily())).ticket
    assert.equal(bob.seed, t.seed, 'everyone gets the same daily')
    assert.notEqual(bob.key, t.key)
    assert.equal((await s.as(u.bob)(finish(t, 100))).error, 'ticket', 'a key only works for the player it was dealt to')
    assert.equal((await ann({op: 'round.finish', key: 'nosuchkey0', moves: {}})).error, 'ticket')

    s.clock.set(Date.UTC(2027, 0, 1, 0, 0, 1))
    const next = (await ann(daily())).ticket
    assert.deepEqual([next.day, next.seed], ['2027-01-01', dailySeed('top', '2027-01-01')])
    assert.notEqual(next.seed, t.seed)
  })

  it('locks the daily when it is dealt, finished or not', async s => {
    const ann = s.as(u.ann), t = (await ann(daily())).ticket
    s.clock.tick(15 * MIN + 1)
    assert.equal((await ann(finish(t, 100))).error, 'expired')
    assert.equal((await ann(finish(t, 100))).error, 'expired')
    assert.equal((await ann(daily())).error, 'daily_used')
    const status = await ann({op: 'daily.status'})
    assert.deepEqual([status.games.top, status.streak], [{state: 'done'}, 0], 'a daily that ran out counts for nothing')
  })

  it('keeps a streak through two missed days, not three', async s => {
    const ann = s.as(u.ann)
    const on = async (day, game = 'top') => {
      s.clock.set(T0 + day * DAY)
      return (await s.play(u.ann, (await ann(daily(game))).ticket, 50)).daily.streak
    }
    assert.deepEqual([await on(0), await on(0, 'scale'), await on(1), await on(4), await on(8)], [1, 1, 2, 3, 1])
    s.clock.set(T0 + 11 * DAY)
    assert.equal((await ann({op: 'daily.status'})).streak, 1)
    s.clock.set(T0 + 12 * DAY)
    assert.equal((await ann({op: 'daily.status'})).streak, 0)
  })

  it('measures time itself: too fast, too late and made-up results are refused', async s => {
    const ann = s.as(u.ann), t = (await ann(endless())).ticket
    s.clock.tick(FLOOR - 1)
    assert.deepEqual(await ann(finish(t, 100)), {ok: false, now: T0 + FLOOR - 1, error: 'too_fast'})
    assert.equal((await ann(finish({...t, seed: t.seed + 1}, 100))).error, 'too_fast')
    s.clock.tick(1)
    for (const moves of [null, 5, [], {}, {seed: t.seed}, {seed: t.seed + 1, score: 100}, {seed: t.seed, score: 101}, {seed: t.seed, score: 1.5}]) {
      assert.equal((await ann({op: 'round.finish', key: t.key, moves})).error, 'invalid_moves', JSON.stringify(moves))
    }
    // Refusals settle nothing, and a score or a time sent beside the moves is ignored.
    const done = await ann(finish(t, 61, {score: 100, elapsedMs: 999_999, issuedAt: 0}))
    assert.deepEqual(done, {ok: true, now: T0 + FLOOR, score: 61, elapsedMs: FLOOR})

    const late = (await ann(endless())).ticket
    s.clock.tick(15 * MIN + 1)
    assert.equal((await ann(finish(late, 100))).error, 'expired')
    const edge = (await ann(endless())).ticket
    s.clock.tick(15 * MIN)
    assert.equal((await ann(finish(edge, 100))).score, 100, 'the last millisecond still counts')
  })

  it('deals endless rounds from its own dice, with known variants only', async s => {
    const ann = s.as(u.ann)
    const a = (await ann(endless('line', {locale: 'bs'}))).ticket, b = (await ann(endless('line'))).ticket
    assert.deepEqual([a.kind, a.mode, a.difficulty, a.locale, a.variant, a.day], ['endless', 'endless', 'easy', 'bs', undefined, undefined])
    assert.notEqual(a.seed, b.seed)
    assert.notEqual(a.key, b.key)
    const calm = (await ann(endless('line', {difficulty: 'hard', variant: 'calm'}))).ticket
    assert.deepEqual([calm.difficulty, calm.variant], ['hard', 'calm'])
    assert.equal((await s.call(u.ann, endless('line', {variant: 'huge'}))).status, 400)
    assert.equal((await s.call(u.ann, endless('line', {difficulty: 'brutal'}))).status, 400)
  })

  it('refuses a game it has no plugin for, and plays one that is passed in', async s => {
    const ann = s.as(u.ann)
    assert.deepEqual(await ann(daily('lasso')), {ok: false, now: T0, error: 'game'})
    assert.deepEqual(Object.keys((await ann({op: 'daily.status'})).games), ['top'])
    assert.equal((await s.play(u.ann, (await ann(daily('top'))).ticket, 9)).score, 9)
  }, {registry: {top: fakes.top}})

  it('replays To Scale and Top This with the real plugins', async s => {
    const ann = s.as(u.ann)
    const t = (await ann(daily('scale'))).ticket, round = scale.generate(t.seed, t.difficulty, t.locale, t.mode), piece = chain[round.piece]
    s.clock.tick(100)
    assert.equal((await ann({op: 'round.finish', key: t.key, moves: {guess: piece.truth}})).error, 'too_fast')
    s.clock.tick(2900)
    assert.equal((await ann({op: 'round.finish', key: t.key, moves: {guess: piece.hi * 10}})).error, 'invalid_moves')
    assert.deepEqual(await ann({op: 'round.finish', key: t.key, moves: {guess: piece.truth}}),
      {ok: true, now: T0 + 3000, score: 100, elapsedMs: 3000, daily: {day: '2026-12-31', streak: 1}})

    const e = (await ann(endless('top', {difficulty: 'hard', locale: 'hr'}))).ticket
    const game = top.generate(e.seed, e.difficulty, e.locale, e.mode), picks = topTurns(game).map(turn => turn.winner)
    s.clock.tick(30_000)
    const wrong = await ann({op: 'round.finish', key: e.key, moves: {picks: [...picks, 0]}})
    assert.equal(wrong.error, 'invalid_moves')
    const done = await ann({op: 'round.finish', key: e.key, moves: {picks}})
    assert.deepEqual([done.score, done.elapsedMs], [top.score({round: game, moves: {picks}, elapsedMs: 30_000}), 30_000])
    assert.ok(done.score > 0)
  }, {registry})

  it('scores Nobody Said That against answers frozen at UTC midnight', async s => {
    const history = []
    // One endless easy round: a single prompt, answered with the k-th least popular pick.
    const answer = async (name, k, locale = 'en') => {
      const t = (await s.as(u[name])(endless('nobody', {locale}))).ticket
      const round = nobody.generate(t.seed, t.difficulty, t.locale, t.mode, t.snapshot), panel = nobodyPanel(round, 0)
      const pick = panel.picks[k % panel.picks.length], moves = {answers: [{id: round.ids[0], text: pick.name, ms: 3000}]}
      s.clock.tick(1000)
      assert.equal((await s.as(u[name])({op: 'round.finish', key: t.key, moves})).error, 'invalid_moves', 'thinking time cannot exceed elapsed time')
      s.clock.tick(3000)
      const done = await s.as(u[name])({op: 'round.finish', key: t.key, moves})
      assert.equal(done.score, nobody.score({round, moves, elapsedMs: 4000}), 'the app and the server score alike')
      history.push({participant: name, locale, prompt: round.ids[0], qid: pick.qid, atMs: s.clock.now()})
      return {t, round, panel}
    }
    const first = await answer('ann', 0)
    assert.deepEqual(first.t.snapshot, {locale: 'en', cutoffMs: Date.UTC(2026, 11, 31), counts: {[first.round.ids[0]]: {}}})
    for (let i = 0; i < 45; i++) await answer(['ann', 'bob', 'cy', 'dee'][i % 4], i % 7, i % 9 === 8 ? 'bs' : 'en')
    const today = (await s.as(u.eve)(endless('nobody'))).ticket
    assert.deepEqual(Object.values(today.snapshot.counts), [{}], 'answers given today do not move today\'s crowd')

    s.clock.set(Date.UTC(2027, 0, 1, 9))
    const cutoff = Date.UTC(2027, 0, 1), seen = new Set()
    for (let i = 0; i < 12; i++) {
      const {t, round, panel} = await answer('eve', 3)
      const expected = snapshotFromHistory('en', cutoff, history)
      assert.deepEqual(t.snapshot, {locale: 'en', cutoffMs: cutoff, counts: {[round.ids[0]]: {...expected.counts[round.ids[0]]}}})
      assert.equal(panel.sample, Object.values(expected.counts[round.ids[0]] ?? {}).reduce((sum, n) => sum + n, 0))
      seen.add(panel.sample > 0)
    }
    assert.ok(seen.has(true), 'yesterday\'s answers are in today\'s crowd')
  }, {registry})

  it('applies a batch whole or not at all, also when twenty arrive at once', async s => {
    const store = s.store, doc = (id, v, n) => ({kind: 'duel', id, v, tag: null, data: {n}})
    const ticket = (key, more = {}) => ({key, user: u.ann, kind: 'endless', game: 'top', mode: 'endless', seed: 1, difficulty: 'easy', locale: 'en',
      variant: null, day: '2026-12-31', issuedAt: T0, expiresAt: T0 + 1, cutoffMs: null, ref: null, meta: null, settledAt: null, score: null,
      elapsedMs: null, result: null, ...more})
    const settle = key => ({key, at: T0 + 5, score: 9, elapsedMs: 5, result: {}})
    const report = {id: 'report-one', user: u.ann, prompt: 'countries', locale: 'en', text: 'Atlantis', folded: 'atlantis', day: '2026-12-31', at: T0}
    const news = (data = {}) => [{user: u.ann, type: 'war', at: T0, data}]
    assert.equal(await store.commit({docs: [doc('a', 0, 0), doc('b', 0, 0)], issue: [ticket('ticket-one'), ticket('daily-one', {kind: 'daily'})], report}), 'ok')
    assert.equal(await store.commit({settle: settle('ticket-one')}), 'ok')
    assert.deepEqual([(await store.doc('duel', 'a')).v, (await store.ticket('ticket-one')).score], [1, 9])

    // Each batch below has one part that must be refused. None of its other parts may be written.
    const refused = [
      ['conflict', {docs: [doc('a', 1, 1), doc('b', 7, 1)]}],
      ['conflict', {docs: [doc('a', 1, 1), doc('a2', 5, 1)]}],
      ['conflict', {docs: [doc('a', 1, 1), doc('b', 0, 1)]}],
      ['conflict', {docs: [doc('a', 1, 1)], drop: [{kind: 'duel', id: 'b', v: 7}]}],
      ['conflict', {docs: [doc('a', 1, 1), doc('c', 0, 1)], issue: [ticket('ticket-two'), ticket('ticket-one')]}],
      ['settled', {docs: [doc('a', 1, 1)], issue: [ticket('ticket-two')], settle: settle('ticket-one')}],
      ['settled', {docs: [doc('a', 1, 1)], settle: settle('no-such-key')}],
      ['daily_used', {docs: [doc('a', 1, 1)], issue: [ticket('ticket-two'), ticket('daily-two', {kind: 'daily'})]}],
      ['duplicate', {docs: [doc('a', 1, 1)], issue: [ticket('ticket-two')], report: {...report, id: 'report-two', text: 'ATLANTIS'}}],
    ]
    for (const [expected, batch] of refused) {
      assert.equal(await store.commit({...batch, feed: news(), cast: [{topic: 'user:' + u.ann, event: 'war', payload: {}}]}), expected, JSON.stringify(batch))
      assert.deepEqual([(await store.doc('duel', 'a')), await store.doc('duel', 'c'), await store.ticket('ticket-two'), await store.feedHead(u.ann), (await s.heard()).length],
        [doc('a', 1, 0), null, null, 0, 0], expected + ' left something behind')
    }

    const writes = await Promise.all(Array.from({length: 20}, (_, i) => store.commit({docs: [doc('a', 1, i + 1)], feed: news({i: i + 1})})))
    assert.deepEqual([writes.filter(r => r === 'ok').length, writes.filter(r => r === 'conflict').length], [1, 19], 'one writer per version')
    const a = await store.doc('duel', 'a'), told = await store.feed(u.ann, 0, 100)
    assert.deepEqual([a.v, told.map(item => item.data.i)], [2, [a.data.n]], 'only the write that went through sent its news')

    assert.equal(await store.commit({issue: [ticket('ticket-three')]}), 'ok')
    const settles = await Promise.all(Array.from({length: 20}, () => store.commit({settle: settle('ticket-three')})))
    assert.deepEqual([settles.filter(r => r === 'ok').length, settles.filter(r => r === 'settled').length], [1, 19], 'a key settles once')
    const deals = await Promise.all(Array.from({length: 20}, (_, i) => store.commit({issue: [ticket('daily-key-' + i, {kind: 'daily', user: u.bob})]})))
    assert.deepEqual([deals.filter(r => r === 'ok').length, deals.filter(r => r === 'daily_used').length], [1, 19], 'one daily per player, game and day')
    assert.equal((await store.dailies(u.bob, '2026-12-31')).length, 1)

    // Batches that touch the same documents in opposite orders must not block each other for good.
    assert.equal(await store.commit({docs: [doc('x', 0, 0), doc('y', 0, 0)]}), 'ok')
    const crossed = await Promise.all(Array.from({length: 24}, (_, i) => store.commit({docs: i % 2 ? [doc('x', 1, i), doc('y', 1, i)] : [doc('y', 1, i), doc('x', 1, i)]})))
    assert.deepEqual([crossed.filter(r => r === 'ok').length, crossed.filter(r => r === 'conflict').length], [1, 23])
    assert.deepEqual([(await store.doc('duel', 'x')).data, (await store.doc('duel', 'x')).v], [(await store.doc('duel', 'y')).data, 2])
  })

  it('collects "my answer should count" once per player and wording, twenty a day', async s => {
    const ann = s.as(u.ann), report = (text, more = {}) => ({op: 'round.report', prompt: 'countries', text, locale: 'en', ...more})
    const first = await ann(report('Atlantis'))
    assert.deepEqual(first, {ok: true, now: T0, report: {id: first.report.id, prompt: 'countries', locale: 'en', text: 'Atlantis', day: '2026-12-31', status: 'pending'}})
    assert.deepEqual((await ann(report('  atlántis '))).report, first.report, 'the same wording is one report')
    assert.notEqual((await ann(report('Atlantis', {locale: 'hr'}))).report.id, first.report.id)
    const known = reviewedRoster('countries', 'en', '2026-12-31')[0].en
    assert.deepEqual(await ann(report(known)), {ok: false, now: T0, error: 'rule', reason: 'Already accepted'})
    for (const ask of [report(''), report('   '), report('x'.repeat(65)), report('a<b>'), report('drop;table'), report(7), report('Atlantis', {prompt: 'nope'}),
      report('Atlantis', {locale: 'de'})]) assert.equal((await s.call(u.ann, ask)).status, 400, JSON.stringify(ask))

    for (let i = 0; i < 18; i++) assert.equal((await ann(report('Qwertia ' + 'abcdefghijklmnopqr'[i]))).ok, true)
    assert.deepEqual(await ann(report('One too many')), {ok: false, now: T0, error: 'limit'})
    assert.equal((await ann({op: 'reports.mine'})).reports.length, 20)
    assert.deepEqual((await s.as(u.bob)({op: 'reports.mine'})).reports, [])
    assert.equal((await s.as(u.bob)(report('Atlantis'))).report.status, 'pending')
    s.clock.tick(DAY)
    assert.equal((await ann(report('One too many'))).report.day, '2027-01-01')
  })
})

test('http: one POST endpoint, the player comes from the verified token only', async () => {
  const {createHandler, MAX_BODY} = await import('../server/http.ts')
  const {createLocal} = await import('../server/local.ts')
  const local = createLocal({now: () => T0, registry: fakes})
  const verify = async token => token === 'good' ? u.ann : token === 'boom' ? Promise.reject(new Error('auth down')) : null
  const handle = createHandler({engine: local.engine, verify, cors: {'Access-Control-Allow-Origin': '*'}, now: () => T0})
  const send = (body, headers = {authorization: 'Bearer good'}, method = 'POST') =>
    handle(new Request('http://local/functions/v1/play', {method, headers, body: method === 'POST' ? body : undefined}))
  const answer = async res => [res.status, await res.json()]

  const ok = await send(JSON.stringify({op: 'hello', user: u.bob}))
  assert.deepEqual([ok.status, ok.headers.get('cache-control'), ok.headers.get('access-control-allow-origin')], [200, 'no-store', '*'])
  assert.equal((await ok.json()).user, u.ann, 'a user named in the body is ignored')
  assert.deepEqual(await answer(await send(JSON.stringify({op: 'war.state'}))), [200, {ok: false, now: T0, error: 'no_realm'}], 'a refusal is still 200')
  for (const headers of [{}, {authorization: 'good'}, {authorization: 'Bearer bad'}, {authorization: 'Bearer boom'}, {authorization: 'Basic good'}]) {
    assert.deepEqual(await answer(await send(JSON.stringify({op: 'hello'}), headers)), [401, {ok: false, now: T0, error: 'auth'}], JSON.stringify(headers))
  }
  for (const body of ['', '{', 'null', '[]', JSON.stringify({op: 'hello', pad: 'x'.repeat(MAX_BODY)})]) {
    assert.deepEqual(await answer(await send(body)), [400, {ok: false, now: T0, error: 'bad_request'}], body.slice(0, 20))
  }
  assert.deepEqual(await answer(await send(JSON.stringify({op: 'nope'}))), [400, {ok: false, now: T0, error: 'unknown_op'}])
  assert.equal((await send(undefined, {authorization: 'Bearer good'}, 'GET')).status, 405)
  const preflight = await send(undefined, {}, 'OPTIONS')
  assert.deepEqual([preflight.status, preflight.headers.get('access-control-allow-origin')], [200, '*'])
})
