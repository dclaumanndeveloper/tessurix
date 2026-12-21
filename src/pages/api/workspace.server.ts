import type { RouteContext } from '../../runtime.js'
export function GET(_: Request, { user }: RouteContext) {
  if (!user) return new Response(null, { status: 401 })
  return Response.json({ account: user })
}
export async function POST(req: Request, { user }: RouteContext) {
  if (!user) return new Response(null, { status: 401 })
  if (!req.headers.get('content-type')?.startsWith('application/json'))
    return new Response(null, { status: 415 })
  const data = await req.json().catch(() => null)
  if (!Number.isSafeInteger(data?.qty) || data.qty < 1 || data.qty > 100)
    return new Response(null, { status: 422 })
  return Response.json(
    { account: user, total: data.qty * 25 },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
