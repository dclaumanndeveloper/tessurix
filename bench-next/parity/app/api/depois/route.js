import { after } from 'next/server'
let total = 0
export const dynamic = 'force-dynamic'
export function GET() {
  after(() => {
    total++
  })
  return Response.json({ ok: true, total: total > -1 })
}
