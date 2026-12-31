// What only a database can prove: who may read and call what, private Realtime topics,
// forgetting a player when their account is deleted, the editors' export and housekeeping.
// Runs the real migration on a scratch PostgreSQL (see server/testkit.mjs), else skips.
import test from 'node:test'
import assert from 'node:assert/strict'
import {T0, openSql, u} from '../server/testkit.mjs'

const sql = await openSql()
const it = (name, fn) => test('sql: ' + name, {skip: sql.skip}, fn)
test.after(async () => { await sql.close?.() })

const tables = ['play_answers', 'play_docs', 'play_feed', 'play_reports', 'play_snapshots', 'play_tickets']
/** PostgreSQL's "insufficient privilege", which is also what a row level security refusal raises. */
const denied = (work, what) => assert.rejects(work, e => e.code === '42501', what)
const rows = async (text, values) => (await sql.admin.query(text, values)).rows
const count = async (table, id) => (await rows(`select count(*)::int as n from public.${table} where user_id = $1`, [id]))[0].n

/** A player with something of every kind: realm seat, chat, rounds, a report, a duel, a Siege lobby seat, news. */
async function busy(s, id, mate, rival) {
  const me = s.as(id)
  const {realm} = await me({op: 'war.join'})
  await s.as(mate)({op: 'war.join', crew: 0})
  await me({op: 'war.chat', code: 'thanks'})
  await me({op: 'round.start', game: 'top', mode: 'daily', locale: 'en'})
  await s.play(id, (await me({op: 'round.start', game: 'line', mode: 'endless', locale: 'en'})).ticket, 50)
  assert.equal(await s.store.commit({answers: [{user: id, locale: 'en', prompt: 'countries', qid: 'Q1', at: T0}]}), 'ok')
  await me({op: 'round.report', prompt: 'countries', text: 'Atlantis', locale: 'en'})
  const duel = (await me({op: 'duel.create', game: 'top', locale: 'en'})).duel
  await s.as(rival)({op: 'duel.join', code: duel.code})
  const lobby = (await me({op: 'siege.join', size: 5})).match
  await s.as(mate)({op: 'siege.join', size: 5})
  return {realm, duel: duel.id, lobby: lobby.id}
}

it('is built as designed: row level security everywhere, pinned search_path, owner rights only in private', async () => {
  const found = await rows(`select c.relname as name, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'play\\_%' order by 1`)
  assert.deepEqual(found, tables.map(name => ({name, rls: true})))
  const fns = await rows(`select n.nspname as schema, p.proname as name, p.prosecdef as definer, coalesce(p.proconfig, '{}') as config
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname like 'play\\_%' order by 1, 2`)
  assert.equal(fns.length, 18)
  for (const f of fns) assert.ok(f.config.includes('search_path=""'), f.name + ' pins its search_path')
  assert.deepEqual(fns.filter(f => f.definer).map(f => f.schema + '.' + f.name),
    ['private.play_cast', 'private.play_feed_cast', 'private.play_seated', 'private.play_user_gone'])
})

it('gives players their own news and reports, and nothing else', async () => {
  const s = await sql.fresh(), {realm} = await busy(s, u.ann, u.bob, u.cy)
  await s.as(u.bob)({op: 'round.report', prompt: 'countries', text: 'Lemuria', locale: 'en'})
  await s.as(u.bob)({op: 'war.chat', code: 'attack'})
  const read = table => q => q(`select * from public.${table}`)
  for (const table of tables) await denied(sql.asRole('anon', null, read(table)), 'anon reads ' + table)
  for (const table of ['play_answers', 'play_docs', 'play_snapshots', 'play_tickets']) {
    await denied(sql.asRole('authenticated', u.ann, read(table)), 'a player reads ' + table)
  }
  for (const id of [u.ann, u.bob]) {
    const news = (await sql.asRole('authenticated', id, read('play_feed'))).rows
    assert.ok(news.length > 0 && news.every(row => row.user_id === id), 'only their own news')
    assert.equal(news.length, await count('play_feed', id))
    const reports = (await sql.asRole('authenticated', id, read('play_reports'))).rows
    assert.deepEqual(reports.map(row => [row.user_id, row.text]), [[id, id === u.ann ? 'Atlantis' : 'Lemuria']])
  }
  assert.deepEqual((await sql.asRole('authenticated', u.dee, read('play_feed'))).rows, [])

  const writes = [
    `insert into public.play_feed (user_id, at, type) values ('${u.ann}', 1, 'war')`,
    `update public.play_feed set at = 0`, `delete from public.play_feed`,
    `insert into public.play_reports (id, user_id, prompt, locale, text, folded, day, at) values ('x', '${u.ann}', 'countries', 'en', 'A', 'a', current_date, 1)`,
    `delete from public.play_reports`, `update public.play_docs set v = 99`, `delete from public.play_tickets`,
    `insert into public.play_answers (locale, prompt, user_id, qid, at) values ('en', 'countries', '${u.ann}', 'Q1', 1)`,
  ]
  const calls = [
    `select public.play_commit('{}'::jsonb)`, `select public.play_doc('realm', '${realm}')`, `select public.play_tagged('realm', 'open', 5)`,
    `select public.play_ticket('x')`, `select public.play_dailies('${u.ann}', current_date)`, `select public.play_daily_days('${u.ann}', 5)`,
    `select public.play_counts('en', 1)`, `select public.play_feed_after('${u.bob}', 0, 5)`, `select public.play_feed_head('${u.bob}')`,
    `select public.play_reports('${u.bob}')`, `select public.play_disputes(current_date - 1)`, `select public.play_forget('${u.bob}')`,
    `select public.play_sweep()`, `select private.play_cast('user:${u.bob}', 'war', '{}'::jsonb)`, `select private.play_without('{}'::jsonb, 'x')`,
  ]
  for (const text of [...writes, ...calls]) {
    await denied(sql.asRole('authenticated', u.ann, q => q(text)), 'a player runs: ' + text)
    await denied(sql.asRole('anon', null, q => q(text)), 'anon runs: ' + text)
  }
  await denied(sql.asRole('anon', null, q => q(`select private.play_seated('x', '${u.ann}')`)), 'anon asks who is seated')
  assert.equal((await sql.asRole('authenticated', u.ann, q => q(`select private.play_seated('x', '${u.ann}') as seated`))).rows[0].seated, false)
})

