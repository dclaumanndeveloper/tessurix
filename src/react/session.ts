import { createContext, createElement, type ReactNode, useContext, useSyncExternalStore } from 'react'
import { type Session, type SessionState, sessionNow, startSession, updateSession, watchSession } from '../session.js'

export { type AuthUser, createPasskey, getProviders, getSession, hasPasskeys, type PasskeyOptions, type ProviderInfo, refreshSession, type Session, type SessionState, type SignInResult, signIn, signInWithPasskey, signOut } from '../session.js'

const Initial = createContext<SessionState | undefined>(undefined)
const loading: SessionState = { status: 'loading', data: undefined }
/** session: the answer of auth(), so the first HTML already has the person. path: only when createAuth() uses another one. */
export function SessionProvider({ session, path, children }: { session?: Session | null; path?: string; children?: ReactNode }): ReactNode {
  startSession({ ...(session !== undefined && { session }), ...(path && { path }) })
  const state: SessionState | undefined = session === undefined ? undefined : session ? { status: 'authenticated', data: session } : { status: 'unauthenticated', data: null }
  return createElement(Initial.Provider, { value: state }, children)
}
/** Session of the visitor. Works without SessionProvider, and then starts as 'loading'. */
export function useSession(): SessionState & { update: typeof updateSession } {
  const initial = useContext(Initial)
  const state = useSyncExternalStore(watchSession, sessionNow, () => initial ?? loading)
  return { ...state, update: updateSession }
}
