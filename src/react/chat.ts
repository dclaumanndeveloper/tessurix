import { type ChangeEvent, type Dispatch, type SetStateAction, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  type AnyMessage,
  answerStore,
  Chat,
  type ChatInit,
  type ChatSchema,
  type CompletionRequestOptions,
  complete,
  type DeepPartial,
  DefaultChatTransport,
  keepResuming,
  requestObject,
  type SchemaOutput,
  type UIMessage,
  type UseCompletionOptions as OneCompletion,
  type UseObjectOptions,
} from '../chat.js'
import { throttle } from '../helpers.js'

export * from '../chat.js'

// biome-ignore lint/suspicious/noExplicitAny: messages of many types share the same code
type Any = any
export type UseChatHelpers<M extends AnyMessage = UIMessage> = Pick<Chat<M>, 'id' | 'messages' | 'status' | 'error' | 'sendMessage' | 'regenerate' | 'stop' | 'resumeStream' | 'addToolOutput' | 'addToolResult' | 'addToolApprovalResponse' | 'clearError' | 'experimental_queuedMessages'> & {
  setMessages: (messages: M[] | ((messages: M[]) => M[])) => void
  experimental_removeQueuedMessage: (id: string) => void
  experimental_sendQueuedMessageNow: (id: string) => Promise<void>
}
interface Pace {
  /** The shortest time between two changes on the screen. */
  throttle?: number | undefined
  experimental_throttle?: number | undefined
}
export type UseChatOptions<M extends AnyMessage = UIMessage> = ({ chat: Chat<M> } | ChatInit<M>) & Pace & { resume?: boolean | undefined }
const snapshotOf = <M extends AnyMessage>(chat: Chat<M>) => ({ chat, messages: chat.messages, status: chat.status, error: chat.error, queued: chat.queuedMessages })
/** The options of the last render, for functions that run later. */
function useLatest<T>(value: T) {
  const latest = useRef(value)
  latest.current = value
  return latest
}
export function useChat<M extends AnyMessage = UIMessage>({ throttle: wait, experimental_throttle, resume = false, ...options }: UseChatOptions<M> = {}): UseChatHelpers<M> {
  const given = 'chat' in options ? options.chat : undefined
  const pace = wait ?? experimental_throttle
  const key = given ?? (options as ChatInit<M>).id
  const chat = useMemo(() => given ?? new Chat<M>(options as ChatInit<M>), [key])
  const transport = useRef<DefaultChatTransport<M>>(undefined)
  if (!given) {
    transport.current ??= new DefaultChatTransport<M>()
    const { messages: _, ...rest } = options as ChatInit<M>
    chat.options = { ...rest, transport: rest.transport ?? transport.current }
  }
  const [read, subscribe] = useMemo(() => {
    let shown = snapshotOf(chat)
    const changed = () => {
      const next = snapshotOf(chat)
      if (next.messages === shown.messages && next.status === shown.status && next.error === shown.error && next.queued === shown.queued) return false
      shown = next
      return true
    }
    const listen = (run: () => void) => {
      const tell = () => {
        if (changed()) run()
      }
      const slow = pace ? throttle(tell, pace) : tell
      const leave = [chat.on('messages', slow), chat.on('status', tell), chat.on('error', tell), chat.on('queue', tell)]
      tell()
      return () => {
        for (const stop of leave) stop()
      }
    }
    return [() => shown, listen] as const
  }, [chat, pace])
  const { messages, status, error, queued } = useSyncExternalStore(subscribe, read, read)
  useEffect(() => (given ? undefined : () => void chat.stop()), [chat, given])
  useEffect(() => (resume ? keepResuming(chat) : undefined), [chat, resume])
  const setMessages = useCallback(
    (next: M[] | ((messages: M[]) => M[])) => {
      chat.messages = typeof next === 'function' ? next(chat.messages) : next
    },
    [chat],
  )
  return {
    get id() {
      return chat.id
    },
    messages,
    status,
    error,
    setMessages,
    sendMessage: chat.sendMessage,
    regenerate: chat.regenerate,
    stop: chat.stop,
    resumeStream: chat.resumeStream,
    addToolOutput: chat.addToolOutput,
    addToolResult: chat.addToolOutput,
    addToolApprovalResponse: chat.addToolApprovalResponse,
    clearError: chat.clearError,
    experimental_queuedMessages: queued,
    experimental_removeQueuedMessage: chat.removeQueuedMessage,
    experimental_sendQueuedMessageNow: chat.sendQueuedMessageNow,
  }
}

function useAnswer<T>(name: string | undefined, initial: T) {
  const store = useMemo(() => answerStore(name, initial), [name])
  const read = () => store.state
  return [store, useSyncExternalStore(store.subscribe, read, read)] as const
}
export type UseCompletionOptions<B extends object = object> = OneCompletion<B>
export interface UseCompletionHelpers<B extends object = object> {
  completion: string
  complete: (prompt: string, options?: CompletionRequestOptions<B>) => Promise<string | null | undefined>
  error: Error | undefined
  stop: () => void
  setCompletion: (completion: string) => void
  input: string
  setInput: Dispatch<SetStateAction<string>>
  handleInputChange: (event: ChangeEvent<HTMLInputElement> | ChangeEvent<HTMLTextAreaElement>) => void
  handleSubmit: (event?: { preventDefault?: () => void }) => void
  isLoading: boolean
}
export function useCompletion<B extends object = object>(options: OneCompletion<B> & Pace = {}): UseCompletionHelpers<B> {
  const { api = '/api/completion', id, initialCompletion = '', initialInput = '' } = options
  const latest = useLatest({ ...options, throttle: options.throttle ?? options.experimental_throttle })
  const [store, { value: completion, error, loading: isLoading, by }] = useAnswer(id === undefined ? undefined : 'text ' + api + ' ' + id, initialCompletion)
  const [input, setInput] = useState(initialInput)
  const ask = useCallback((prompt: string, more?: CompletionRequestOptions<B>) => complete(store, prompt, latest.current, more, latest), [store, latest])
  return {
    completion,
    // The text is of every component with this id, and the error only of the one that asked.
    error: by === latest ? error : undefined,
    isLoading,
    input,
    setInput,
    complete: ask,
    stop: store.stop,
    setCompletion: useCallback((value: string) => store.set({ value }), [store]),
    handleInputChange: useCallback((event) => setInput(event.target.value), []),
    handleSubmit: useCallback(
      (event) => {
        event?.preventDefault?.()
        if (!input) return
        setInput('')
        return ask(input) as Any
      },
      [input, ask],
    ),
  }
}
export interface UseObjectHelpers<R, I> {
  submit: (input: I) => void
  object: DeepPartial<R> | undefined
  error: Error | undefined
  isLoading: boolean
  stop: () => void
  clear: () => void
}
export function useObject<S extends ChatSchema, R = SchemaOutput<S>, I = Any>(options: UseObjectOptions<S, R>): UseObjectHelpers<R, I> {
  const latest = useLatest(options)
  const [store, { value: object, error, loading: isLoading }] = useAnswer<DeepPartial<R> | undefined>(options.id === undefined ? undefined : 'object ' + options.id, options.initialValue)
  return {
    object,
    error,
    isLoading,
    stop: store.stop,
    submit: useCallback((input: I) => requestObject<R>(store, input, latest.current) as Any, [store, latest]),
    clear: useCallback(() => {
      store.stop()
      store.set({ value: undefined, error: undefined })
    }, [store]),
  }
}
export { useObject as experimental_useObject }
export type { UseObjectHelpers as Experimental_UseObjectHelpers, UseObjectOptions as Experimental_UseObjectOptions }