it('broadcasts on private topics that only the right player may hear, and nobody may send on', async () => {
  const s = await sql.fresh()
  await s.as(u.ann)({op: 'war.join'})
  await s.as(u.bob)({op: 'war.join', crew: 0})
  const sent = await rows('select topic, event, payload, private, extension from realtime.messages order by id')
  assert.deepEqual(sent, [{topic: 'user:' + u.ann, event: 'war', private: true, extension: 'broadcast',
    payload: {id: 1, at: T0, type: 'war', data: {realm: sent[0].payload.data.realm, kind: 'join', crew: 0}}}])
  assert.deepEqual((await s.as(u.ann)({op: 'sync', after: 0})).items, [sent[0].payload], 'the broadcast is the stored news item')

  /** How many messages a listener may receive on a topic, as Realtime checks it. */
  const hears = (role, id, topic) => sql.asRole(role, id, async q => {
    await q(`select set_config('realtime.topic', $1, true)`, [topic])
    return (await q('select count(*)::int as n from realtime.messages')).rows[0].n
  })
  assert.equal(await hears('authenticated', u.ann, 'user:' + u.ann), 1)
  assert.equal(await hears('authenticated', u.bob, 'user:' + u.ann), 0, 'not another player\'s topic')
  assert.equal(await hears('authenticated', u.ann, 'user:' + u.bob), 0)
  assert.equal(await hears('authenticated', u.ann, 'user:'), 0)
  assert.equal(await hears('anon', null, 'user:' + u.ann), 0)

  const match = (await s.as(u.ann)({op: 'siege.join', size: 1})).match
  await s.as(u.bob)({op: 'siege.join', size: 1})
  const live = await rows(`select event, payload from realtime.messages where topic = $1`, ['siege:' + match.id])
  assert.deepEqual(live.map(m => [m.event, m.payload.status, m.payload.humans, m.payload.state.seed]), [['state', 'live', 2, 0]])
  assert.ok(await hears('authenticated', u.ann, 'siege:' + match.id) > 0)
  assert.ok(await hears('authenticated', u.bob, 'siege:' + match.id) > 0)
  assert.equal(await hears('authenticated', u.cy, 'siege:' + match.id), 0, 'only seated players hear a match')
  assert.equal(await hears('authenticated', u.ann, 'siege:nomatch'), 0)
  assert.equal(await hears('anon', null, 'siege:' + match.id), 0)
  for (const id of [u.ann, u.cy]) {
    await denied(sql.asRole('authenticated', id, q => q(`insert into realtime.messages (topic, extension, payload, event, private)
      values ('user:${u.bob}', 'broadcast', '{}', 'war', true)`)), 'a player sends on a topic')
  }
})

it('drops news for a player who no longer exists instead of failing the batch', async () => {
  const s = await sql.fresh(), ghost = '11111111-2222-4333-8444-555555555555'
  const batch = {docs: [{kind: 'duel', id: 'a', v: 0, tag: null, data: {}}],
    feed: [{user: ghost, type: 'war', at: T0, data: {}}, {user: 'not-an-id', type: 'war', at: T0, data: {}}, {user: u.ann, type: 'war', at: T0, data: {n: 1}}]}
  assert.equal(await s.store.commit(batch), 'ok')
  assert.deepEqual((await rows('select user_id, data from public.play_feed')), [{user_id: u.ann, data: {n: 1}}])
  assert.equal((await s.store.doc('duel', 'a')).v, 1)
})

