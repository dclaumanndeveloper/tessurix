import { GET as identify } from '../me/route'
export const dynamic = 'force-dynamic'
export async function GET(req) {
  try {
    const response = await identify(req)
    if (!response.ok) return response
    const { name } = await response.json()
    return Response.json({ account: name }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
export async function POST(req) {
  if (req.headers.get('origin') && req.headers.get('origin') !== process.env.TX_BENCH_ORIGIN)
    return new Response(null, { status: 403 })
  const response = await GET(req)
  if (!response.ok) return response
  const { account: user } = await response.json()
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
