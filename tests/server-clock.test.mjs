// The server's clock against the real games, on every store. No fakes: each round is dealt by
// the server, built from its ticket as the app builds it, played by the game's own solver and
// sent as the moves the app would send. Time runs from the deal to the receipt of the moves,
// so these tests pin where honest timing is accepted, where impossible timing is refused
// without spending the round, where each limit ends to the millisecond, what a lost request,
// a lost reply and an interruption cost, and that no day depends on the server's time zone.
import test from 'node:test'
import assert from 'node:assert/strict'
import {dailySeed, ids, points, utcDate} from '../packages/game-core/common.ts'
import {LASSO_FAST_MS, LASSO_SLOW_MS, lasso, lassoSolution} from '../packages/game-core/lasso.ts'
import {LINE_SPECS, line, solveLine} from '../packages/game-core/line.ts'
import {lockpick, lockpickLetters, lockpickView} from '../packages/game-core/lockpick.ts'
import {PROMPT_MS, nobody, nobodyPanel, nobodyResult} from '../packages/game-core/nobody.ts'
import {STOPWATCH_TARGET_MS, perfect, solveRound} from '../packages/game-core/perfect.ts'
import {chain, newComparison, scale} from '../packages/game-core/scale.ts'
import {top, topTurns} from '../packages/game-core/top.ts'
import {touchdown, touchdownPlace} from '../packages/game-core/touchdown.ts'
import {COUNTDOWN_MS, LIMIT_MS} from '../server/engine.ts'
import {registry} from '../server/registry.ts'
import {DAY, T0, onEachStore, u} from '../server/testkit.mjs'

const MIN = 60_000
/** How long each kind of round stays open after it is dealt. */
const LIMIT = {daily: 15 * MIN, endless: 15 * MIN, duel: 10 * MIN, war: 10 * MIN, raid: 10 * MIN}
const locales = ['en', 'bs', 'hr', 'sr'], levels = ['easy', 'medium', 'hard']
const VARIANTS = {lockpick: ['four'], scale: [0, 1, 2, 3, 4, 5, 6].map(n => 'step-' + n), lasso: ['calm'],
  line: ['calm', '5x5', '6x6', '7x7'], perfect: ['calm']}
const real = {registry}
const plugins = {nobody, lockpick, scale, touchdown, lasso, line, perfect, top}

/** The round as the app builds it from a ticket: generateRound in src/Arcade.tsx. */
function roundOf(t) {
  const {id, seed, difficulty, locale, mode, variant} = t
  if (id === 'scale' && variant && /^step-[0-6]$/.test(variant)) return newComparison(+variant.slice(-1), seed, difficulty, mode)
  if (id === 'nobody') return nobody.generate(seed, difficulty, locale, mode, t.snapshot)
  if (id === 'lasso' || id === 'line' || id === 'lockpick' || id === 'perfect') return plugins[id].generate(seed, difficulty, locale, mode, variant)
  return plugins[id].generate(seed, difficulty, locale, mode)
}
/** The rarest accepted answer of a prompt, as a player would type it. */
const rarest = (round, i) => nobodyPanel(round, i).picks.find(p => nobodyResult(round, i, p.name)?.pick?.qid === p.qid)
/** Honest moves that finish a round, from each game's own solver. */
const solvers = {
  nobody: (round, ms = 3000) => ({answers: round.ids.map((id, i) => ({id, text: rarest(round, i).name, ms}))}),
  // Each secret word in turn. A lock that letters of the earlier words already opened needs no word of its own.
  lockpick: round => {
    const guesses = []
    for (const word of round.secrets) if (!lockpickView(round, guesses).solved) guesses.push(lockpickLetters(word, round.locale))
    return {guesses}
  },
  scale: round => ({guess: chain[round.piece].truth}),
  touchdown: round => { const {lat, lon} = touchdownPlace(round); return {lat, lon} },
  lasso: round => lassoSolution(round),
  line: round => ({path: solveLine(round)}),
  perfect: round => solveRound(round),
  top: round => ({picks: topTurns(round).map(turn => turn.winner)}),
}
const solve = (t, ...more) => solvers[t.id](roundOf(t), ...more)
/** What the game itself gives these moves after this long. */
const worth = (t, moves, elapsedMs) => {
  const input = {round: roundOf(t), moves, elapsedMs}
  assert.ok(plugins[t.id].validate(input), 'the game accepts these moves: ' + t.id)
  return plugins[t.id].score(input)
}
const begin = (game, mode = 'endless', more = {}) => ({op: 'round.start', game, mode, locale: 'en', ...more})
const send = (t, moves) => ({op: 'round.finish', key: t.key, moves})
const truth = async (s, realm) => (await s.store.doc('realm', realm)).data.world
/** The neutral hex a crew can attack from the first minute. */
const starter = (w, crew) => w.crews[crew].visible.find(id => w.tiles[id].owner === null)
const hasWatch = t => roundOf(t).tests.some(x => x.kind === 'stopwatch')
/** The first day from T0 whose daily Perfect has a stopwatch, with its Calm replacement. */
const watchDay = (() => {
  for (let at = T0; ; at += DAY) {
    const round = perfect.generate(dailySeed('perfect', utcDate(at)), 'medium', 'en', 'daily')
    if (round.tests.some(x => x.kind === 'stopwatch') && round.calmReplacement) return at
  }
})()

