import { timingSafeEqual } from 'node:crypto'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * Rebuilds the demo team. Called hourly by a scheduled task:
 *   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://.../api/cron/reset-demo
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? ''
  const given = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '')
  const ok = secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret))
  if (!ok) return new Response('Unauthorized', { status: 401 })

  const { data, error } = await createServiceClient().rpc('reset_demo')
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ team: data })
}
