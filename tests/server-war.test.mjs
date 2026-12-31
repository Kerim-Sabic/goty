// War on the server: realms, what a crew may see, attacks, ruins, scouts, buildings, chat,
// days and seasons. Every test runs on the memory store and on the real SQL.
import test from 'node:test'
import assert from 'node:assert/strict'
import {seedFor} from '../packages/game-core/common.ts'
import {attackTicket, inspectHex, income, HOUR} from '../packages/game-core/world.ts'
import {DAY, T0, onEachStore, u} from '../server/testkit.mjs'

const MIN = 60_000
const finish = (t, score) => ({op: 'round.finish', key: t.key, moves: {seed: t.seed, score}})
const truth = async (s, realm) => (await s.store.doc('realm', realm)).data.world
/** The neutral hex a crew can attack from the first minute. */
const starter = (w, crew) => w.crews[crew].visible.find(id => w.tiles[id].owner === null)
const alias = (w, id) => 'p' + seedFor(w.seed, id).toString(36)

await onEachStore(test, it => {
  it('seats players in crews and shows each crew only what it may know', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    assert.deepEqual(await ann({op: 'war.state'}), {ok: false, now: T0, error: 'no_realm'})
    assert.equal((await ann({op: 'war.attack', hex: 1})).error, 'no_realm')
    const a = await ann({op: 'war.join'})
    assert.deepEqual([a.v, a.me], [1, {id: u.ann, crew: 0, banners: 5, scouts: 0}])
    const b = await bob({op: 'war.join', as: 'traveller'})
    assert.deepEqual([b.realm, b.v, b.me], [a.realm, 2, {id: 'traveller', crew: 1, banners: 5, scouts: 0}])
    assert.equal((await cy({op: 'war.join', crew: 0})).me.crew, 0, 'a crew with room can be asked for')
    assert.deepEqual([(await bob({op: 'war.join', crew: 3})).me.crew, (await bob({op: 'hello'})).realm], [1, a.realm], 'a seated player keeps their seat')

    const w = await truth(s, a.realm), view = await bob({op: 'war.state', as: 'traveller'}), text = JSON.stringify(view)
    assert.ok(w.seed !== 0 && view.world.seed === 0, 'the seed derives the map and is withheld')
    for (const id of [u.ann, u.bob, u.cy]) assert.ok(!text.includes(id), 'no account id of any player leaves the server')
    assert.deepEqual(Object.keys(view.world.players).sort(), ['traveller', alias(w, u.ann), alias(w, u.cy)].sort())
    assert.deepEqual(view.world.players[alias(w, u.ann)], {crew: 0, banners: 0, scouts: 0})
    assert.deepEqual(view.world.crews.map(c => c.members), [[alias(w, u.ann), alias(w, u.cy)], ['traveller'], [], []])
    assert.deepEqual(view.world.crews[1], {...w.crews[1], members: ['traveller']})
    assert.deepEqual(view.world.crews[0], {...w.crews[0], members: [alias(w, u.ann), alias(w, u.cy)], gold: 0, fifths: 0, visible: [], relics: [], cleared: []})

    let hidden = 0, secrets = 0
    for (const t of w.tiles) {
      const known = inspectHex(w, 1, t.id), shown = view.world.tiles[t.id]
      if (known.game !== null) { assert.deepEqual(shown, t); continue }
      hidden++
      if (t.feature || t.game !== 'scale' || t.score !== 0) secrets++
      assert.deepEqual(shown, {...t, game: 'scale', score: 0, decay: 0, feature: null, link: null})
    }
    assert.ok(hidden > 60 && secrets > 50, `${hidden} hidden hexes, ${secrets} of them with something to hide`)
  })

  it('fills a realm crew by crew and opens another when it is full', async s => {
    const all = Object.values(u), seats = []
    for (const id of all.slice(0, 20)) seats.push(await s.as(id)({op: 'war.join'}))
    const first = seats[0].realm
    assert.deepEqual([...new Set(seats.map(x => x.realm))], [first])
    assert.deepEqual((await truth(s, first)).crews.map(c => c.members.length), [5, 5, 5, 5])
    assert.equal((await s.store.doc('realm', first)).tag, null)
    assert.equal((await s.call(all[20], {op: 'war.join', crew: 9})).status, 400)
    const extra = await s.as(all[20])({op: 'war.join', crew: 2})
    assert.notEqual(extra.realm, first)
    assert.equal(extra.me.crew, 2)
    assert.deepEqual(await s.as(all[0])({op: 'war.leave'}), {ok: true, now: T0})
    assert.equal((await s.as(all[21])({op: 'war.join'})).realm, first, 'the older realm fills first')
  })

  it('settles an attack on the server: seed, target, banner, capture and news', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const {realm} = await ann({op: 'war.join'})
    await bob({op: 'war.join'})
    await cy({op: 'war.join', crew: 0})
    const w0 = await truth(s, realm), hex = starter(w0, 0)
    assert.deepEqual(await ann({op: 'war.attack', hex: 0}), {ok: false, now: T0, error: 'rule', reason: 'Attack unavailable'})
    assert.equal((await s.call(u.ann, {op: 'war.attack', hex: 'x'})).status, 400)
    const t = (await ann({op: 'war.attack', hex, locale: 'hr'})).ticket
    assert.deepEqual(t, {key: t.key, kind: 'war', id: 'scale', mode: 'war', seed: attackTicket(w0, u.ann, hex, T0).seed, difficulty: 'medium',
      locale: 'hr', target: 42, hex, issuedAt: T0, expiresAt: T0 + 10 * MIN})
    assert.deepEqual((await ann({op: 'war.attack', hex})).ticket, t, 'the same round, not a second one')
    assert.equal((await ann({op: 'war.attack', hex: 0})).error, 'busy')
    assert.equal((await ann({op: 'war.raid', hex})).error, 'busy')

    const lost = await s.play(u.ann, t, 42)
    assert.deepEqual([lost.score, lost.war.hex, lost.war.captured, lost.war.defense, lost.war.stale], [42, hex, false, 42, false])
    assert.deepEqual(lost.war.me, {id: u.ann, crew: 0, banners: 4, scouts: 1}, 'a legal attempt spends a banner and earns a scout')
    assert.equal(lost.war.world.tiles[hex].owner, null)

    const t2 = (await ann({op: 'war.attack', hex})).ticket
    assert.notEqual(t2.seed, t.seed, 'every attempt is its own round')
    const won = await s.play(u.ann, t2, 43)
    assert.deepEqual([won.war.captured, won.war.world.tiles[hex].owner, won.war.world.tiles[hex].score], [true, 0, 43])
    assert.deepEqual(won.war.me, {id: u.ann, crew: 0, banners: 3, scouts: 2})
    assert.deepEqual(won.war.world.events.at(-1), {at: T0 + 10_000, id: hex, from: null, to: 0, score: 43})
    assert.equal(won.war.v, (await ann({op: 'war.state'})).v)

    const news = (await cy({op: 'sync', after: 0})).items
    assert.deepEqual(news, [{id: news[0].id, at: T0 + 10_000, type: 'war', data: {realm, kind: 'flip', hex, from: null, to: 0}}])
    assert.equal((await cy({op: 'hello'})).feed, news[0].id)
    assert.deepEqual((await cy({op: 'sync', after: news[0].id})).items, [])
    const joined = (await ann({op: 'sync', after: 0})).items
    assert.deepEqual(joined, [{id: joined[0].id, at: T0, type: 'war', data: {realm, kind: 'join', crew: 0}}], 'a crew hears who joins it')
    assert.deepEqual((await bob({op: 'sync', after: 0})).items, [], 'another crew hears nothing of a neutral hex')
    const heard = (await s.heard()).map(({topic, event, payload}) => ({topic, event, payload}))
    assert.deepEqual(heard, [{topic: 'user:' + u.ann, event: 'war', payload: joined[0]}, {topic: 'user:' + u.cy, event: 'war', payload: news[0]}],
      'the same news is broadcast, each item to its player only')

    const again = await ann(finish(t2, 100))
    assert.deepEqual([again.repeat, again.score, again.war.captured, again.war.me.banners], [true, 43, true, 3], 'a replay pays nothing')
    assert.deepEqual((await truth(s, realm)).events.length, 1)
  })

  it('refuses a visible 100 without opening a round and offers the hex again after decay', async s => {
    const ann=s.as(u.ann), {realm}=await ann({op:'war.join'})
    await s.as(u.bob)({op:'war.join',crew:1})
    const hex=starter(await truth(s,realm),0)
    // The rival owns a perfect score on the player's first visible frontier.
    await s.edit('realm',realm,({world:w})=>{
      Object.assign(w.tiles[hex],{owner:1,score:100,capturedAt:T0,decay:0})
      w.crews[1].visible.push(hex)
    })
    for(const now of [T0+DAY/2,T0+DAY-1]){
      s.clock.set(now)
      const view=await ann({op:'war.state'})
      assert.equal(inspectHex(view.world,0,hex).score,100)
      assert.deepEqual(await ann({op:'war.attack',hex}),{ok:false,now,error:'rule',reason:'Attack unavailable'})
      assert.equal((await ann({op:'war.state'})).me.banners,5)
      assert.ok(!(await ann({op:'hello'})).war)
    }
    s.clock.set(T0+DAY)
    const t=(await ann({op:'war.attack',hex})).ticket
    assert.equal(t.target,94)
    const result=await s.play(u.ann,t,95)
    assert.deepEqual([result.war.captured,result.war.me.banners],[true,4])
  })

  it('resumes a dealt attack through a new wall and spends exactly one banner on the tie',async s=>{
    const ann=s.as(u.ann),bob=s.as(u.bob),{realm}=await ann({op:'war.join'})
    await bob({op:'war.join',crew:1})
    const hex=starter(await truth(s,realm),0)
    await s.edit('realm',realm,({world:w})=>{
      Object.assign(w.tiles[hex],{owner:1,score:99,capturedAt:T0,decay:0})
      w.crews[1].visible.push(hex)
    })
    s.clock.set(T0+DAY/2)
    const t=(await ann({op:'war.attack',hex})).ticket
    assert.equal(t.target,99)
    assert.ok((await bob({op:'war.build',building:'wall',region:t.id})).ok)
    assert.equal(inspectHex((await ann({op:'war.state'})).world,0,hex).score,100)
    assert.deepEqual((await ann({op:'war.attack',hex})).ticket,t)
    const played=await s.play(u.ann,t,100)
    assert.deepEqual([played.war.captured,played.war.stale,played.war.me.banners],[false,false,4])
    assert.equal((await ann(finish(t,100))).repeat,true)
    assert.equal((await ann({op:'war.attack',hex})).reason,'Attack unavailable')
    assert.equal((await ann({op:'war.state'})).me.banners,4)
  })

  it('lets only one of two simultaneous attackers take a hex', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob)
    const {realm} = await ann({op: 'war.join'})
    await bob({op: 'war.join'})
    // Fixture: a crew 1 hex beside crew 0's first target, in sight of crew 1.
    const w0 = await truth(s, realm), hex = starter(w0, 0)
    const beside = w0.adj[hex].find(id => w0.tiles[id].owner === null && !w0.tiles[id].water && !w0.tiles[id].protected)
    await s.edit('realm', realm, data => {
      data.world.tiles[beside].owner = 1
      data.world.crews[1].visible.push(hex, beside)
    })
    const ta = (await ann({op: 'war.attack', hex})).ticket, tb = (await bob({op: 'war.attack', hex})).ticket
    assert.deepEqual([ta.target, tb.target], [42, 42])
    assert.notEqual(ta.seed, tb.seed)

    s.clock.tick(5000)
    const commits = s.race(2)       // both captures are computed from the same realm before either is written
    const [ra, rb] = await Promise.all([ann(finish(ta, 90)), bob(finish(tb, 95))])
    assert.deepEqual(commits.slice(0, 2).sort(), ['conflict', 'ok'], 'the store let exactly one write through')
    const [winner, loser] = ra.war.captured ? [ra, rb] : [rb, ra]
    assert.deepEqual([winner.war.captured, winner.war.stale, winner.war.me.banners], [true, false, 4])
    assert.deepEqual([loser.war.captured, loser.war.stale, loser.war.me.banners], [false, true, 5], 'the late attack changed nothing')
    const w = await truth(s, realm)
    assert.equal(w.tiles[hex].owner, winner.war.me.crew)
    assert.equal(w.events.filter(e => e.id === hex).length, 1)
    for (const [call, t] of [[ann, ta], [bob, tb]]) {
      const again = await call(finish(t, 100))
      assert.deepEqual([again.repeat, again.war.captured], [true, t === (ra.war.captured ? ta : tb)])
    }
    const second = loser === ra ? ann : bob
    assert.deepEqual(await second({op: 'war.attack', hex}), {ok: false, now: T0 + 5000, error: 'rule', reason: 'Attack unavailable'})
  })

  it('reopens the current attack until midnight but deals a fresh one after the banner reset', async s => {
    const midnight = Date.UTC(2027, 0, 1)
    s.clock.set(midnight - MIN)
    const ann = s.as(u.ann), {realm} = await ann({op: 'war.join'}), hex = starter(await truth(s, realm), 0)
    const first = (await ann({op: 'war.attack', hex})).ticket
    assert.ok(first.expiresAt > midnight, 'the normal ten-minute clock spans midnight')
    s.clock.set(midnight - 1)
    assert.equal((await ann({op: 'hello'})).war?.hex, hex)
    assert.equal((await ann({op: 'war.attack', hex})).ticket.key, first.key)
    s.clock.set(midnight)
    assert.equal((await ann({op: 'hello'})).war, undefined)
    const next = (await ann({op: 'war.attack', hex})).ticket
    assert.notEqual(next.key, first.key)
    assert.notEqual(next.seed, first.seed)
    assert.equal((await ann({op: 'war.state'})).me.banners, 5)
    assert.equal((await ann({op: 'hello'})).war?.hex, hex)
  })

  it('lets an attack lapse at UTC midnight, and spends the banner of one that ran out', async s => {
    const ann = s.as(u.ann), {realm} = await ann({op: 'war.join'}), hex = starter(await truth(s, realm), 0)
    const t = (await ann({op: 'war.attack', hex})).ticket
    s.clock.set(Date.UTC(2027, 0, 1, 0, 2))
    const lapsed = await ann(finish(t, 100))
    assert.deepEqual([lapsed.war.captured, lapsed.war.stale, lapsed.war.me.banners], [false, true, 5])

    const t2 = (await ann({op: 'war.attack', hex})).ticket
    s.clock.tick(10 * MIN + 1)
    const t3 = (await ann({op: 'war.attack', hex})).ticket
    assert.notEqual(t3.key, t2.key)
    assert.equal((await ann({op: 'war.state'})).me.banners, 4, 'dealing the next round pays for the abandoned one')
    assert.equal((await ann(finish(t2, 100))).error, 'expired')
    s.clock.tick(10 * MIN + 1)
    assert.equal((await ann(finish(t3, 100))).error, 'expired')
    assert.equal((await ann({op: 'war.state'})).me.banners, 3, 'finishing too late pays as well')
    assert.equal((await truth(s, realm)).tiles[hex].owner, null)
    assert.equal((await ann({op: 'war.attack', hex})).ok, true)
  }, {at: Date.UTC(2026, 11, 31, 23, 56)})

  it('clears a scouted ruin once, with a score above 65', async s => {
    const ann = s.as(u.ann), {realm} = await ann({op: 'war.join'}), w0 = await truth(s, realm)
    const ruin = w0.tiles.find(t => t.feature === 'ruins').id, prize = w0.twist === 'rich-ruins' ? 100 : 50
    assert.deepEqual(await ann({op: 'war.raid', hex: ruin}), {ok: false, now: T0, error: 'rule', reason: 'No active ruin'})
    await s.edit('realm', realm, data => { data.world.crews[0].visible.push(ruin) })
    const t = (await ann({op: 'war.raid', hex: ruin, locale: 'sr'})).ticket
    assert.deepEqual(t, {key: t.key, kind: 'raid', id: w0.tiles[ruin].game, mode: 'war', seed: t.seed, difficulty: 'hard', locale: 'sr',
      target: 65, hex: ruin, issuedAt: T0, expiresAt: T0 + 10 * MIN})
    const miss = await s.play(u.ann, t, 65)
    assert.deepEqual([miss.raid.hex, miss.raid.cleared, miss.raid.world.crews[0].gold], [ruin, false, 0])
    const t2 = (await ann({op: 'war.raid', hex: ruin})).ticket
    assert.notEqual(t2.seed, t.seed)
    const hit = await s.play(u.ann, t2, 66)
    assert.deepEqual([hit.raid.cleared, hit.raid.world.crews[0].gold, hit.raid.world.crews[0].cleared], [true, prize, [ruin]])
    assert.deepEqual(hit.raid.me, {id: u.ann, crew: 0, banners: 5, scouts: 2}, 'a ruin costs no banner')
    const again = await ann(finish(t2, 100))
    assert.deepEqual([again.repeat, again.raid.cleared, again.raid.world.crews[0].gold], [true, true, prize])
    assert.equal((await ann({op: 'war.raid', hex: ruin})).reason, 'No active ruin')
  })

  it('a quiet capital delivers hourly income on the first poll without changing the version',async s=>{
    const ann=s.as(u.ann)
    const {realm,v,world}=await ann({op:'war.join',crew:0})
    const poll={op:'war.state',v,day:'2026-12-31',hour:Math.floor(T0/HOUR)}
    s.clock.set(T0+HOUR-1)
    assert.equal((await ann(poll)).same,true)
    s.clock.set(T0+HOUR)
    const hour=await ann(poll)
    assert.equal(hour.v,v)
    assert.equal(hour.world.crews[0].gold,world.crews[0].gold+income(world,0))
    assert.equal((await ann({...poll,hour:poll.hour+1})).same,true)
    assert.equal((await ann({...poll,hour:undefined})).same,true,'day-only client')
    assert.equal((await ann({...poll,hour:poll.hour+1.5})).error,'bad_request')
    assert.equal((await s.store.doc('realm',realm)).v,v,'reads do not spend or commit income')
  })

  it('concurrent market offers debit once and return the second caller’s masked board immediately',async s=>{
    const ann=s.as(u.ann),bob=s.as(u.bob),cy=s.as(u.cy)
    const {realm}=await ann({op:'war.join',crew:0})
    await bob({op:'war.join',crew:1})
    await cy({op:'war.join',crew:0})
    await s.edit('realm',realm,data=>{
      data.world.crews[0].gold=88
      data.world.crews[1].gold=241
    })
    const before=await ann({op:'war.state'})
    const ask={op:'war.build',building:'market',region:'scale',as:'traveller'}
    const callers=[ann,cy]
    const pair=await Promise.all(callers.map(send=>send(ask)))
    assert.equal(pair.filter(p=>p.ok).length,1)
    const index=pair.findIndex(p=>!p.ok), denied=pair[index]
    assert.equal(denied.error,'rule')
    assert.equal(denied.reason,'Invalid slot')
    const {now,ok,...view}=await callers[index]({op:'war.state',as:'traveller'})
    assert.equal(ok,true)
    assert.deepEqual(denied.current,view)
    assert.equal(view.v,before.v+1)
    assert.deepEqual(view.world.crews[0].buildings,['market'])
    assert.equal(view.world.crews[0].gold,4)
    assert.equal(view.world.crews[1].gold,0)
    assert.ok(!JSON.stringify(denied).includes(u.bob))
    const low=await ann({...ask,building:'road'})
    assert.equal(low.reason,'Insufficient gold')
    assert.equal(low.current.v,view.v)
    assert.equal(low.current.world.crews[0].gold,4)
    assert.equal((await truth(s,realm)).crews[1].gold,241)
  })

  it('scouts with earned scouts, builds with crew gold, and keeps chat inside the crew', async s => {
    const ann = s.as(u.ann), bob = s.as(u.bob), cy = s.as(u.cy)
    const {realm} = await ann({op: 'war.join'})
    await bob({op: 'war.join'})
    await cy({op: 'war.join', crew: 0})
    const w0 = await truth(s, realm)
    const dark = w0.tiles.find(t => !w0.crews[0].visible.includes(t.id) && !t.water && !t.feature).id
    assert.deepEqual(await ann({op: 'war.scout', hex: dark}), {ok: false, now: T0, error: 'rule', reason: 'Scout unavailable'})
    await s.play(u.ann, (await ann({op: 'round.start', game: 'top', mode: 'endless', locale: 'en'})).ticket, 10)
    const seen = await ann({op: 'war.scout', hex: dark})
    assert.deepEqual([seen.me.scouts, seen.world.crews[0].visible.includes(dark)], [0, true], 'any verified round earns one scout')
    assert.deepEqual(seen.world.tiles[dark], (await truth(s, realm)).tiles[dark])
    assert.equal((await ann({op: 'war.scout', hex: dark})).error, 'rule')

    assert.equal((await ann({op: 'war.build', building: 'watchtower', region: 'scale'})).reason, 'Insufficient gold')
    await s.edit('realm', realm, data => { data.world.crews[0].gold = 100 })
    const built = await ann({op: 'war.build', building: 'watchtower', region: 'scale'})
    assert.deepEqual([built.world.crews[0].buildings, built.world.crews[0].gold], [['watchtower'], 64])
    assert.equal((await s.call(u.ann, {op: 'war.build', building: 'castle', region: 'scale'})).status, 400)

    const said = await ann({op: 'war.chat', code: 'attack', hex: dark})
    assert.deepEqual(said.world.chat, [{at: T0 + 5000, player: u.ann, crew: 0, code: 'attack', id: dark}])
    const mate = await cy({op: 'war.state'})
    assert.deepEqual(mate.world.chat, [{at: T0 + 5000, player: alias(w0, u.ann), crew: 0, code: 'attack', id: dark}])
    assert.deepEqual((await bob({op: 'war.state'})).world.chat, [], 'another crew reads none of it')
    assert.equal((await s.call(u.ann, {op: 'war.chat', code: 'free text'})).status, 400)
    assert.deepEqual((await cy({op: 'sync', after: 0})).items.map(item => [item.type, item.data.kind]), [['war', 'build'], ['war', 'chat']])

    const now = await ann({op: 'war.state'})
    assert.deepEqual(await ann({op: 'war.state', v: now.v}), {ok: true, now: T0 + 5000, realm, v: now.v, same: true})
    assert.equal((await ann({op: 'war.state', v: now.v - 1})).world.tiles.length, 91)
  })

  it('rolls days and seasons on its own clock', async s => {
    const ann = s.as(u.ann), {realm} = await ann({op: 'war.join'}), w0 = await truth(s, realm), hex = starter(w0, 0)
    assert.equal((await s.play(u.ann, (await ann({op: 'war.attack', hex})).ticket, 1)).war.me.banners, 4)
    s.clock.set(T0 + DAY)
    assert.equal((await ann({op: 'war.state'})).me.banners, 5, 'banners come back at UTC midnight')
    assert.equal((await s.play(u.ann, (await ann({op: 'war.attack', hex})).ticket, 100)).war.captured, true)

    s.clock.set(w0.end + 3_600_000)
    const next = await ann({op: 'war.state'})
    assert.deepEqual([next.world.season, next.world.start, next.me], [w0.season + 1, w0.end, {id: u.ann, crew: 0, banners: 5, scouts: 2}])
    assert.ok(next.world.tiles.every(t => t.owner === null || t.protected), 'a new season starts from the capitals')
    const fresh = starter(next.world, 0)
    assert.equal((await s.play(u.ann, (await ann({op: 'war.attack', hex: fresh})).ticket, 100)).war.captured, true)
    assert.equal((await truth(s, realm)).season, w0.season + 1)
  })

  it('lets a player leave a realm and come back', async s => {
    const ann = s.as(u.ann), cy = s.as(u.cy), {realm} = await ann({op: 'war.join'})
    await cy({op: 'war.join', crew: 0})
    await ann({op: 'war.chat', code: 'thanks'})
    assert.deepEqual(await ann({op: 'war.leave'}), {ok: true, now: T0})
    assert.deepEqual([(await ann({op: 'hello'})).realm, (await ann({op: 'war.state'})).error], [null, 'no_realm'])
    const w = await truth(s, realm)
    assert.ok(!JSON.stringify(w).includes(u.ann))
    assert.deepEqual([w.crews[0].members, Object.keys(w.players), w.chat], [[u.cy], [u.cy], []])
    assert.deepEqual(await ann({op: 'war.leave'}), {ok: true, now: T0})
    const back = await ann({op: 'war.join'})
    assert.deepEqual([back.realm, back.me], [realm, {id: u.ann, crew: 1, banners: 5, scouts: 0}])
  })
})
