// migrate-next: Clerk. Its package has two versions of <Show> and <ClerkProvider>, and Next.js gives the one of the server to the pages.
import { ts, walk } from './next-source.mjs'

const guards = {
  Show: `export async function Show({ when, fallback, treatPendingAsSignedOut, children }: Pick<ComponentProps<typeof ClerkShow>, 'when' | 'treatPendingAsSignedOut'> & { fallback?: Child; children?: Child }) {
  const { userId, has } = await auth(treatPendingAsSignedOut === undefined ? {} : { treatPendingAsSignedOut })
  const shown = when === 'signed-out' ? !userId : !!userId && (when === 'signed-in' || (typeof when === 'function' ? when(has) : has(when)))
  return Fragment({ children: shown ? children : fallback })
}`,
  SignedIn: `export async function SignedIn({ children }: { children?: Child }) {
  const { userId } = await auth()
  return Fragment({ children: userId ? children : null })
}`,
  SignedOut: `export async function SignedOut({ children }: { children?: Child }) {
  const { userId } = await auth()
  return Fragment({ children: userId ? null : children })
}`,
  Protect: `export async function Protect({ role, permission, condition, fallback, children }: { role?: string; permission?: string; condition?: (has: Has) => boolean; fallback?: Child; children?: Child }) {
  const { userId, has } = await auth()
  const shown = !!userId && (condition ? condition(has) : role ? has({ role }) : permission ? has({ permission }) : true)
  return Fragment({ children: shown ? children : fallback })
}`,
}
export const clerkFile = 'src/clerk.server.tsx'
/** What the pages use: { islands, guards } with the names, and the ones that stay with the package. */
export function clerkNames(spec, values, views) {
  if (spec !== '@clerk/nextjs' || !views) return
  const nameOf = (el) => (el.propertyName ?? el.name).text
  return {
    provider: values.filter((el) => nameOf(el) === 'ClerkProvider'),
    guards: values.filter((el) => nameOf(el) in guards),
  }
}
/** The text of src/clerk.server.tsx, with the parts in use. */
export function clerkText(used) {
  const list = Object.keys(guards).filter((name) => used.has(name))
  return `import { Fragment, type Child } from '@tessurix/runtime'
import { auth } from '@clerk/nextjs/server'
${used.has('Show') ? "import type { Show as ClerkShow } from '@clerk/nextjs'\nimport type { ComponentProps } from 'react'\n" : ''}${used.has('Protect') ? "\ntype Has = Extract<Awaited<ReturnType<typeof auth>>, { userId: string }>['has']\n" : ''}
// Partes da página para quem entrou ou não. A sessão é lida no servidor.
${list.map((name) => guards[name]).join('\n\n')}
`
}
/** <ClerkProvider dynamic>: the browser starts with the session that the server read. */
export function clerkRules({ file, edit, runtime, heads }) {
  if (!file.imports.some((item) => item.spec === '@clerk/nextjs')) return
  walk(file.source, (node) => {
    if (!ts.isJsxOpeningLikeElement(node) || node.tagName.getText() !== 'ClerkProvider') return
    const prop = node.attributes.properties.find((item) => item.name?.getText() === 'dynamic')
    if (!prop) return
    const value = prop.initializer && ts.isJsxExpression(prop.initializer) ? prop.initializer.expression.getText() : 'true'
    if (value === 'false') return edit.remove(prop)
    runtime.add('headers')
    heads.push("import { buildClerkProps } from '@clerk/nextjs/server'", "import { AppRequest } from '@tessurix/runtime/server'")
    const state = `buildClerkProps(new AppRequest('https://local', { headers: headers() })).__clerk_ssr_state`
    edit.replace(prop, `initialState={${value === 'true' ? state : `${value} ? ${state} : undefined`}}`)
  })
}
