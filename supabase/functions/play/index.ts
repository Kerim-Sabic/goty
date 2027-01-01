// Supabase Edge Function `play`: the one endpoint of the authoritative server.
//
//   POST /functions/v1/play
//   Authorization: Bearer <the player's access token>
//   body: an Ask from server/contract.ts, answered with its Reply
//
// The rules are server/engine.ts and the transactions are SQL functions (see
// supabase/migrations/20261231100000_play_authority.sql). This file only says who is
// calling. The player id comes from the verified token, never from the body.
import {createClient} from 'npm:@supabase/supabase-js@2.121.0'
import {corsHeaders} from 'npm:@supabase/supabase-js@2.121.0/cors'
import {readDailySchedule} from '../../../packages/game-core/dailyRevision.ts'
import {readEditionSchedule} from '../../../packages/game-core/playEdition.ts'
import {readScaleSchedule} from '../../../packages/game-core/scaleRevision.ts'
import {createEngine} from '../../../server/engine.ts'
import {createHandler} from '../../../server/http.ts'
import {sqlStore, viaSupabase} from '../../../server/supabase.ts'

const env = (name: string) => Deno.env.get(name) ?? ''
/** The secret key stays in this function. Projects name it SUPABASE_SECRET_KEYS (a JSON
 * object, key `default`) or, on the older scheme, SUPABASE_SERVICE_ROLE_KEY. */
function secret() {
  try {
    const keys = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}')
    if (typeof keys?.default === 'string' && keys.default) return keys.default as string
  } catch { /* not JSON: use the older name */ }
  return env('SUPABASE_SERVICE_ROLE_KEY')
}

const admin = createClient(env('SUPABASE_URL'), secret(), {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}})
const engine = createEngine({
  editionSchedule: readEditionSchedule({PLAY_EDITION_SCHEDULE: env('PLAY_EDITION_SCHEDULE')}),
  scaleSchedule: readScaleSchedule({SCALE_REV_SCHEDULE: env('SCALE_REV_SCHEDULE')}),
  // Unset: off. Nothing here schedules a Daily revision.
  dailySchedule: readDailySchedule({DAILY_REV_SCHEDULE: env('DAILY_REV_SCHEDULE')}),
  store: sqlStore(viaSupabase(admin)),
  onError: error => console.error('play', error instanceof Error ? error.stack ?? error.message : error),
})

/** Checks the token against the project's signing keys (cached), or asks Auth when the
 * project still signs with a shared secret. Only a signed-in player is a player. */
async function verify(token: string) {
  const {data, error} = await admin.auth.getClaims(token)
  const claims = data?.claims
  return !error && claims?.role === 'authenticated' && typeof claims.sub === 'string' ? claims.sub : null
}

Deno.serve(createHandler({engine, verify, cors: corsHeaders}))
