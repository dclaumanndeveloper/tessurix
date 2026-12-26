// next/headers for packages written for Next.js: the cookies are { name, value }, and the functions return promises.
import { cookies as jar, draftMode as draft, headers as received } from './renderer.mjs'

const shaped = (store) => ({
  get(name) {
    return store.getAll(typeof name === 'object' ? name.name : name)[0]
  },
  getAll: (name) => (name === undefined ? store.getAll() : store.getAll(typeof name === 'object' ? name.name : name)),
  has: (name) => store.has(name),
  // Without options, the cookies of Next.js can be read by the JavaScript of the page.
  set(name, value, options) {
    const given = typeof name === 'object' ? name : { ...options, name, value }
    store.set({ httpOnly: false, ...given })
    return this
  },
  delete(given) {
    store.delete(given)
    return this
  },
  get size() {
    return store.getAll().length
  },
  toString: () => store.toString(),
  *[Symbol.iterator]() {
    for (const cookie of store.getAll()) yield [cookie.name, cookie]
  },
})
export const cookies = async () => shaped(jar())
export const headers = async () => received()
export const draftMode = async () => draft()
