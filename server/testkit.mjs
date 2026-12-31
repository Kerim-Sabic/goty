// Test doubles for the server: a manual clock, seeded dice, a game that scores what it is
// told, and the two places the rules can keep their state. Used by tests/server*.test.mjs.
//
// memory  the in-memory store of ./store.ts. Always available.
// sql     the real migration, run on a scratch PostgreSQL. Each test process creates its
//         own database, loads small stand-ins for Supabase's auth and realtime schemas,
//         runs supabase/migrations/20261231100000_play_authority.sql unchanged, calls the
//         SQL functions as service_role exactly as PostgREST would, and drops the database
//         when it is done. It needs a pg client config in .cache/postgres/local.json (or
//         the file named by PLAY_PG) and the pg package beside it. Without them the SQL
//         tests are skipped and say so.
import {existsSync, readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {ids, rng, seedFor} from '../packages/game-core/common.ts'
import {createEngine} from './engine.ts'
import {memoryStore} from './store.ts'
import {sqlStore} from './supabase.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
export const MIGRATION = join(root, 'supabase/migrations/20261231100000_play_authority.sql')

/** Thursday 2026-12-31 10:00 UTC. */
export const T0 = Date.UTC(2026, 11, 31, 10)
export const DAY = 86_400_000

/** A stable account id for a name, in the shape Supabase uses. */
export const uid = name => {
  const hex = n => seedFor('user', name, n).toString(16).padStart(8, '0')
  return `${hex(1)}-${hex(2).slice(0, 4)}-4${hex(2).slice(5)}-8${hex(3).slice(1, 4)}-${hex(4)}${hex(5).slice(0, 4)}`
}
export const names = ['ann', 'bob', 'cy', 'dee', 'eve', 'fay', 'gus', 'hal', 'ivy', 'jon', 'kim', 'lee', 'max', 'nia',
  'oto', 'pat', 'quin', 'ray', 'sam', 'tess', 'uma', 'vic']
/** u.ann, u.bob and so on. */
export const u = Object.fromEntries(names.map(name => [name, uid(name)]))

/** A game whose moves name their own score. Valid only for the round that was dealt. */
export const fake = {
  generate: (seed, difficulty, locale = 'en', mode = 'endless') => ({seed, difficulty, locale, mode}),
  validate: ({round, moves, elapsedMs}) => !!moves && moves.seed === round.seed && Number.isInteger(moves.score) &&
    moves.score >= 0 && moves.score <= 100 && elapsedMs >= 0,
  score: ({moves}) => moves.score,
}
export const FLOOR = 1000
/** Every game id played by the fake. An honest round takes at least a second. */
export const fakes = Object.fromEntries(ids.map(id => [id, {plugin: fake, variants: /^(calm|big)$/, floor: () => FLOOR,
  round: d => ({seed: d.seed, difficulty: d.difficulty, locale: d.locale, mode: d.mode, variant: d.variant})}]))

const wire = value => JSON.parse(JSON.stringify(value ?? null))

/** One server over a store: its clock, its dice, and callers that speak the wire. */
function serverOn(store, extra, options = {}) {
  let at = options.at ?? T0
  const clock = {now: () => at, tick: ms => { at += ms; return at }, set: ms => { at = ms; return at }}
  const errors = []
  const engine = createEngine({store, now: clock.now, random: rng(options.dice ?? 7), registry: options.registry ?? fakes,
    small: options.small ?? true, onError: e => errors.push(e)})
  const call = async (user, ask) => {
    const {status, body} = await engine.handle(user, wire(ask))
    if (status === 500) throw errors.at(-1) ?? new Error('server error')
    return {status, body: wire(body)}
  }
  const as = user => async ask => (await call(user, ask)).body
  /** Play a dealt round honestly: wait, then send moves that score what the test wants. */
  const play = async (user, ticket, score, ms = 5000) => {
    clock.tick(ms)
    return as(user)({op: 'round.finish', key: ticket.key, moves: {seed: ticket.seed, score}})
  }
  /** Rewrite a stored document, as a test fixture. */
  const edit = async (kind, id, change) => {
    const doc = await store.doc(kind, id)
    const done = await store.commit({docs: [{...doc, data: change(doc.data) ?? doc.data}]})
    if (done !== 'ok') throw new Error('fixture: ' + done)
  }
  /** Hold back the first n commits until all n are ready, so they reach the store at the same moment. */
  const race = n => {
    const commit = store.commit, waiting = []
    let arrived = 0
    const seen = []
    store.commit = async batch => {
      if (arrived < n) {
        arrived++
        if (arrived < n) await new Promise(go => waiting.push(go))
        else for (const go of waiting) go()
      }
      const done = await commit(batch)
      seen.push(done)
      return done
    }
    return seen
  }
  return {store, clock, engine, call, as, play, edit, race, errors, ...extra}
}

const memory = {
  name: 'memory',
  async fresh(options) {
    const store = memoryStore(), heard = []
    store.listen((topic, event, payload) => heard.push({topic, event, payload}))
    return serverOn(store, {heard: async () => heard.slice()}, options)
  },
  async close() {},
}

// ------------------------------------------------------------------ scratch PostgreSQL

/** Stand-ins for what a Supabase project already has: the three API roles, auth.users and
 * auth.uid(), and Realtime's messages table, topic() and send(). */
const SUPABASE_STANDINS = `
do $$ begin create role anon nologin; exception when others then null; end $$;
do $$ begin create role authenticated nologin; exception when others then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when others then null; end $$;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
create schema realtime;
grant usage on schema realtime to anon, authenticated, service_role;
create table realtime.messages (id bigint generated always as identity primary key, topic text not null,
  extension text not null, payload jsonb, event text, private boolean default false, inserted_at timestamp not null default now());
alter table realtime.messages enable row level security;
grant select, insert on realtime.messages to anon, authenticated;
create function realtime.topic() returns text language sql stable as $$
  select nullif(current_setting('realtime.topic', true), '')::text $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void
language plpgsql as $$ begin
  insert into realtime.messages (payload, event, topic, private, extension) values (payload, event, topic, private, 'broadcast');
end $$;
`
const TABLES = 'public.play_docs, public.play_tickets, public.play_feed, public.play_answers, public.play_snapshots, public.play_reports'

let opened
/** Opens the scratch database once per process. Answers {skip} when there is none. */
export function openSql() { return opened ??= connect().catch(e => ({skip: 'scratch PostgreSQL unavailable: ' + e.message})) }
async function connect() {
  const file = process.env.PLAY_PG ?? join(root, '.cache/postgres/local.json')
  if (!existsSync(file)) return {skip: 'no scratch PostgreSQL configured (' + file + ')'}
  const pg = createRequire(join(dirname(file), 'x.js'))('pg')
  const config = JSON.parse(readFileSync(file, 'utf8'))
  const cluster = new pg.Client(config)
  await cluster.connect()
  // Leftovers of runs that died more than ten minutes ago.
  const {rows} = await cluster.query(`select datname from pg_database where datname ~ '^play_test_[0-9]+_[0-9]+$'`)
  for (const {datname} of rows) {
    if (Date.now() / 1000 - Number(datname.split('_')[2]) > 600) await cluster.query(`drop database if exists ${datname} with (force)`).catch(() => {})
  }
  const database = `play_test_${Math.floor(Date.now() / 1000)}_${process.pid}`
  await cluster.query(`create database ${database}`)
  const admin = new pg.Pool({...config, database, max: 2})
  await admin.query(SUPABASE_STANDINS)
  // Every connection of this pool is service_role from its first statement, as the Edge Function's calls are.
  const service = new pg.Pool({...config, database, max: 6, options: '-c role=service_role'})
  // Idle clients are cut off when the database is dropped at the end.
  admin.on('error', () => {})
  service.on('error', () => {})
  const warnings = []
  service.on('connect', client => client.on('notice', n => warnings.push(n.message)))
  await admin.query(readFileSync(MIGRATION, 'utf8'))
  await admin.query(readFileSync(join(root, 'supabase/migrations/20270101014000_siege_queue.sql'), 'utf8'))
  const {rows: [who]} = await service.query('select current_user as role')
  if (who.role !== 'service_role') throw new Error('the store must run as service_role, not ' + who.role)

  // Named arguments cast to the declared types, as PostgREST does for supabase-js rpc().
  const shapes = new Map()
  const shape = async fn => {
    if (!shapes.has(fn)) {
      const found = await admin.query(`select pg_get_function_identity_arguments(p.oid) as args from pg_proc p
        join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname = $1`, [fn])
      if (found.rows.length !== 1) throw new Error('no single function public.' + fn)
      shapes.set(fn, Object.fromEntries(found.rows[0].args.split(', ').filter(Boolean).map(a => [a.split(' ')[0], a.split(' ').slice(1).join(' ')])))
    }
    return shapes.get(fn)
  }
  const rpcOn = db => async (fn, args) => {
    const types = await shape(fn), keys = Object.keys(args)
    for (const key of keys) if (!types[key]) throw new Error(`public.${fn} has no argument ${key}`)
    const list = keys.map((key, i) => `${key} => $${i + 1}::text::${types[key]}`)
    const values = keys.map(key => args[key] == null ? null : /json/.test(types[key]) ? JSON.stringify(args[key]) : String(args[key]))
    // Rooms return SQL text ('ok', 'conflict'), while other RPCs return JSONB.
    // Serialize the SQL value itself, as PostgREST does for either return type.
    const {rows: [row]} = await db.query(`select to_jsonb(public.${fn}(${list.join(', ')}))::text as out`, values)
    return row.out === null ? null : JSON.parse(row.out)
  }
  const rpc = rpcOn(service)
  /** Run fn(query) in a transaction as a signed-in player (or as anon without an id), then roll back. */
  const asRole = async (role, id, fn) => {
    const client = await admin.connect()
    try {
      await client.query('begin')
      await client.query(`set local role ${role}`)
      if (id) await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({sub: id, role})])
      return await fn((text, values) => client.query(text, values))
    } finally {
      await client.query('rollback').catch(() => {})
      client.release()
    }
  }
  return {
    name: 'sql', admin, service, rpc, rpcOn, asRole, warnings, database,
    async fresh(options) {
      await admin.query(`truncate ${TABLES}, realtime.messages, auth.users restart identity cascade`)
      await admin.query(`insert into auth.users (id) select unnest($1::uuid[])`, [Object.values(u)])
      const heard = async () => (await admin.query(`select topic, event, payload, private, extension from realtime.messages order by id`)).rows
      return serverOn(sqlStore(rpc), {heard, sql: this}, options)
    },
    async close() {
      await Promise.all([admin.end(), service.end()])
      await cluster.query(`drop database if exists ${database} with (force)`)
      await cluster.end()
    },
  }
}

/** The stores to run the shared rules on: memory, and sql (or a note why it is skipped). */
export async function backends() {
  const sql = await openSql()
  return [memory, sql.skip ? {name: 'sql', skip: sql.skip} : sql]
}

/** Define the same tests on every store: it(name, async server => {...}, options). */
export async function onEachStore(test, define) {
  const stores = await backends()
  test.after(async () => { for (const b of stores) await b.close?.() })
  for (const b of stores) {
    define((name, fn, options) => test(`${b.name}: ${name}`, {skip: b.skip}, async () => fn(await b.fresh(options))), b)
  }
}
