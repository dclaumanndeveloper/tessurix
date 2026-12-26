// next/server in the types of packages written for Next.js. They receive AppRequest and AppResponse, as ssr/next-server.mjs gives them.
declare module 'next/server' {
  type Server = typeof import('./server.js')
  export const NextRequest: Server['AppRequest']
  export type NextRequest = import('./server.js').AppRequest
  export const NextResponse: Server['AppResponse']
  export type NextResponse = import('./server.js').AppResponse
  export type NextFetchEvent = import('./server.js').MiddlewareEvent
  export type NextMiddleware = (request: NextRequest, event: NextFetchEvent) => import('./server.js').Answer | Promise<import('./server.js').Answer>
  export type NextProxy = NextMiddleware
  export type MiddlewareConfig = { matcher?: unknown; regions?: string | string[] }
  export const after: typeof import('./runtime.js').after
  export const connection: typeof import('./runtime.js').connection
  export const userAgent: typeof import('./runtime.js').userAgent
  export const ImageResponse: typeof import('./runtime.js').ImageResponse
  export type ImageResponse = Response
}
