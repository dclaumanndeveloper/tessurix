// next/server for packages written for Next.js. A request of handler() and middleware() also has nextUrl.
import { AppRequest, AppResponse } from '@tessurix/runtime/server'
import { after, connection, ImageResponse, userAgent } from './renderer.mjs'

if (!('nextUrl' in AppRequest.prototype))
  Object.defineProperty(AppRequest.prototype, 'nextUrl', {
    configurable: true,
    get() {
      return this.address
    },
  })
const Pattern = globalThis.URLPattern
export { after, AppRequest as NextRequest, AppResponse as NextResponse, connection, ImageResponse, Pattern as URLPattern, userAgent }
