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
import {memoryStore} from './store.ts'

/** now: the server clock. random: uniform in [0,1). registry: the games this server can deal. */
export function createLocal(options: Omit<EngineOptions, 'store'> = {}) {
  const store = memoryStore(), engine = createEngine({...options, store})
  /** user is the signed-in player, or null. Asks and replies cross as JSON, exactly as on the wire. */
  async function call(user: string | null, ask: unknown): Promise<{status: number, body: Reply}> {
    let sent: unknown
    try { sent = JSON.parse(JSON.stringify(ask ?? null)) } catch { sent = null }
    const {status, body} = await engine.handle(user, sent)
    return {status, body: JSON.parse(JSON.stringify(body))}
  }
  const as = (user: string): Call => (async (ask: Ask) => (await call(user, ask)).body) as Call
  return {store, engine, call, as, listen: store.listen}
}
export type Local = ReturnType<typeof createLocal>