it('forgets a player when their account is deleted, and never blocks the deletion', async () => {
  const s = await sql.fresh(), {realm, duel, lobby} = await busy(s, u.cy, u.ann, u.bob)
  for (const table of ['play_tickets', 'play_feed', 'play_answers', 'play_reports']) assert.ok(await count(table, u.cy) > 0, table)
  const named = async id => (await rows(`select count(*)::int as n from public.play_docs where id = $1 or data::text like '%' || $1 || '%'`, [id]))[0].n
  assert.equal(await named(u.cy), 4, 'the player, their realm, their duel and their Siege lobby name them')

  await sql.admin.query('delete from auth.users where id = $1', [u.cy])
  for (const table of ['play_tickets', 'play_feed', 'play_answers', 'play_reports']) assert.equal(await count(table, u.cy), 0, table)
  assert.equal(await named(u.cy), 0, 'no document names the deleted player')
  const home = await s.as(u.ann)({op: 'war.state'})
  assert.deepEqual([home.realm, home.world.crews[0].members, Object.keys(home.world.players), home.world.chat], [realm, [u.ann], [u.ann], []])
  assert.equal((await s.store.doc('realm', realm)).tag, 'open')
  const ended = (await s.as(u.bob)({op: 'duel.state', duel})).duel
  assert.deepEqual([ended.state, ended.winner], ['done', null])
  const seat = (await s.as(u.ann)({op: 'siege.state', match: lobby})).match
  assert.deepEqual([seat.status, seat.humans], ['lobby', 1])
  assert.equal((await s.as(u.ann)({op: 'war.chat', code: 'good-game'})).world.chat.length, 1, 'the realm plays on')

  // A document the scrub cannot handle must not keep an account alive.
  await s.as(u.dee)({op: 'war.join'})
  await s.as(u.dee)({op: 'round.start', game: 'top', mode: 'daily', locale: 'en'})
  await sql.admin.query(`update public.play_docs set data = '{}'::jsonb where kind = 'realm'`)
  await sql.admin.query('delete from auth.users where id = $1', [u.dee])
  assert.deepEqual([(await rows('select count(*)::int as n from auth.users where id = $1', [u.dee]))[0].n, await count('play_tickets', u.dee)], [0, 0])
})

it('exports finished days for the editors without player ids, and sweeps old rows', async () => {
  await sql.fresh()
  const [{today, yesterday}] = await rows(`select to_char((now() at time zone 'utc')::date, 'YYYY-MM-DD') as today,
    to_char((now() at time zone 'utc')::date - 1, 'YYYY-MM-DD') as yesterday`)
  const report = (id, user, text, day, at) => sql.admin.query(`insert into public.play_reports (id, user_id, prompt, locale, text, folded, day, at)
    values ($1, $2, 'countries', 'en', $3, lower($3), $4, $5)`, [id, user, text, day, at])
  await report('r1', u.ann, 'Atlantis', yesterday, 111)
  await report('r2', u.bob, 'Atlantis', yesterday, 222)
  await report('r3', u.ann, 'Lemuria', today, 333)
  const out = await sql.rpc('play_disputes', {day: yesterday})
  assert.deepEqual(out, [{prompt: 'countries', text: 'Atlantis', locale: 'en', time: 111}, {prompt: 'countries', text: 'Atlantis', locale: 'en', time: 222}])
  assert.deepEqual(await sql.rpc('play_disputes', {day: today}), [], 'today is not finished')

  const ticket = (key, kind, age, day) => sql.admin.query(`insert into public.play_tickets (key, user_id, kind, game, day, data, created_at)
    values ($1, $2, $3, 'top', (now() at time zone 'utc')::date - $5::integer, '{}', now() - make_interval(days => $4))`, [key, u.ann, kind, age, day])
  await ticket('old-endless', 'endless', 40, 40)
  await ticket('new-endless', 'endless', 1, 1)
  await ticket('old-daily-kept', 'daily', 40, 40)
  await ticket('ancient-daily', 'daily', 500, 500)
  const doc = (kind, id, age) => sql.admin.query(`insert into public.play_docs (kind, id, data, updated_at) values ($1, $2, '{}', now() - make_interval(days => $3))`, [kind, id, age])
  await doc('duel', 'old-duel', 40)
  await doc('duel', 'new-duel', 1)
  await doc('realm', 'old-realm', 40)
  await sql.admin.query(`insert into public.play_feed (user_id, at, type) values ($1, (extract(epoch from now() - interval '40 days') * 1000)::bigint, 'war'),
    ($1, (extract(epoch from now()) * 1000)::bigint, 'war')`, [u.ann])
  await sql.admin.query(`insert into public.play_snapshots (locale, cutoff_ms, counts, created_at) values ('en', 1, '{}', now() - interval '40 days'), ('en', 2, '{}', now())`)
  assert.deepEqual(await sql.rpc('play_sweep', {keep_days: 35}), {tickets: 2, docs: 1, feed: 1, snapshots: 1})
  assert.deepEqual((await rows('select key from public.play_tickets order by key')).map(r => r.key), ['new-endless', 'old-daily-kept'])
  assert.deepEqual((await rows('select id from public.play_docs order by id')).map(r => r.id), ['new-duel', 'old-realm'])
})
