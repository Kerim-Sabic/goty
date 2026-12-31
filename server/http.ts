// The HTTP face of the engine: one POST endpoint that takes an Ask and answers a Reply.
// Only web standard Request and Response, so the same handler runs inside the Supabase
// Edge Function and in the tests.
import type {Engine} from './engine.ts'

/** No ask comes near this. A longer body is refused unread. */
export const MAX_BODY = 64 * 1024
/** The player a bearer token belongs to, or null. May throw: that is a refusal too. */
export type Verify = (token: string) => Promise<string | null>

export function createHandler(o: {engine: Engine, verify: Verify, cors?: Record<string, string>, now?: () => number}) {
  const headers = {...o.cors, 'Cache-Control': 'no-store'}
  const refuse = (status: number, error: 'auth' | 'bad_request') =>
    Response.json({ok: false, now: (o.now ?? Date.now)(), error}, {status, headers})
  return async function handle(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response('ok', {headers})
    if (req.method !== 'POST') return refuse(405, 'bad_request')
    const token = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]
    let user: string | null = null
    try { user = token ? await o.verify(token) : null } catch { /* an unverifiable token is no session */ }
    if (!user) return refuse(401, 'auth')
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return refuse(400, 'bad_request')
    let ask: unknown
    try {
      const text = await req.text()
      if (text.length > MAX_BODY) return refuse(400, 'bad_request')
      ask = JSON.parse(text)
    } catch { return refuse(400, 'bad_request') }
    const {status, body} = await o.engine.handle(user, ask)
    return Response.json(body, {status, headers})
  }
}
