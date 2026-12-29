// What has to be true for the code to go on. In production, the reason does not go to the screen.
declare const process: { env: { NODE_ENV?: string } }
// biome-ignore lint/suspicious/noExplicitAny: any value has a truth.
export default function invariant(condition: any, message?: string | (() => string)): asserts condition {
  if (condition) return
  const reason = process.env.NODE_ENV === 'production' ? '' : typeof message === 'function' ? message() : message
  throw Error('Invariant failed' + (reason ? ': ' + reason : ''))
}
