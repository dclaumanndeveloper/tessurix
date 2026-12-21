import type { RouteContext } from '../../../runtime.js'
export function GET(req: Request, { params, cookies, redirect }: RouteContext) {
  if (params.parts?.[0] === 'redirect') return redirect('/phase')
  return Response.json({
    parts: params.parts,
    filter: new URL(req.url).searchParams.get('q'),
    color: cookies.get('phaseColor'),
  })
}
export function POST(req: Request, { cookies }: RouteContext) {
  cookies.set('phaseColor', 'verde')
  cookies.set('phaseVisited', 'yes', { maxAge: 900 })
  return new Response(req.body, { status: 201, headers: { 'content-type': 'application/octet-stream' } })
}
export const PATCH = POST
export const PUT = POST
export function DELETE(_: Request, { cookies }: RouteContext) {
  cookies.delete('phaseColor')
  return new Response(null, { status: 204 })
}
