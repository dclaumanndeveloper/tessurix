import type { Child, Locals, Matcher, MiddlewareContext } from './runtime.js'

// Only inside tessurix test, which replaces this module by the renderer of the server and the
// test runner of Node. These types cover the common cases, so no other package is needed.
const outside = (): never => {
  throw Error('@tessurix/runtime/testing only works in tessurix test')
}
type Run = () => void | Promise<void>
interface Test {
  (name: string, run: Run): void
  skip(name: string, run?: Run): void
  only(name: string, run: Run): void
  before(run: Run): void
  after(run: Run): void
  beforeEach(run: Run): void
  afterEach(run: Run): void
}
export interface Assert {
  (value: unknown, message?: string): asserts value
  equal<T>(actual: unknown, expected: T, message?: string): asserts actual is T
  notEqual(actual: unknown, expected: unknown, message?: string): void
  deepEqual(actual: unknown, expected: unknown, message?: string): void
  match(text: string, pattern: RegExp, message?: string): void
  doesNotMatch(text: string, pattern: RegExp, message?: string): void
  throws(run: () => unknown, expected?: RegExp): void
  rejects(run: Promise<unknown> | (() => Promise<unknown>), expected?: RegExp): Promise<void>
}
/** The runner of Node: node:test. */
export const test: Test = Object.assign(outside, {
  skip: outside,
  only: outside,
  before: outside,
  after: outside,
  beforeEach: outside,
  afterEach: outside,
})
/** node:assert/strict. */
export const assert: Assert = Object.assign(outside, {
  equal: outside,
  notEqual: outside,
  deepEqual: outside,
  match: outside,
  doesNotMatch: outside,
  throws: outside,
  rejects: outside,
})
/** HTML of a component, as the server writes it. Waits for async components. */
export const renderToString: (
  view: Child | Promise<Child>,
  options?: { path?: string },
) => Promise<string> = outside
export interface TestRequest {
  method?: string
  headers?: HeadersInit
  cookies?: Record<string, string>
}
/** What _middleware.server.ts exports: import * as middleware from './_middleware.server.js'. */
export interface MiddlewareModule {
  default: (request: Request, context: MiddlewareContext) => unknown
  matcher?: string | Matcher | (string | Matcher)[]
}
/** Whether a request to this address goes through the middleware. */
export const middlewareMatches: (module: MiddlewareModule, url: string, options?: TestRequest) => boolean = outside
/** Runs the middleware, without its matcher, and says what it did. */
export const runMiddleware: (
  module: MiddlewareModule,
  url: string,
  options?: TestRequest,
) => Promise<{
  /** Undefined when the request goes on. */
  response?: Response
  /** Address given to rewrite(). */
  rewrite?: string
  /** Address of a redirect. */
  redirect?: string
  /** Headers of the answer, with the cookies. */
  headers: Headers
  locals: Locals
  /** With the headers that the middleware changed. */
  request: Request
}> = outside
