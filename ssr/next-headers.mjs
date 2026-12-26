// next/headers for packages written for Next.js: the cookies are { name, value }, and the functions return promises.
import { draftMode as draft, headers as received } from './renderer.mjs'
import { cookieStore } from '@tessurix/runtime/server'

export const cookies = async () => cookieStore()
export const headers = async () => received()
export const draftMode = async () => draft()
