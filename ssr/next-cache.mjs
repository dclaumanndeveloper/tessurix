// next/cache for packages written for Next.js.
import { cache, cacheLife, cacheTag, io, refresh, revalidatePath, revalidateTag, updateTag } from './renderer.mjs'

export { cacheLife, cacheTag, refresh, revalidatePath, revalidateTag, updateTag }
export { cacheLife as unstable_cacheLife, cacheTag as unstable_cacheTag, revalidatePath as unstable_expirePath, revalidateTag as unstable_expireTag }
export const unstable_noStore = () => void io()
export function unstable_cache(run, parts = [], { revalidate, tags } = {}) {
  if (revalidate === 0) throw Error('unstable_cache() needs revalidate greater than 0, or false')
  // The code tells apart two functions with the same parts, as in Next.js.
  const { createHash } = process.getBuiltinModule('node:crypto')
  const key = 'next:' + createHash('sha256').update(JSON.stringify([String(run), parts])).digest('hex')
  return cache(run, { key, ...(typeof revalidate === 'number' && { revalidate }), ...(tags && { tags }) })
}
