// The whole server in memory: the same engine and rules as the cloud, with nothing leaving
// the process. For local play, the QA host and the tests. Label it local in the UI, since
// a round verified here proves nothing to other players.
//
//   const local = createLocal()
//   const {status, body} = await local.call('ann', {op: 'hello'})   // what POST /functions/v1/play answers
//   const ann = local.as('ann'); const reply = await ann({op: 'round.start', game: 'top', mode: 'daily', locale: 'en'})
//   const stop = local.listen((topic, event, payload) => {})        // what Realtime Broadcast would deliver
import type {Ask, Call, Reply} from './contract.ts'
import {createEngine, type EngineOptions} from './engine.ts'
import {memoryStore, type Rights} from './store.ts'

/** now: the server clock. random: uniform in [0,1). registry: the games this server can deal.
 * rights: development and tests only, what a pretend shop verified a player owns. Without it nobody owns
 * anything here, so local play shows the free outfits and never a paid one. */
export function createLocal(options: Omit<EngineOptions, 'store'> & {rights?: Rights} = {}) {
  const {rights, ...rules} = options
  const store = memoryStore({rights}), engine = createEngine({...rules, store})
  /** user is the signed-in player, or null. Asks and replies cross as JSON, exactly as on the wire. */
  async function call(user: string | null, ask: unknown): Promise<{status: number, body: Reply}> {
    let sent: unknown
    try { sent = JSON.parse(JSON.stringify(ask ?? null)) } catch { sent = null }
    const {status, body} = await engine.handle(user, sent)
    return {status, body: JSON.parse(JSON.stringify(body))}
  }
  const as = (user: string): Call => (async (ask: Ask) => (await call(user, ask)).body) as Call
  /** Where a player stands in the war, read without writing: their realm and crew, or null. It is not
   * masked. Keep it on the server: compare two players here and send a browser the answer, never this. */
  async function crew(user: string): Promise<{realm: string, crew: number} | null> {
    const realm = (await store.doc('player', user))?.data?.realm
    const me = typeof realm === 'string' ? (await store.doc('realm', realm))?.data?.world?.players?.[user] : null
    return me && Number.isInteger(me.crew) ? {realm, crew: me.crew} : null
  }
  /** looks: for createRooms({looks}), so a room beside this server shows the same checked looks. */
  return {store, engine, call, as, listen: store.listen, looks: engine.looks, crew}
}
export type Local = ReturnType<typeof createLocal>