/** Instants around New Year at which every zone below is on another calendar day than UTC at least once. */
const EVE = Date.UTC(2026, 11, 31, 23, 50), NEW_YEAR = Date.UTC(2027, 0, 1)
/** Minutes behind UTC, as Date.getTimezoneOffset reports them in January. */
const ZONES = {'UTC': 0, 'Pacific/Kiritimati': -840, 'Pacific/Pago_Pago': 660, 'Europe/Sarajevo': -60, 'America/St_Johns': 210, 'Asia/Kathmandu': -345}
/** Run with the process in another time zone. Node applies a changed TZ at once, on every platform. */
async function inZone(zone, work) {
  const before = process.env.TZ
  process.env.TZ = zone
  try {
    assert.equal(new Date(EVE).getTimezoneOffset(), ZONES[zone], 'the process really runs in ' + zone)
    return await work()
  } finally {
    if (before === undefined) delete process.env.TZ
    else process.env.TZ = before
  }
}

await onEachStore(test, it => {
  it('settles every game at an honest pace, at every level, in every language and variant', async s => {
    assert.deepEqual(LIMIT_MS, LIMIT)
    const ann = s.as(u.ann), asks = [], PACE = 20_000
    for (const game of ids) for (const difficulty of levels) for (const locale of locales) asks.push(begin(game, 'endless', {difficulty, locale}))
    for (const [game, list] of Object.entries(VARIANTS)) for (const variant of list) asks.push(begin(game, 'endless', {variant}))
    for (const game of ids) asks.push(begin(game, 'daily'))
    for (const ask of asks) {
      const label = JSON.stringify(ask), t = (await ann(ask)).ticket, moves = solve(t)
      assert.equal(t.expiresAt - t.issuedAt, LIMIT[t.kind], label)
      s.clock.tick(PACE)
      const done = await ann(send(t, moves))
      assert.deepEqual([done.ok, done.elapsedMs, done.score, done.repeat], [true, PACE, worth(t, moves, PACE), undefined], label)
      assert.ok(done.score > 0, label)
      if (t.kind === 'daily') assert.deepEqual(done.daily, {day: '2026-12-31', streak: 1}, label)
    }
    assert.deepEqual(Object.values((await ann({op: 'daily.status'})).games).map(g => g.state), ids.map(() => 'done'))
  }, real)

  it('takes every game as a duel round and as an attack, built from the ticket as the app builds it', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), PACE = 20_000
    for (const [i, game] of ids.entries()) {
      const level = levels[i % 3], locale = locales[i % 4]
      const made = (await ann({op: 'duel.create', game, locale, difficulty: level})).duel
      const t = (await ann({op: 'duel.start', duel: made.id})).ticket, moves = solve(t)
      assert.deepEqual([t.kind, t.id, t.mode, t.difficulty, t.locale, t.expiresAt - t.issuedAt], ['duel', game, 'duel', level, locale, LIMIT.duel], game)
      s.clock.tick(PACE)
      const done = await ann(send(t, moves))
      assert.deepEqual([done.ok, done.elapsedMs, done.score, done.duel.me.score, done.duel.me.ms], [true, PACE, worth(t, moves, PACE), done.score, PACE], game)
    }
    const {realm} = await ann({op: 'war.join'})
    await bob({op: 'war.join', crew: 0})
    const world = await truth(s, realm), hex = starter(world, 0)
    for (const [i, game] of ids.entries()) {
      // Reset the same neutral hex between trials. A visible 100 must refuse
      // a new ticket, and a perfect solution must still beat 99.
      const as = i < 4 ? ann : bob, ask = {op: 'war.attack', hex, locale: locales[i % 4]}
      await s.edit('realm', realm, data => { data.world.tiles[hex] = {...world.tiles[hex], game, score: 100} })
      assert.equal((await as(ask)).reason, 'Attack unavailable', game)
      await s.edit('realm', realm, data => { data.world.tiles[hex].score = 99 })
      const issued = await as(ask)
      assert.equal(issued.ok, true, game)
      const t = issued.ticket, moves = solve(t), expected = worth(t, moves, PACE)
      assert.deepEqual([t.kind, t.id, t.mode, t.difficulty, t.target, t.expiresAt - t.issuedAt], ['war', game, 'war', 'medium', 99, LIMIT.war], game)
      s.clock.tick(PACE)
      const done = await as(send(t, moves))
      assert.deepEqual([done.ok, done.elapsedMs, done.score, done.war.captured, done.war.stale, done.war.me.banners],
        [true, PACE, expected, expected > 99, false, 4 - i % 4], game)
      assert.equal(done.war.world.tiles[hex].owner, expected > 99 ? 0 : null, game)
    }
  }, real)

  it('answers malformed moves of every game with a refusal, never an error, and still takes the honest ones', async s => {
    const ann = s.as(u.ann)
    // Never moves of any game, as a whole packet or in place of one of its parts.
    const part = [null, '', 'moves', true, [], {}, [null], [[]], {length: 3}, 1e308, -1e308, Array(500).fill(0), 'x'.repeat(4000)]
    const whole = [...part, 0, -1, 1.5, {moves: {}}]
    for (const game of ids) {
      const t = (await ann(begin(game, 'daily'))).ticket, honest = solve(t)
      s.clock.tick(20_000)
      const packets = [...whole]
      for (const key of Object.keys(honest)) {
        const {[key]: _, ...rest} = honest
        packets.push(rest, ...part.map(value => ({...honest, [key]: value})))
      }
      for (const moves of packets) {
        const {status, body} = await s.call(u.ann, send(t, moves))
        assert.ok(status < 500 && body.ok === false && ['invalid_moves', 'too_fast'].includes(body.error),
          game + ' ' + JSON.stringify(moves).slice(0, 60) + ' -> ' + status + ' ' + JSON.stringify(body).slice(0, 80))
      }
      assert.deepEqual((await ann({op: 'daily.status'})).games[game], {state: 'started'}, game)
      const done = await ann(send(t, honest))
      assert.deepEqual([done.ok, done.elapsedMs, done.score, done.repeat, done.daily], [true, 20_000, worth(t, honest, 20_000), undefined, {day: '2026-12-31', streak: 1}], game)
    }
    assert.deepEqual(s.errors, [])
  }, real)

  it('refuses moves that arrive sooner than they can be made, and spends nothing on the refusal', async s => {
    const ann = s.as(u.ann)
    // The shortest time in which each game's finished round is taken, in ms from the deal.
    const fastest = {nobody: 250, lockpick: 350, scale: 250, touchdown: 250, lasso: 1600, line: 625, perfect: 900 + STOPWATCH_TARGET_MS, top: 1200}
    for (const game of ids) {
      let t = (await ann(begin(game))).ticket
      while (game === 'perfect' && !hasWatch(t)) t = (await ann(begin(game))).ticket
      // Calm play of Nobody Said That has no prompt clock and reports no thinking time.
      const moves = game === 'nobody' ? solve(t, 0) : solve(t), floor = fastest[game]
      assert.equal(registry[game].floor(moves), floor, game)
      s.clock.tick(floor - 1)
      assert.deepEqual(await ann(send(t, moves)), {ok: false, now: t.issuedAt + floor - 1, error: 'too_fast'}, game)
      s.clock.tick(1)
      const done = await ann(send(t, moves))
      assert.deepEqual([done.ok, done.elapsedMs, done.score, done.repeat], [true, floor, worth(t, moves, floor), undefined], game)
    }

    // A refused daily is still the running daily, and its later honest receipt is its first.
    const t = (await ann(begin('lasso', 'daily'))).ticket, moves = solve(t)
    s.clock.tick(1599)
    assert.equal((await ann(send(t, moves))).error, 'too_fast')
    assert.deepEqual((await ann({op: 'daily.status'})).games.lasso, {state: 'started'})
    // A second server whose clock runs behind the one that dealt the round takes nothing either.
    s.clock.tick(-5000)
    assert.equal((await ann(send(t, moves))).error, 'too_fast')
    s.clock.tick(5001)
    const done = await ann(send(t, moves))
    assert.deepEqual([done.score, done.elapsedMs, done.daily, done.repeat], [100, 1600, {day: '2026-12-31', streak: 1}, undefined])
    // That holds for moves with no floor of their own: a Calm round of Nobody Said That in which every prompt was passed.
    const n = (await ann(begin('nobody'))).ticket, passes = {answers: roundOf(n).ids.map(id => ({id, text: null, ms: 0}))}
    assert.equal(registry.nobody.floor(passes), 0)
    s.clock.tick(-1)
    assert.equal((await ann(send(n, passes))).error, 'too_fast')
    s.clock.tick(1)
    const none = await ann(send(n, passes))
    assert.deepEqual([none.ok, none.score, none.elapsedMs], [true, 0, 0])
  }, real)

  it('holds Nobody Said That to twenty seconds a prompt and to the time that has really passed', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const t = (await ann(begin('nobody', 'daily'))).ticket
    assert.equal(roundOf(t).ids.length, 5)
    // Five answers, each in the last millisecond of its prompt, are 99 995 ms of thinking.
    const slow = solve(t, PROMPT_MS - 1)
    s.clock.tick(5 * (PROMPT_MS - 1) - 1)
    assert.equal((await ann(send(t, slow))).error, 'invalid_moves', 'more thinking than time has passed')
    assert.deepEqual((await ann({op: 'daily.status'})).games.nobody, {state: 'started'})
    s.clock.tick(1)
    const done = await ann(send(t, slow))
    assert.deepEqual([done.ok, done.elapsedMs, done.daily], [true, 99_995, {day: '2026-12-31', streak: 1}])
    assert.equal(done.score, worth(t, solve(t), 15_000), 'the score is the answers, not the pace')

    // One prompt, long after the deal, so only its own twenty seconds decide.
    const e = (await ann(begin('nobody'))).ticket, [id] = roundOf(e).ids, text = solve(e).answers[0].text
    s.clock.tick(MIN)
    const refused = [[{id, text, ms: PROMPT_MS}, 'an answer at the buzzer is a pass'], [{id, text, ms: PROMPT_MS + 1}, 'after the buzzer'],
      [{id, text: null, ms: PROMPT_MS + 1}, 'a pass after the buzzer'], [{id, text, ms: -1}, 'before the prompt'], [{id, text, ms: 1.5}, 'half a millisecond'],
      [{id, text, ms: '3000'}, 'text for a time'], [{id, text}, 'no time'], [{id, text, ms: 2 ** 53}, 'beyond any clock']]
    for (const [move, why] of refused) assert.equal((await ann(send(e, {answers: [move]}))).error, 'invalid_moves', why)
    const passed = await ann(send(e, {answers: [{id, text: null, ms: PROMPT_MS}]}))
    assert.deepEqual([passed.ok, passed.score, passed.elapsedMs], [true, 0, MIN], 'a prompt that ran out is a pass')

    // The longest honest round: every prompt ran out, 100 seconds on the clocks.
    const tb = (await bob(begin('nobody', 'daily'))).ticket, passes = {answers: roundOf(tb).ids.map(id => ({id, text: null, ms: PROMPT_MS}))}
    s.clock.tick(5 * PROMPT_MS - 1)
    assert.equal((await bob(send(tb, passes))).error, 'invalid_moves')
    s.clock.tick(1)
    const idle = await bob(send(tb, passes))
    assert.deepEqual([idle.ok, idle.score, idle.elapsedMs], [true, 0, 5 * PROMPT_MS])

    // Calm play has no prompt clock: its answers carry no thinking time and wait only for the typing floor.
    const tc = (await cy(begin('nobody', 'daily'))).ticket, calm = solve(tc, 0)
    s.clock.tick(1249)
    assert.equal((await cy(send(tc, calm))).error, 'too_fast')
    s.clock.tick(1)
    const quiet = await cy(send(tc, calm))
    assert.deepEqual([quiet.ok, quiet.elapsedMs, quiet.score], [true, 1250, done.score])
  }, real)

  it('holds a stopwatch to the time it shows, and plays its Calm replacement without one', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    const t = (await ann(begin('perfect', 'daily'))).ticket, round = roundOf(t), moves = solve(t)
    const at = round.tests.findIndex(x => x.kind === 'stopwatch')
    assert.equal(moves.tests[at].stoppedMs, STOPWATCH_TARGET_MS)
    const watch = stoppedMs => ({tests: moves.tests.map((m, i) => i === at ? {kind: 'stopwatch', stoppedMs} : m)})
    // Seven seconds on the watch were not stopped one second after the deal.
    s.clock.tick(1000)
    assert.equal((await ann(send(t, moves))).error, 'too_fast')
    // A time that is not a number is no time, and buys no shortcut either.
    for (const stoppedMs of ['7000', null, [7000], {}, true]) {
      assert.equal((await ann(send(t, watch(stoppedMs)))).error, 'invalid_moves', JSON.stringify(stoppedMs))
    }
    s.clock.tick(STOPWATCH_TARGET_MS - 101)
    assert.equal((await ann(send(t, moves))).error, 'too_fast', '7899 ms after the deal')
    assert.deepEqual((await ann({op: 'daily.status'})).games.perfect, {state: 'started'})
    s.clock.tick(1)
    const done = await ann(send(t, moves))
    assert.deepEqual([done.ok, done.elapsedMs, done.score, done.daily.streak], [true, 900 + STOPWATCH_TARGET_MS, worth(t, moves, 7900), 1])

    // The watch reads 0.1 to 20 seconds. The app stops it at 15.
    let e = (await bob(begin('perfect'))).ticket
    while (!hasWatch(e)) e = (await bob(begin('perfect'))).ticket
    const other = solve(e), place = other.tests.findIndex(m => m.kind === 'stopwatch')
    const read = stoppedMs => ({tests: other.tests.map((m, i) => i === place ? {kind: 'stopwatch', stoppedMs} : m)})
    s.clock.tick(15_900 - 1)
    assert.equal((await bob(send(e, read(15_000)))).error, 'too_fast')
    s.clock.tick(21_000 - 15_899)
    for (const stoppedMs of [99, 20_001, -7000, 1e9]) {
      assert.notEqual((await bob(send(e, read(stoppedMs)))).ok, true, String(stoppedMs))
    }
    const long = await bob(send(e, read(15_000)))
    assert.deepEqual([long.ok, long.elapsedMs, long.score], [true, 21_000, worth(e, read(15_000), 21_000)])
    assert.ok(long.score < worth(e, other, 21_000), 'eight seconds over is not a perfect stop')

    // Calm play swaps the stopwatch for the round's untimed test, also in the ranked daily.
    const tb = (await bob(begin('perfect', 'daily'))).ticket, swapped = solveRound(roundOf(tb), true)
    assert.ok(swapped.calm === true && swapped.tests.every(m => m.kind !== 'stopwatch'))
    s.clock.tick(899)
    assert.equal((await bob(send(tb, swapped))).error, 'too_fast')
    s.clock.tick(1)
    const quiet = await bob(send(tb, swapped))
    assert.deepEqual([quiet.ok, quiet.elapsedMs, quiet.score], [true, 900, worth(tb, swapped, 900)])

    // The untimed variant of endless play never deals a stopwatch.
    for (let i = 0; i < 6; i++) {
      const c = (await ann(begin('perfect', 'endless', {variant: 'calm'}))).ticket
      assert.deepEqual([c.variant, hasWatch(c)], ['calm', false])
      s.clock.tick(900)
      assert.equal((await ann(send(c, solve(c)))).elapsedMs, 900)
    }
  }, {...real, at: watchDay})

  it('scores One Line and Lasso on the time from the deal to the receipt of the moves', async s => {
    const ann = s.as(u.ann)
    const timed = async (ask, ms, change = m => m) => {
      const t = (await ann(ask)).ticket, moves = change(solve(t))
      s.clock.tick(ms)
      const done = await ann(send(t, moves))
      assert.equal(done.error, undefined, JSON.stringify([ask, ms]))
      assert.deepEqual([done.elapsedMs, done.score], [ms, worth(t, moves, ms)], JSON.stringify([ask, ms]))
      return done.score
    }
    // One Line: full marks up to par, then par over the time taken.
    const par = LINE_SPECS.hard.parTimeMs, hard = begin('line', 'endless', {difficulty: 'hard'})
    assert.deepEqual([LINE_SPECS.easy.parTimeMs, LINE_SPECS.medium.parTimeMs, par], [18_000, 28_000, 42_000])
    assert.deepEqual([await timed(hard, 1225), await timed(hard, par), await timed(hard, 2 * par), await timed(hard, 4 * par), await timed(hard, 15 * MIN)],
      [100, 100, 50, 25, points(100 * par / (15 * MIN))])
    const early = (await ann(hard)).ticket
    s.clock.tick(1224)
    assert.equal((await ann(send(early, solve(early)))).error, 'too_fast', '49 cells take 1225 ms')
    // Lasso: 20 points a group, 5 off a miss, 20 for speed up to half a minute and none from two minutes on.
    const easy = begin('lasso')
    assert.deepEqual([LASSO_FAST_MS, LASSO_SLOW_MS], [30_000, 120_000])
    assert.deepEqual([await timed(easy, 1600), await timed(easy, 30_000), await timed(easy, 75_000), await timed(easy, 120_000), await timed(easy, 15 * MIN)],
      [100, 100, 90, 80, 80])
    const miss = m => ({pulls: [m.pulls.map(group => group[0]), ...m.pulls]})
    assert.deepEqual([await timed(easy, 2000, miss), await timed(easy, 75_000, miss)], [95, 85])

    // Untimed play is endless play only. There the clock costs nothing, up to the last minute of the round.
    for (const game of ['line', 'lasso']) {
      assert.equal(await timed(begin(game, 'endless', {variant: 'calm', difficulty: 'hard'}), 14 * MIN), 100, game)
    }
    const d = (await ann(begin('line', 'daily', {variant: 'calm'}))).ticket
    assert.deepEqual([d.variant, d.difficulty, roundOf(d).calm], [undefined, 'medium', false])
    s.clock.tick(2 * LINE_SPECS.medium.parTimeMs)
    assert.equal((await ann(send(d, solve(d)))).score, 50, 'the daily is timed, whatever is asked for')
  }, real)

  it('counts a round once, at its first receipt: a lost reply costs nothing, a lost request its delay', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy), dee = s.as(u.dee), par = LINE_SPECS.medium.parTimeMs
    // Four players are dealt the daily One Line at the same instant. Each solves it in 28 seconds, its par.
    const t = (await ann(begin('line', 'daily'))).ticket, tb = (await bob(begin('line', 'daily'))).ticket
    const tc = (await cy(begin('line', 'daily'))).ticket, td = (await dee(begin('line', 'daily'))).ticket
    // Ann's reply to the deal is lost. Asking again gives the same round, on the same clock.
    s.clock.tick(4000)
    assert.deepEqual((await ann(begin('line', 'daily'))).ticket, t)
    const moves = solve(t)
    s.clock.tick(par - 4000)
    const done = await ann(send(t, moves))
    assert.deepEqual(done, {ok: true, now: T0 + par, score: 100, elapsedMs: par, daily: {day: '2026-12-31', streak: 1}})
    // Bob's moves are lost on the way and sent again 28 seconds later: one round, played more slowly.
    s.clock.tick(par)
    assert.deepEqual([(await bob(send(tb, solve(tb)))).score, (await bob({op: 'daily.status'})).games.line], [50, {state: 'done', score: 50}])
    // Cy is interrupted and comes back after five minutes, to the same round on the same clock.
    s.clock.set(T0 + 5 * MIN)
    assert.deepEqual((await cy(begin('line', 'daily'))).ticket, tc)
    s.clock.tick(par)
    const slow = await cy(send(tc, solve(tc)))
    assert.deepEqual([slow.score, slow.elapsedMs], [9, 5 * MIN + par])
    // Dee's moves get through a millisecond past the limit. The round is gone, and the daily with it.
    s.clock.set(T0 + LIMIT.daily + 1)
    assert.equal((await dee(send(td, solve(td)))).error, 'expired')
    assert.equal((await dee(begin('line', 'daily'))).error, 'daily_used')
    const status = await dee({op: 'daily.status'})
    assert.deepEqual([status.games.line, status.streak], [{state: 'done'}, 0])
    // The reply to Ann's moves was lost as well. Every resend answers the first receipt: after the
    // limit, after midnight, and whatever moves it carries.
    for (const [ms, again] of [[2000, moves], [DAY, moves], [1, {path: [...moves.path].reverse()}], [1, null]]) {
      s.clock.tick(ms)
      assert.deepEqual(await ann(send(t, again)), {...done, now: s.clock.now(), repeat: true})
    }
    assert.equal((await ann({op: 'daily.status'})).streak, 1)
  }, real)

  it('ends every kind of round at its limit, to the millisecond', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    // Both are dealt the same kind of round at the same instant. One answers in its last millisecond, one a millisecond later.
    const edge = async (label, deal, limit) => {
      const from = s.clock.now(), a = (await deal(ann)).ticket, b = (await deal(bob)).ticket
      assert.deepEqual([a.issuedAt, a.expiresAt, b.expiresAt], [from, from + limit, from + limit], label)
      const moves = solve(a)
      s.clock.set(from + limit)
      const last = await ann(send(a, moves))
      assert.deepEqual([last.ok, last.elapsedMs, last.score], [true, limit, worth(a, moves, limit)], label)
      s.clock.tick(1)
      assert.deepEqual(await bob(send(b, solve(b))), {ok: false, now: from + limit + 1, error: 'expired'}, label)
      assert.equal((await bob(send(b, solve(b)))).error, 'expired', label + ', asked again')
      return {last, a, b}
    }
    for (const game of ids) await edge('endless ' + game, as => as(begin(game)), 15 * MIN)
    await edge('daily', as => as(begin('lockpick', 'daily')), 15 * MIN)
    assert.deepEqual([(await ann({op: 'daily.status'})).games.lockpick, (await bob({op: 'daily.status'})).games.lockpick],
      [{state: 'done', score: 100}, {state: 'done'}])

    // An open duel: each round is timed from its own deal.
    const made = (await ann({op: 'duel.create', game: 'lasso', locale: 'en'})).duel
    await bob({op: 'duel.join', code: made.code})
    await edge('duel', as => as({op: 'duel.start', duel: made.id}), 10 * MIN)
    const lost = (await bob({op: 'duel.state', duel: made.id})).duel
    assert.deepEqual([lost.state, lost.winner, lost.rival.score, lost.me.score, lost.me.ms], ['done', 0, 80, 0, 10 * MIN])

    // An attack and a ruin: the same ten minutes.
    const {realm} = await ann({op: 'war.join'})
    assert.equal((await bob({op: 'war.join', crew: 0})).me.crew, 0)
    const w0 = await truth(s, realm), hex = starter(w0, 0), ruin = w0.tiles.find(x => x.feature === 'ruins').id
    // Whatever the map dealt, both hexes hold Top This here, whose finished round is worth 100 at any pace.
    await s.edit('realm', realm, data => {
      Object.assign(data.world.tiles[hex], {game: 'top', score: 50})
      data.world.tiles[ruin].game = 'top'
      data.world.crews[0].visible.push(ruin)
    })
    const war = await edge('war', as => as({op: 'war.attack', hex}), 10 * MIN)
    assert.deepEqual([war.a.kind, war.a.id, war.a.target <= 50, war.last.score, war.last.war.captured, war.last.war.me.banners],
      ['war', 'top', true, 100, true, 4], 'the last millisecond takes the hex')
    // Bob's round ran out on a hex his own crew had just taken: the round is gone, and nothing more is owed.
    assert.deepEqual([(await bob({op: 'war.state'})).me.banners, (await bob({op: 'hello'})).war, (await truth(s, realm)).tiles[hex].owner], [5, undefined, 0])
    const raid = await edge('raid', as => as({op: 'war.raid', hex: ruin}), 10 * MIN)
    assert.deepEqual([raid.a.kind, raid.a.difficulty, raid.a.target, raid.last.score, raid.last.raid.cleared], ['raid', 'hard', 65, 100, true])
    assert.deepEqual([(await bob({op: 'war.state'})).me.banners, (await bob({op: 'hello'})).war], [5, undefined], 'a ruin costs no banner, in time or not')
  }, real)

  it('times both rounds of a live duel from the instant the server named', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), par = LINE_SPECS.medium.parTimeMs
    const made = (await ann({op: 'duel.create', game: 'line', locale: 'en', sync: true})).duel
    await bob({op: 'duel.join', code: made.code})
    await ann({op: 'duel.ready', duel: made.id})
    s.clock.tick(1000)
    const startAt = (await bob({op: 'duel.ready', duel: made.id})).duel.startAt
    assert.equal(startAt, T0 + 1000 + COUNTDOWN_MS)
    s.clock.set(startAt - 1)
    assert.deepEqual(await ann({op: 'duel.start', duel: made.id}), {ok: false, now: startAt - 1, error: 'wait', startAt})
    s.clock.tick(1)
    const ta = (await ann({op: 'duel.start', duel: made.id})).ticket
    // The rival's deal is asked for five seconds late. Its clock started with the duel all the same.
    s.clock.tick(5000)
    const tb = (await bob({op: 'duel.start', duel: made.id})).ticket
    assert.deepEqual([ta.issuedAt, tb.issuedAt, ta.expiresAt, tb.expiresAt, tb.seed], [startAt, startAt, startAt + 10 * MIN, startAt + 10 * MIN, ta.seed])
    s.clock.set(startAt + par)
    const a = await ann(send(ta, solve(ta)))
    s.clock.set(startAt + par + 5000)
    const b = await bob(send(tb, solve(tb)))
    assert.deepEqual([a.score, a.elapsedMs, b.score, b.elapsedMs], [100, par, points(100 * par / (par + 5000)), par + 5000])
    assert.deepEqual([b.duel.state, b.duel.winner, b.duel.rival.ms, b.duel.me.ms], ['done', 0, par, par + 5000])
    // In its last millisecond a duel round still counts, and both sides see the same end.
    const next = (await ann({op: 'duel.create', game: 'top', locale: 'en', sync: true})).duel
    await bob({op: 'duel.join', code: next.code})
    await ann({op: 'duel.ready', duel: next.id})
    const from = (await bob({op: 'duel.ready', duel: next.id})).duel.startAt
    s.clock.set(from)
    const na = (await ann({op: 'duel.start', duel: next.id})).ticket, nb = (await bob({op: 'duel.start', duel: next.id})).ticket
    s.clock.set(from + 10 * MIN)
    assert.deepEqual([(await ann(send(na, solve(na)))).score, (await ann(send(na, solve(na)))).elapsedMs], [100, 10 * MIN])
    s.clock.tick(1)
    assert.equal((await bob(send(nb, solve(nb)))).error, 'expired')
    const end = (await bob({op: 'duel.state', duel: next.id})).duel
    assert.deepEqual([end.state, end.winner, end.me.score, end.rival.score], ['done', 0, 0, 100])
  }, real)

  it('grants a real round once when its moves arrive twice at the same moment', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    await ann({op: 'war.join'})
    // Ann is in a realm, so her two receipts also race for its world. Bob has none: his race for the round alone.
    const twice = async (as, outcomes) => {
      const t = (await as(begin('nobody', 'daily'))).ticket, moves = solve(t)
      s.clock.tick(20_000)
      const seen = s.race(2), [a, b] = await Promise.all([as(send(t, moves)), as(send(t, moves))])
      assert.deepEqual(seen.slice(0, 2).sort(), outcomes)
      assert.equal([a, b].filter(r => r.repeat).length, 1, 'one receipt settled the round, the other was told its result')
      for (const r of [a, b]) assert.deepEqual([r.ok, r.score, r.elapsedMs, r.daily], [true, worth(t, moves, 20_000), 20_000, {day: '2026-12-31', streak: 1}])
      assert.equal((await as({op: 'daily.status'})).streak, 1)
      return roundOf(t)
    }
    const round = await twice(ann, ['conflict', 'ok'])
    assert.equal((await ann({op: 'war.state'})).me.scouts, 1, 'one scout for one round')
    await twice(bob, ['ok', 'settled'])
    // Tomorrow's crowd holds each answer once a player: two, not four.
    assert.deepEqual(await s.store.counts('en', NEW_YEAR), Object.fromEntries(round.ids.map((id, i) => [id, {[rarest(round, i).qid]: 2}])))
  }, real)

  for (const zone of Object.keys(ZONES)) {
    it('keeps UTC days, limits and the daily reset in ' + zone, async s => {
      const facts = await inZone(zone, async () => {
        const ann = s.as(u.ann), out = []
        const {realm} = await ann({op: 'war.join'}), hex = starter(await truth(s, realm), 0)
        // Ten minutes before the UTC year turns.
        const before = await ann({op: 'daily.status'})
        const t = (await ann(begin('nobody', 'daily'))).ticket, held = (await ann(begin('line', 'daily'))).ticket
        out.push((await ann({op: 'hello'})).day, before.day, before.resetAt, t.day, t.seed, t.snapshot.cutoffMs, t.expiresAt, held.expiresAt)
        s.clock.set(NEW_YEAR - 2 * MIN)
        const attack = (await ann({op: 'war.attack', hex})).ticket
        s.clock.set(NEW_YEAR - 1)
        out.push((await ann({op: 'daily.status'})).day, (await ann({op: 'hello'})).war?.hex === hex, (await ann({op: 'war.attack', hex})).ticket.key === attack.key)
        // The year has turned. Yesterday's round is still yesterday's, and today's daily is open.
        s.clock.set(NEW_YEAR)
        out.push((await ann({op: 'hello'})).war, (await ann({op: 'war.attack', hex})).ticket.key === attack.key)
        s.clock.set(NEW_YEAR + 2 * MIN)
        const done = await ann(send(t, solve(t)))
        out.push(done.ok, done.elapsedMs, done.daily)
        const after = await ann({op: 'daily.status'})
        out.push(after.day, after.resetAt, after.streak, after.games.nobody, after.games.line)
        const next = (await ann(begin('nobody', 'daily'))).ticket
        out.push(next.day, next.seed, next.snapshot.cutoffMs, (await ann(begin('line', 'daily'))).ticket.key === held.key)
        s.clock.tick(20_000)
        out.push((await ann(send(next, solve(next)))).daily, (await ann({op: 'hello'})).day)
        // The round held over midnight ends at its own limit, not with the day.
        s.clock.set(held.expiresAt)
        out.push((await ann(send(held, solve(held)))).daily)
        // Three days on the streak still stands. On the fourth it is gone.
        s.clock.set(NEW_YEAR + 3 * DAY + 23 * 60 * MIN)
        out.push((await ann({op: 'daily.status'})).streak)
        s.clock.set(NEW_YEAR + 4 * DAY)
        out.push((await ann({op: 'daily.status'})).streak, (await ann({op: 'daily.status'})).resetAt)
        return out
      })
      assert.deepEqual(facts, [
        '2026-12-31', '2026-12-31', NEW_YEAR, '2026-12-31', dailySeed('nobody', '2026-12-31'), Date.UTC(2026, 11, 31), EVE + 15 * MIN, EVE + 15 * MIN,
        '2026-12-31', true, true,
        undefined, false,
        true, 12 * MIN, {day: '2026-12-31', streak: 1},
        '2027-01-01', NEW_YEAR + DAY, 1, {state: 'open'}, {state: 'open'},
        '2027-01-01', dailySeed('nobody', '2027-01-01'), NEW_YEAR, false,
        {day: '2027-01-01', streak: 2}, '2027-01-01',
        {day: '2026-12-31', streak: 2},
        2, 0, NEW_YEAR + 5 * DAY,
      ])
    }, {...real, at: EVE})
  }
})
