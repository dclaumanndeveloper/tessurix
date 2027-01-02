import { throttle } from './helpers.js'
import { effect, type Readable, type Signal, signal } from './runtime.js'
import {
  type AnyMessage,
  type Assembly,
  assemble,
  assemblyOf,
  type ChatSchema,
  checkSchema,
  type DataPartOf,
  type DeepPartial,
  type FileUIPart,
  generateId,
  isToolUIPart,
  lastIndex,
  type MetadataOf,
  type PartOf,
  partialJson,
  readChunks,
  readText,
  type SchemaOutput,
  type ToolCallOf,
  type ToolNameOf,
  type ToolOutputOf,
  type UIMessage,
  type UIMessageChunk,
} from './chat-parts.js'

export * from './chat-parts.js'

// Conversations with a model: what the visitor sends, the answer as it arrives, tools and approvals.

// biome-ignore lint/suspicious/noExplicitAny: messages of many types share the same code
type Any = any
type Given<T> = T | Promise<T> | (() => T | Promise<T>)
type HeaderList = Record<string, string | undefined> | Headers
export type ChatStatus = 'submitted' | 'streaming' | 'ready' | 'error'
export interface ChatRequestOptions {
  headers?: Record<string, string> | Headers | undefined
  body?: object | undefined
  metadata?: unknown
}
export type CreateUIMessage<M extends AnyMessage> = Omit<M, 'id' | 'role'> & { id?: string; role?: M['role'] }

// ---- how the messages travel
export interface ChatTransport<M extends AnyMessage> {
  /** The stream of `reconnectToStream` starts at the beginning of the answer. */
  readonly resumeStreamIsReplay?: boolean
  close?: () => void
  sendMessages: (options: { trigger: 'submit-message' | 'regenerate-message'; chatId: string; messageId: string | undefined; messages: M[]; abortSignal: AbortSignal | undefined } & ChatRequestOptions) => Promise<ReadableStream<UIMessageChunk>>
  /** The answer that is still running, or null. */
  reconnectToStream: (options: { chatId: string; abortSignal?: AbortSignal } & ChatRequestOptions) => Promise<ReadableStream<UIMessageChunk> | null>
}
interface Prepared {
  api?: string
  headers?: HeadersInit
  credentials?: RequestCredentials
}
interface Preparing {
  api: string
  id: string
  body: JsonBody | undefined
  headers: Record<string, string>
  credentials: RequestCredentials | undefined
  requestMetadata: unknown
}
type JsonBody = Record<string, Any>
export type PrepareSendMessagesRequest<M extends AnyMessage> = (options: Preparing & { messages: M[]; trigger: 'submit-message' | 'regenerate-message'; messageId: string | undefined }) => (Prepared & { body: object }) | PromiseLike<Prepared & { body: object }>
export type PrepareReconnectToStreamRequest = (options: Preparing) => Prepared | undefined | PromiseLike<Prepared | undefined>
export interface HttpChatTransportInitOptions<M extends AnyMessage> {
  /** The route that answers. Without it, /api/chat. */
  api?: string | undefined
  credentials?: Given<RequestCredentials | undefined> | undefined
  headers?: Given<HeaderList | undefined> | undefined
  /** Goes with the messages in every request. */
  body?: Given<object | undefined> | undefined
  fetch?: typeof globalThis.fetch | undefined
  prepareSendMessagesRequest?: PrepareSendMessagesRequest<M> | undefined
  prepareReconnectToStreamRequest?: PrepareReconnectToStreamRequest | undefined
}
const valueOf = async <T>(given: Given<T>): Promise<T> => (typeof given === 'function' ? (given as () => T)() : given)
const headersOf = (given: HeadersInit | HeaderList | null | undefined): Record<string, string> => {
  const entries: Iterable<readonly [string, Any]> = !given ? [] : given instanceof Headers || Array.isArray(given) ? given : Object.entries(given)
  const result: Record<string, string> = {}
  for (const [name, value] of entries) if (value != null) result[name.toLowerCase()] = value
  return result
}
const answerOf = async (response: Response): Promise<ReadableStream<Uint8Array>> => {
  if (!response.ok) throw Object.assign(Error((await response.text()) || 'The route answered ' + response.status), { statusCode: response.status })
  if (!response.body) throw Error('The answer is empty')
  return response.body
}
const streamOf = <T>(items: AsyncGenerator<T, void, undefined>): ReadableStream<T> =>
  new ReadableStream<T>({
    async pull(controller) {
      try {
        const { done, value } = await items.next()
        if (done) controller.close()
        else controller.enqueue(value as T)
      } catch (error) {
        controller.error(error)
      }
    },
    cancel: async () => void (await items.return()),
  })
export abstract class HttpChatTransport<M extends AnyMessage> implements ChatTransport<M> {
  protected options: HttpChatTransportInitOptions<M>
  constructor(options: HttpChatTransportInitOptions<M> = {}) {
    this.options = options
  }
  async #ready(options: ChatRequestOptions, id: string): Promise<Preparing> {
    const [body, headers, credentials] = await Promise.all([valueOf(this.options.body), valueOf(this.options.headers), valueOf(this.options.credentials)])
    return { api: this.options.api ?? '/api/chat', id, body: { ...body, ...options.body }, headers: { ...headersOf(headers), ...headersOf(options.headers) }, credentials, requestMetadata: options.metadata }
  }
  #fetch(api: string, { credentials, signal, ...init }: { method: string; headers: Record<string, string>; body?: string; credentials: RequestCredentials | undefined; signal: AbortSignal | undefined }) {
    return (this.options.fetch ?? fetch)(api, { ...init, ...(credentials && { credentials }), ...(signal && { signal }) })
  }
  async sendMessages({ abortSignal: signal, chatId, messages, trigger, messageId, ...options }: Parameters<ChatTransport<M>['sendMessages']>[0]) {
    const ready = await this.#ready(options, chatId)
    const own = await this.options.prepareSendMessagesRequest?.({ ...ready, messages, trigger, messageId })
    const response = await this.#fetch(own?.api ?? ready.api, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(own?.headers ? headersOf(own.headers) : ready.headers) },
      body: JSON.stringify(own?.body ?? { ...ready.body, id: chatId, messages, trigger, messageId }),
      credentials: own?.credentials ?? ready.credentials,
      signal,
    })
    return this.processResponseStream(await answerOf(response))
  }
  async reconnectToStream({ abortSignal: signal, chatId, ...options }: Parameters<ChatTransport<M>['reconnectToStream']>[0]) {
    const ready = await this.#ready(options, chatId)
    const own = await this.options.prepareReconnectToStreamRequest?.(ready)
    if (own?.api == null && /^\.\.?$/.test(chatId)) throw Error('A chat cannot have the id "' + chatId + '" and the default address')
    const [path, search = ''] = ready.api.split(/(?=[?#])/, 2)
    const response = await this.#fetch(own?.api ?? path!.replace(/\/$/, '') + '/' + encodeURIComponent(chatId) + '/stream' + search, {
      method: 'GET',
      headers: own?.headers ? headersOf(own.headers) : ready.headers,
      credentials: own?.credentials ?? ready.credentials,
      signal,
    })
    return response.status === 204 ? null : this.processResponseStream(await answerOf(response))
  }
  protected abstract processResponseStream(stream: ReadableStream<Uint8Array>): ReadableStream<UIMessageChunk>
}
/** The messages of a route that answers with `chatResponse` or with `toUIMessageStreamResponse` of the `ai` package. */
export class DefaultChatTransport<M extends AnyMessage = UIMessage> extends HttpChatTransport<M> {
  readonly resumeStreamIsReplay: boolean
  constructor({ resumeStreamIsReplay = true, ...options }: HttpChatTransportInitOptions<M> & { resumeStreamIsReplay?: boolean } = {}) {
    super(options)
    this.resumeStreamIsReplay = resumeStreamIsReplay
  }
  protected processResponseStream(stream: ReadableStream<Uint8Array>) {
    return streamOf(readChunks(stream))
  }
}
async function* textChunks(stream: ReadableStream<Uint8Array>): AsyncGenerator<UIMessageChunk, void, undefined> {
  const id = 'text-1'
  yield { type: 'start' }
  yield { type: 'start-step' }
  yield { type: 'text-start', id }
  for await (const delta of readText(stream)) yield { type: 'text-delta', id, delta }
  yield { type: 'text-end', id }
  yield { type: 'finish-step' }
  yield { type: 'finish' }
}
/** For a route that answers in plain text. */
export class TextStreamChatTransport<M extends AnyMessage = UIMessage> extends HttpChatTransport<M> {
  protected processResponseStream(stream: ReadableStream<Uint8Array>) {
    return streamOf(textChunks(stream))
  }
}
export async function convertFileListToFileUIParts(files: FileList | undefined | null): Promise<FileUIPart[]> {
  return Promise.all(
    Array.from(files ?? [], async (file) => {
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
      return { type: 'file' as const, mediaType: file.type, filename: file.name, url }
    }),
  )
}

// ---- the conversation
export interface ChatFinish<M extends AnyMessage> {
  message: M
  messages: M[]
  isAbort: boolean
  isDisconnect: boolean
  isError: boolean
  finishReason?: Any
}
export type ChatOnFinishCallback<M extends AnyMessage> = (event: ChatFinish<M>) => void
export type ChatOnErrorCallback = (error: Error) => void
export type ChatOnDataCallback<M extends AnyMessage> = (part: DataPartOf<M>) => void
export type ChatOnToolCallCallback<M extends AnyMessage = UIMessage> = (event: { toolCall: ToolCallOf<M> }) => void | PromiseLike<void>
export interface ChatInit<M extends AnyMessage> {
  /** Identifies the conversation for the route. Without it, one is created. */
  id?: string | undefined
  messages?: M[] | undefined
  transport?: ChatTransport<M> | undefined
  generateId?: (() => string) | undefined
  onError?: ChatOnErrorCallback | undefined
  /** The model called a tool that runs in the browser. Answer with `addToolOutput`. */
  onToolCall?: ChatOnToolCallCallback<M> | undefined
  onFinish?: ChatOnFinishCallback<M> | undefined
  onData?: ChatOnDataCallback<M> | undefined
  /** Goes on by itself, for instance when every tool has its result. */
  sendAutomaticallyWhen?: ((options: { messages: M[] }) => boolean | PromiseLike<boolean>) | undefined
  messageMetadataSchema?: ChatSchema | undefined
  dataPartSchemas?: Record<string, ChatSchema> | undefined
  /** Keeps what the visitor sends during an answer, and sends it after. */
  queue?: boolean | undefined
  experimental_queue?: boolean | undefined
}
type FileInput = FileList | FileUIPart[]
export type OutgoingMessage<M extends AnyMessage> =
  | (CreateUIMessage<M> & { text?: never; files?: never; messageId?: string | undefined })
  | { text: string; files?: FileInput | undefined; metadata?: MetadataOf<M>; parts?: never; messageId?: string | undefined }
  | { files: FileInput; metadata?: MetadataOf<M>; parts?: never; messageId?: string | undefined }
export type ToolAnswer<M extends AnyMessage, N extends ToolNameOf<M> = ToolNameOf<M>> = { tool: N; toolCallId: string; options?: ChatRequestOptions } & ({ state?: 'output-available'; output: ToolOutputOf<M, N>; errorText?: never } | { state: 'output-error'; output?: never; errorText: string })
type Trigger = 'submit-message' | 'resume-stream' | 'regenerate-message'
type Topic = 'messages' | 'status' | 'error' | 'queue'
interface Running {
  state: Assembly
  abort: AbortController
  done: Promise<void>
}
const waitsForTool = (part: Any) => !part.providerExecuted && (part.state === 'input-streaming' || part.state === 'input-available')
const toolsOf = (message: AnyMessage | undefined): Any[] => (message?.role === 'assistant' ? message.parts.filter(isToolUIPart) : [])
const disconnected = (error: unknown) => error instanceof TypeError && /fetch|network|^load failed$|^error in input stream$/i.test(error.message)

export class Chat<M extends AnyMessage = UIMessage> {
  /** May change during the conversation. */
  options: ChatInit<M>
  #id: string | undefined
  #messages: M[]
  #status: ChatStatus = 'ready'
  #error: Error | undefined
  #queue: M[] = []
  #queueOptions = new Map<string, ChatRequestOptions | undefined>()
  #paused = false
  #listeners = new Map<Topic, Set<() => void>>()
  #running: Running | undefined
  #resuming: { abort: AbortController; done: Promise<void> } | undefined
  /** An answer that the network cut, which can go on. */
  #cut: Assembly | undefined
  /** Files that are being read before a message. */
  #reading = new Set<AbortController>()
  /** Each stop() starts another one, so what was waiting before it gives up. */
  #era = 0
  #stopping = 0
  #deciding: number[] = []
  #approvalWaits: { options?: ChatRequestOptions | undefined } | undefined
  #approved: string | undefined
  #interrupted = new Set<string>()
  constructor({ messages = [], ...options }: ChatInit<M> = {}) {
    this.options = options
    this.#messages = messages
    this.#id = options.id
  }
  get id(): string {
    this.#id ??= this.#newId()
    return this.#id
  }
  get status(): ChatStatus {
    return this.#status
  }
  get error(): Error | undefined {
    return this.#error
  }
  get messages(): M[] {
    return this.#messages
  }
  set messages(messages: M[]) {
    this.#setMessages([...messages])
  }
  get lastMessage(): M | undefined {
    return this.#messages.at(-1)
  }
  get queuedMessages(): M[] {
    return this.#queue
  }
  get experimental_queuedMessages(): M[] {
    return this.#queue
  }
  /** Runs when the messages, the status, the error or the queue change. */
  on(topic: Topic, run: () => void): () => void {
    const runs = this.#listeners.get(topic) ?? new Set()
    this.#listeners.set(topic, runs.add(run))
    return () => void runs.delete(run)
  }
  #tell(topic: Topic) {
    for (const run of [...(this.#listeners.get(topic) ?? [])]) run()
  }
  #newId = () => (this.options.generateId ?? generateId)()
  #setMessages(messages: M[]) {
    this.#messages = messages
    this.#tell('messages')
  }
  #put(index: number, message: M) {
    this.#setMessages(index < 0 ? [...this.#messages, message] : this.#messages.map((old, at) => (at === index ? message : old)))
  }
  #setQueue(messages: M[]) {
    this.#queue = messages
    this.#tell('queue')
  }
  #setStatus(status: ChatStatus, error?: Error) {
    const [other, failed] = [this.#status !== status, this.#error !== error]
    this.#status = status
    this.#error = error
    if (other) this.#tell('status')
    if (failed) this.#tell('error')
  }
  get #busy() {
    return this.#deciding.includes(this.#era) || !!this.#running || this.#status === 'submitted' || this.#status === 'streaming'
  }
  #waitsForVisitor = () => toolsOf(this.lastMessage).some((part) => part.state === 'approval-requested' || part.state === 'approval-responded' || waitsForTool(part))
  #hasUnsentApproval = () => {
    const tools = toolsOf(this.lastMessage)
    return tools.some((part) => part.state === 'approval-responded') && !tools.some((part) => part.state === 'approval-requested' || waitsForTool(part))
  }

  sendMessage = async (message?: OutgoingMessage<M>, options?: ChatRequestOptions): Promise<void> => {
    if (!message) return this.#sendApproval(this.#approved ?? this.#messages[lastIndex(this.#messages, (found) => toolsOf(found).some((part) => part.state === 'approval-responded'))]?.id ?? this.lastMessage?.id, options)
    const given = message as Any
    const { messageId } = given
    let made: Any
    if ('text' in given || 'files' in given) {
      const reading = new AbortController()
      this.#reading.add(reading)
      let files: FileUIPart[]
      try {
        files = Array.isArray(given.files) ? given.files : await convertFileListToFileUIParts(given.files)
      } finally {
        this.#reading.delete(reading)
      }
      if (reading.signal.aborted) return
      made = { parts: [...files, ...(given.text != null ? [{ type: 'text', text: given.text }] : [])] }
    } else {
      const { messageId: _, ...rest } = given
      made = rest
    }
    const complete = (id: string): M => ({ ...made, id, role: made.role ?? 'user', ...(given.metadata !== undefined && { metadata: given.metadata }) })
    if ((this.options.queue ?? this.options.experimental_queue) && messageId == null && (this.#busy || this.#waitsForVisitor() || this.#queue.length)) {
      const queued = complete(made.id ?? this.#newId())
      if (options) this.#queueOptions.set(queued.id, options)
      this.#setQueue([...this.#queue, queued])
      return this.#resumeQueue(this.#paused, options)
    }
    if (messageId != null) {
      await this.#leaveQueue()
      const index = this.#messages.findIndex(({ id }) => id === messageId)
      if (index < 0) throw Error('There is no message "' + messageId + '"')
      if (this.#messages[index]!.role !== 'user') throw Error('The message "' + messageId + '" is not from the visitor')
      this.#setMessages([...this.#messages.slice(0, index), complete(made.id ?? messageId)])
    } else this.#put(-1, complete(made.id ?? this.#newId()))
    this.#paused = false
    await this.#request('submit-message', messageId, options)
  }
  /** Asks for the last answer again, or for the one after a message. */
  regenerate = async ({ messageId, ...options }: { messageId?: string | undefined } & ChatRequestOptions = {}): Promise<void> => {
    await this.#leaveQueue()
    const index = messageId == null ? this.#messages.length - 1 : this.#messages.findIndex(({ id }) => id === messageId)
    if (index < 0) throw Error('There is no message ' + (messageId == null ? 'to answer' : '"' + messageId + '"'))
    this.#setMessages(this.#messages.slice(0, this.#messages[index]!.role === 'assistant' ? index : index + 1))
    await this.#request('regenerate-message', messageId, options)
  }
  /** Goes on with an answer that is still running on the server. */
  resumeStream = (options: ChatRequestOptions = {}): Promise<void> => this.#request('resume-stream', undefined, options)
  /** The same, only when the network cut the answer. */
  resumeIfCut = async (still: () => boolean = () => true): Promise<void> => {
    const running = this.#running
    if (!this.#cut && running) {
      await running.done
      if (this.#cut !== running.state) return
    }
    if (this.#cut && still()) await this.resumeStream()
  }
  clearError = (): void => {
    if (this.#status === 'error') this.#setStatus('ready')
  }
  stop = async (): Promise<void> => {
    this.#stopping++
    this.#era++
    this.#approvalWaits = undefined
    try {
      const running = [this.#resuming, this.#running]
      for (const abort of this.#reading) abort.abort()
      for (const request of running) request?.abort.abort()
      await Promise.all(running.map((request) => request?.done))
      this.#paused = true
    } finally {
      this.#stopping--
    }
  }
  dispose = async (): Promise<void> => {
    await this.stop()
    this.options.transport?.close?.()
  }
  removeQueuedMessage = (id: string): void => {
    this.#queueOptions.delete(id)
    this.#setQueue(this.#queue.filter((message) => message.id !== id))
  }
  /** Stops the answer and sends this message before the others. */
  sendQueuedMessageNow = async (id: string): Promise<void> => {
    const message = this.#queue.find((queued) => queued.id === id)
    if (!message) return
    this.#setQueue([message, ...this.#queue.filter((queued) => queued !== message)])
    const era = this.#era + 1
    await this.stop()
    if (era === this.#era) await this.#resumeQueue(true, this.#queueOptions.get(id))
  }

  /** Changes the parts in the conversation and in the answer that is arriving. */
  #change(found: (part: Any) => boolean, change: (part: Any) => Any): number {
    const index = this.#messages.findIndex((message) => message.parts.some(found))
    const next = <T extends AnyMessage>(message: T): T => ({ ...message, parts: message.parts.map((part) => (found(part) ? change(part) : part)) })
    if (this.#running) this.#running.state.message = next(this.#running.state.message)
    if (index >= 0) this.#put(index, next(this.#messages[index]!))
    return index
  }
  /** The result of a tool that ran in the browser. */
  addToolOutput = async <N extends ToolNameOf<M>>({ state, toolCallId, output, errorText, options }: ToolAnswer<M, N>): Promise<void> => {
    const index = this.#change(
      (part) => isToolUIPart(part) && (part as Any).toolCallId === toolCallId,
      ({ approval, output: _, errorText: __, ...part }) => ({ ...part, ...(approval?.approved === true && { approval }), ...(state === 'output-error' ? { state, errorText } : { state: 'output-available', output }) }),
    )
    await this.#goOn(index, (id) => this.#request('submit-message', id, options))
  }
  addToolResult = this.addToolOutput
  /** The answer of the visitor to a tool that asked for approval. */
  addToolApprovalResponse = async ({ id, approved, reason, options }: { id: string; approved: boolean; reason?: string | undefined; options?: ChatRequestOptions | undefined }): Promise<void> => {
    const index = this.#change(
      (part) => isToolUIPart(part) && (part as Any).state === 'approval-requested' && (part as Any).approval.id === id,
      (part) => ({ ...part, state: 'approval-responded', approval: { ...part.approval, approved, ...(reason !== undefined && { reason }) } }),
    )
    if (index >= 0) this.#approved = this.#messages[index]!.id
    await this.#goOn(index, (message) => this.#sendApproval(message, options))
  }
  /** After an answer of the visitor: sends it alone when the project says so. Nobody waits for the model here. */
  async #goOn(index: number, send: (id: string) => Promise<void>) {
    const era = this.#era
    const free = () => this.#status !== 'streaming' && this.#status !== 'submitted'
    const id = this.#messages[index]?.id
    if (id != null && free() && this.options.sendAutomaticallyWhen && !this.#stopping && (await this.#shouldSend(id)) && era === this.#era && !this.#stopping && free()) void send(id)
    else void this.#settleQueue(false, era)
  }
  async #shouldSend(messageId = this.lastMessage?.id): Promise<boolean> {
    const { sendAutomaticallyWhen } = this.options
    const interrupted = () => [messageId, this.lastMessage?.id].some((id) => id != null && this.#interrupted.has(id))
    if (!sendAutomaticallyWhen || interrupted()) return false
    const era = this.#era
    this.#deciding.push(era)
    try {
      return (await sendAutomaticallyWhen({ messages: this.#messages })) && !interrupted()
    } finally {
      this.#deciding.splice(this.#deciding.indexOf(era), 1)
    }
  }
  async #sendApproval(messageId: string | undefined, options: ChatRequestOptions | undefined) {
    this.#approvalWaits = undefined
    const answers = messageId != null && messageId === this.#approved
    if (answers) this.#approved = undefined
    await this.#request('submit-message', messageId, options)
    // The route did not receive it, so the next try sends it again.
    if (answers && this.#status === 'error') this.#approved ??= messageId
  }

  async #resumeQueue(now: boolean, options: ChatRequestOptions | undefined) {
    this.#paused = false
    if (this.#hasUnsentApproval()) {
      if (!this.#busy) return this.sendMessage(undefined, options)
      this.#approvalWaits = { options }
    }
    await this.#settleQueue(now)
  }
  /** The conversation changes before what waits in the queue, so the queue ends. */
  async #leaveQueue() {
    if (!(this.options.queue ?? this.options.experimental_queue)) return
    this.#queueOptions.clear()
    this.#setQueue([])
    this.#approvalWaits = undefined
    if (this.#busy) await this.stop()
  }
  async #settleQueue(now = false, era = this.#era): Promise<void> {
    if (this.#paused || this.#busy || this.#stopping || era !== this.#era) return
    const approval = this.#approvalWaits
    this.#approvalWaits = undefined
    if (approval && this.#hasUnsentApproval()) return this.sendMessage(undefined, approval.options)
    const [message, ...rest] = this.#queue
    if (!message || (!now && this.#waitsForVisitor())) return
    const options = this.#queueOptions.get(message.id)
    this.#queueOptions.delete(message.id)
    this.#setQueue(rest)
    this.#put(-1, message)
    await this.#request('submit-message', undefined, options)
  }

  async #request(trigger: Trigger, messageId?: string, options: ChatRequestOptions = {}): Promise<void> {
    let finish: () => void = () => {}
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    try {
      await this.#answer(trigger, messageId, options, done)
    } finally {
      finish()
    }
  }
  async #answer(trigger: Trigger, messageId: string | undefined, { headers, body, metadata }: ChatRequestOptions, done: Promise<void>) {
    const transport = this.options.transport ?? new DefaultChatTransport<M>()
    const abort = new AbortController()
    const { signal } = abort
    const options = { headers, body, metadata }
    const resume = trigger === 'resume-stream'
    const resuming = resume ? { abort, done } : undefined
    if (resuming) {
      this.#resuming?.abort.abort()
      this.#resuming = resuming
    } else this.#cut = undefined
    const current = () => !resuming || this.#resuming === resuming
    const leave = () => {
      if (resuming && this.#resuming === resuming) this.#resuming = undefined
    }

    let stream: ReadableStream<UIMessageChunk> | null | undefined
    if (resume) {
      try {
        stream = await transport.reconnectToStream({ chatId: this.id, abortSignal: signal, ...options })
        if (!stream || signal.aborted || !current()) {
          stream?.cancel().catch(() => {})
          if (current()) {
            this.#setStatus('ready')
            this.#cut = undefined
          }
          return leave()
        }
      } catch (error) {
        if (signal.aborted || (error as Error).name === 'AbortError') {
          if (current()) {
            this.#setStatus('ready')
            this.#cut = undefined
          }
        } else if (current()) {
          if (error instanceof Error) this.options.onError?.(error)
          this.#setStatus('error', error as Error)
        }
        return leave()
      }
    }
    this.#setStatus('submitted')
    // Tools and approvals go on in the message that has them, even when it is not the last one.
    const last = this.#messages.length - 1
    const index = trigger === 'submit-message' && messageId != null ? this.#messages.findIndex(({ id }) => id === messageId) : last
    const from = this.#messages[index < 0 ? last : index]
    const continued = resume ? (toolsOf(from).some((part) => part.state === 'input-streaming' || (part.state === 'input-available' && part.providerExecuted) || part.state === 'approval-responded') ? from : undefined) : trigger === 'regenerate-message' ? undefined : from
    const earlier = index >= 0 && index < last && from?.role === 'assistant' ? from.id : undefined

    let [aborted, disconnect, failed] = [false, false, false]
    signal.addEventListener('abort', () => {
      aborted = true
    })
    const running: Running = { state: resume && this.#cut ? this.#cut : assemblyOf(continued, this.#newId()), abort, done }
    const { state } = running
    this.#running?.abort.abort()
    this.#running = running
    const ready = () => {
      if (!current() || this.#running !== running) return
      this.#setStatus('ready')
      if (this.#cut === state) this.#cut = undefined
    }
    try {
      stream ??= await transport.sendMessages({ chatId: this.id, messages: this.#messages, abortSignal: signal, trigger: trigger as 'submit-message', messageId, ...options })
      let first = true
      const hooks = {
        write: (waiting?: boolean) => {
          if (signal.aborted) return
          if (!waiting) this.#setStatus('streaming')
          const message = state.message as M
          const at = lastIndex(this.#messages, ({ id }) => id === message.id)
          this.#put(at < 0 && earlier != null ? lastIndex(this.#messages, ({ id }) => id === earlier) : at, message)
        },
        onToolCall: this.options.onToolCall && ((event: Any) => this.options.onToolCall?.(event)),
        onData: (part: Any) => this.options.onData?.(part),
        metadataSchema: this.options.messageMetadataSchema,
        dataSchemas: this.options.dataPartSchemas,
        restart: (chunk: UIMessageChunk) => {
          const replay = resume && first && !!transport.resumeStreamIsReplay
          first = false
          return replay || (resume && chunk.messageId != null && chunk.messageId !== state.message.id)
        },
      }
      const reader = stream.getReader()
      const cancel = () => void reader.cancel().catch(() => {})
      if (aborted) cancel()
      else signal.addEventListener('abort', cancel, { once: true })
      try {
        for (;;) {
          const { done: over, value } = await reader.read()
          if (over || aborted) break
          await assemble(state, value, hooks)
        }
      } catch (error) {
        cancel()
        throw error
      } finally {
        signal.removeEventListener('abort', cancel)
      }
      ready()
    } catch (error) {
      if (aborted || (error as Error)?.name === 'AbortError') {
        aborted = true
        ready()
      } else if (current() && this.#running === running) {
        failed = true
        disconnect = disconnected(error)
        if (disconnect) this.#cut = state
        else if (this.#cut === state) this.#cut = undefined
        if (error instanceof Error) this.options.onError?.(error)
        this.#setStatus('error', error as Error)
      } else aborted = true
    } finally {
      const { message, finishReason } = state
      const interrupted = finishReason === 'interrupted'
      if (interrupted) this.#interrupted.add(message.id)
      else if (!aborted && !failed) this.#interrupted.delete(message.id)
      try {
        this.options.onFinish?.({ message: message as M, messages: this.#messages, isAbort: aborted, isDisconnect: disconnect, isError: failed, finishReason })
      } finally {
        if ((aborted || failed || interrupted) && this.#running === running) this.#paused = true
        if (this.#running === running) this.#running = undefined
        leave()
      }
    }
    if (aborted || failed || state.finishReason === 'interrupted') return
    const era = this.#era
    const stopping = this.#stopping
    if ((await this.#shouldSend()) && !stopping && era === this.#era && !this.#stopping) await this.#request('submit-message', this.lastMessage?.id, options)
    else await this.#settleQueue(false, era)
  }
}

// ---- resuming when the page comes back
const resumable = new WeakMap<object, { users: number; stop: () => void }>()
/** Goes on with the running answer now, and when the visitor comes back to a page whose network was cut. */
export function keepResuming<M extends AnyMessage>(chat: Chat<M>): () => void {
  let entry = resumable.get(chat)
  if (!entry) {
    let waiting = false
    const visible = () => document.visibilityState === 'visible'
    const look = () => {
      if (!visible() || waiting) return
      waiting = true
      const over = () => {
        waiting = false
      }
      chat.resumeIfCut(() => resumable.has(chat) && visible()).then(over, over)
    }
    document.addEventListener('visibilitychange', look)
    entry = { users: 0, stop: () => document.removeEventListener('visibilitychange', look) }
    resumable.set(chat, entry)
    if (chat.status !== 'submitted' && chat.status !== 'streaming') void chat.resumeStream()
  }
  const { stop } = entry
  entry.users++
  let left = false
  return () => {
    if (left || !entry) return
    left = true
    entry.users--
    if (entry.users) return
    stop()
    resumable.delete(chat)
  }
}

// ---- one text or one object, without a conversation
export interface CompletionRequestOptions<B extends object = object> {
  headers?: Record<string, string> | Headers | undefined
  body?: B | undefined
}
export interface UseCompletionOptions<B extends object = object> {
  /** The route that answers. Without it, /api/completion. */
  api?: string | undefined
  /** The components with the same id share the answer. */
  id?: string | undefined
  initialInput?: string | undefined
  initialCompletion?: string | undefined
  onFinish?: ((prompt: string, completion: string) => void) | undefined
  onError?: ((error: Error) => void) | undefined
  credentials?: RequestCredentials | undefined
  headers?: Record<string, string> | Headers | undefined
  body?: B | undefined
  /** 'text' for a route that answers in plain text. */
  streamProtocol?: 'data' | 'text' | undefined
  fetch?: typeof globalThis.fetch | undefined
  /** The shortest time between two changes on the screen. */
  throttle?: number | undefined
}
export interface Answer<T> {
  value: T
  error: Error | undefined
  loading: boolean
  /** The component that asked. */
  by?: object | undefined
}
/** An answer that arrives in parts and that many components can show. */
export class AnswerStore<T> {
  state: Answer<T>
  #listeners = new Set<() => void>()
  #abort: AbortController | undefined
  constructor(value: T) {
    this.state = { value, error: undefined, loading: false }
  }
  subscribe = (run: () => void): (() => void) => {
    this.#listeners.add(run)
    return () => void this.#listeners.delete(run)
  }
  set = (change: Partial<Answer<T>>): void => {
    this.state = { ...this.state, ...change }
    for (const run of [...this.#listeners]) run()
  }
  get active(): boolean {
    return this.#listeners.size > 0 || this.#abort !== undefined
  }
  stop = (): void => {
    this.#abort?.abort()
    this.#abort = undefined
    if (this.state.loading) this.set({ loading: false })
  }
  /** Runs a request. Another one, or stop(), leaves this one without effect. */
  async run<R>(empty: T, wait: number | undefined, job: (signal: AbortSignal, show: (value: T) => void) => Promise<R>, onError: ((error: Error) => void) | undefined, by?: object): Promise<R | null | undefined> {
    this.#abort?.abort()
    const abort = new AbortController()
    this.#abort = abort
    const mine = () => this.#abort === abort
    const put = (value: T) => {
      if (mine()) this.set({ value })
    }
    const slow = wait ? throttle(put, wait) : undefined
    this.set({ value: empty, error: undefined, loading: true, by })
    try {
      const result = await job(abort.signal, slow ?? put)
      slow?.flush()
      return result
    } catch (error) {
      slow?.flush()
      if ((error as Error)?.name === 'AbortError') return null
      if (mine() && error instanceof Error) onError?.(error)
      if (mine()) this.set({ error: error instanceof Error ? error : Error(String(error)) })
      return undefined
    } finally {
      if (mine()) {
        this.#abort = undefined
        this.set({ loading: false })
      }
    }
  }
}
const slot = Symbol.for('tessurix.answers')
const maxAnswerStores = 200
/** The answer of an id, one for the whole page. On the server each component has its own. */
export function answerStore<T>(name: string | undefined, value: T): AnswerStore<T> {
  if (name === undefined || typeof document === 'undefined') return new AnswerStore(value)
  const place = globalThis as { [slot]?: Map<string, AnswerStore<Any>> }
  const map = (place[slot] ??= new Map())
  const existing = map.get(name)
  if (existing) {
    map.delete(name)
    map.set(name, existing)
    return existing
  }
  const store = new AnswerStore(value)
  map.set(name, store)
  if (map.size > maxAnswerStores) {
    for (const [key, candidate] of map) {
      if (map.size <= maxAnswerStores) break
      if (key !== name && !candidate.active) map.delete(key)
    }
  }
  return store
}
const post = async (api: string, body: unknown, { fetch: own = fetch, headers, credentials, signal }: { fetch?: typeof globalThis.fetch | undefined; headers: Record<string, string>; credentials: RequestCredentials | undefined; signal: AbortSignal }) =>
  answerOf(await own(api, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers }, signal, ...(credentials && { credentials }) }))
export function complete(store: AnswerStore<string>, prompt: string, { api = '/api/completion', credentials, headers, body, streamProtocol = 'data', fetch, onFinish, onError, throttle: wait }: UseCompletionOptions<Any>, more: CompletionRequestOptions = {}, by?: object): Promise<string | null | undefined> {
  return store.run(
    '',
    wait,
    async (signal, show) => {
      const stream = await post(api, { prompt, ...body, ...more.body }, { fetch, credentials, signal, headers: { ...headersOf(headers), ...headersOf(more.headers) } })
      let text = ''
      const add = (piece: string) => {
        text += piece
        show(text)
      }
      if (streamProtocol === 'text') for await (const piece of readText(stream)) add(piece)
      else
        for await (const chunk of readChunks(stream)) {
          if (chunk.type === 'text-delta') add(chunk.delta)
          else if (chunk.type === 'error') throw Error(chunk.errorText)
        }
      if (signal.aborted) return null
      onFinish?.(prompt, text)
      return text
    },
    onError,
    by,
  )
}
export interface UseObjectOptions<S extends ChatSchema, R = SchemaOutput<S>> {
  /** The route that answers with the JSON of the object, in parts. */
  api: string
  schema: S
  id?: string | undefined
  initialValue?: DeepPartial<R> | undefined
  fetch?: typeof globalThis.fetch | undefined
  onFinish?: ((event: { object: R | undefined; error: Error | undefined }) => Promise<void> | void) | undefined
  onError?: ((error: Error) => void) | undefined
  headers?: Given<Record<string, string> | Headers | undefined> | undefined
  credentials?: RequestCredentials | undefined
}
export function requestObject<R>(store: AnswerStore<DeepPartial<R> | undefined>, input: unknown, { api, schema, fetch, onFinish, onError, headers, credentials }: UseObjectOptions<ChatSchema, R>): Promise<void | null> {
  return store.run(
    undefined,
    undefined,
    async (signal, show) => {
      const stream = await post(api, input, { fetch, credentials, signal, headers: headersOf(await valueOf(headers)) })
      let [text, value, before]: [string, Any, string | undefined] = ['', undefined, undefined]
      for await (const piece of readText(stream)) {
        text += piece
        const next = partialJson(text)
        const written = JSON.stringify(next)
        if (written === before) continue
        ;[value, before] = [next, written]
        show(value)
      }
      if (signal.aborted) return null
      const { value: object, error } = onFinish ? await checkSchema(schema, value) : {}
      if (signal.aborted) return null
      await onFinish?.({ object, error })
    },
    onError,
  )
}

// ---- in signals
export interface PartRow<M extends AnyMessage = UIMessage> {
  key: string
  type: PartOf<M>['type']
  part: Readable<PartOf<M>>
  /** The text of a text or of a reasoning. */
  text: Readable<string>
}
export interface MessageRow<M extends AnyMessage = UIMessage> {
  id: string
  role: M['role']
  message: Readable<M>
  /** All of the text of the message. */
  text: Readable<string>
  parts: Readable<PartRow<M>[]>
}
export interface ChatOptions<M extends AnyMessage> extends ChatInit<M>, HttpChatTransportInitOptions<M> {
  /** A conversation that goes on when this component leaves the page. */
  chat?: Chat<M> | undefined
  /** Looks for an answer that is still running on the server. */
  resume?: boolean | undefined
  /** The shortest time between two changes on the screen. */
  throttle?: number | undefined
}
export interface ChatView<M extends AnyMessage> extends Pick<Chat<M>, 'sendMessage' | 'regenerate' | 'stop' | 'resumeStream' | 'addToolOutput' | 'addToolApprovalResponse' | 'clearError' | 'removeQueuedMessage' | 'sendQueuedMessageNow'> {
  readonly id: string
  messages: Readable<M[]>
  /** The messages for a `List`. A row stays the same while its text arrives. */
  rows: Readable<MessageRow<M>[]>
  status: Readable<ChatStatus>
  /** There is an answer on its way. */
  busy: Readable<boolean>
  error: Readable<Error | undefined>
  queued: Readable<M[]>
  /** What the visitor is writing. */
  input: Signal<string>
  /** Sends `input`. For the submit of a form. */
  submit: (event?: { preventDefault?: () => void }) => void
  setMessages: (messages: M[] | ((messages: M[]) => M[])) => void
}
const textOf = (part: Any): string => (part.type === 'text' || part.type === 'reasoning' ? part.text : '')
const messageText = (message: AnyMessage) => message.parts.map((part) => (part.type === 'text' ? textOf(part) : '')).join('')
/** Keeps a row by key, so that only what changes is drawn. */
function keepRows<T, R>(keyOf: (item: T, index: number) => string, make: (item: T, key: string) => { row: R; update: (item: T) => void }) {
  let rows = new Map<string, { row: R; update: (item: T) => void; item: T }>()
  let list: R[] = []
  return (items: readonly T[]): R[] => {
    const next: typeof rows = new Map()
    items.forEach((item, index) => {
      const key = keyOf(item, index)
      const found = rows.get(key) ?? { ...make(item, key), item }
      if (found.item !== item) {
        found.item = item
        found.update(item)
      }
      next.set(key, found)
    })
    rows = next
    const made = Array.from(next.values(), ({ row }) => row)
    if (made.length !== list.length || made.some((row, index) => row !== list[index])) list = made
    return list
  }
}
const partRows = <M extends AnyMessage>() =>
  keepRows<PartOf<M>, PartRow<M>>(
    (part, index) => index + ' ' + part.type,
    (first, key) => {
      const part = signal(first)
      const text = signal(textOf(first))
      return {
        row: { key, type: first.type, part, text },
        update: (next) => {
          part.set(next)
          text.set(textOf(next))
        },
      }
    },
  )
const messageRows = <M extends AnyMessage>() =>
  keepRows<M, MessageRow<M>>(
    ({ id }) => id,
    (first) => {
      const rowsOf = partRows<M>()
      const message = signal(first)
      const text = signal(messageText(first))
      const parts = signal(rowsOf(first.parts))
      return {
        row: { id: first.id, role: first.role, message, text, parts },
        update: (next) => {
          message.set(next)
          text.set(messageText(next))
          parts.set(rowsOf(next.parts))
        },
      }
    },
  )
/** A conversation: const chat = useChat({ api: '/api/chat' }), a `List` of `chat.rows` and a form with `chat.submit`. */
export function useChat<M extends AnyMessage = UIMessage>({ chat: given, resume, throttle: wait, api, headers, body, credentials, fetch, prepareSendMessagesRequest, prepareReconnectToStreamRequest, ...options }: ChatOptions<M> = {}): ChatView<M> {
  const chat = given ?? new Chat<M>({ ...options, transport: options.transport ?? new DefaultChatTransport<M>({ api, headers, body, credentials, fetch, prepareSendMessagesRequest, prepareReconnectToStreamRequest }) })
  const rowsOf = messageRows<M>()
  const messages = signal(chat.messages)
  const rows = signal(rowsOf(chat.messages))
  const status = signal(chat.status)
  const busy = signal(false)
  const error = signal(chat.error)
  const queued = signal(chat.queuedMessages)
  const input = signal('')
  const show = () => {
    messages.set(chat.messages)
    rows.set(rowsOf(chat.messages))
  }
  effect(() => {
    const read = () => {
      status.set(chat.status)
      busy.set(chat.status === 'submitted' || chat.status === 'streaming')
    }
    show()
    read()
    const later = wait ? throttle(show, wait) : show
    const leave = [chat.on('messages', later), chat.on('status', read), chat.on('error', () => error.set(chat.error)), chat.on('queue', () => queued.set(chat.queuedMessages)), resume ? keepResuming(chat) : () => {}]
    return () => {
      for (const stop of leave) stop()
      if (!given) void chat.stop()
    }
  })
  return {
    get id() {
      return chat.id
    },
    messages,
    rows,
    status,
    busy,
    error,
    queued,
    input,
    submit: (event) => {
      event?.preventDefault?.()
      const text = input.get().trim()
      if (!text || (busy.get() && !(options.queue ?? chat.options.queue))) return
      input.set('')
      void chat.sendMessage({ text } as OutgoingMessage<M>)
    },
    setMessages: (next) => {
      chat.messages = typeof next === 'function' ? next(chat.messages) : next
    },
    sendMessage: chat.sendMessage,
    regenerate: chat.regenerate,
    stop: chat.stop,
    resumeStream: chat.resumeStream,
    addToolOutput: chat.addToolOutput,
    addToolApprovalResponse: chat.addToolApprovalResponse,
    clearError: chat.clearError,
    removeQueuedMessage: chat.removeQueuedMessage,
    sendQueuedMessageNow: chat.sendQueuedMessageNow,
  }
}
function followed<T, R>(store: AnswerStore<T>, more: (state: { value: Readable<T>; error: Readable<Error | undefined>; busy: Readable<boolean> }) => R, shared: boolean): R {
  const value = signal(store.state.value)
  const error = signal(store.state.error)
  const busy = signal(store.state.loading)
  effect(() => {
    const read = () => {
      value.set(store.state.value)
      error.set(store.state.error)
      busy.set(store.state.loading)
    }
    read()
    const leave = store.subscribe(read)
    return () => {
      leave()
      if (!shared) store.stop()
    }
  })
  return more({ value, error, busy })
}
/** One text of the model for one question: const texto = useCompletion({ api: '/api/resumo' }). */
export function useCompletion<B extends object = object>(options: UseCompletionOptions<B> = {}) {
  const store = answerStore(options.id === undefined ? undefined : 'text ' + options.id, options.initialCompletion ?? '')
  const input = signal(options.initialInput ?? '')
  const ask = (prompt: string, more?: CompletionRequestOptions<B>) => complete(store, prompt, options, more)
  return followed(
    store,
    ({ value: completion, error, busy }) => ({
      completion,
      error,
      busy,
      input,
      complete: ask,
      stop: store.stop,
      setCompletion: (value: string) => store.set({ value }),
      submit: (event?: { preventDefault?: () => void }) => {
        event?.preventDefault?.()
        const prompt = input.get()
        if (!prompt) return
        input.set('')
        void ask(prompt)
      },
    }),
    options.id !== undefined,
  )
}
/** An object of the model that fills itself: const receita = useObject({ api: '/api/receita', schema }). */
export function useObject<S extends ChatSchema, R = SchemaOutput<S>, I = Any>(options: UseObjectOptions<S, R>) {
  const store = answerStore<DeepPartial<R> | undefined>(options.id === undefined ? undefined : 'object ' + options.id, options.initialValue)
  return followed(
    store,
    ({ value: object, error, busy }) => ({
      object,
      error,
      busy,
      submit: (input: I): void => void requestObject<R>(store, input, options),
      stop: store.stop,
      clear: () => {
        store.stop()
        store.set({ value: undefined, error: undefined })
      },
    }),
    options.id !== undefined,
  )
}

// ---- the route
export interface ChatWriter {
  /** Stops when the visitor leaves or presses stop. Give it to the model. */
  readonly signal: AbortSignal
  /** Adds to the text of the answer. */
  text: (piece: string) => void
  /** Adds to the reasoning that comes before the answer. */
  reasoning: (piece: string) => void
  /** Shows a tool, runs it and returns its result. */
  tool: <I, O>(name: string, input: I, run: (input: I) => O | Promise<O>) => Promise<O>
  /** Data of the project, read by `onData` and as a part `data-<name>`. The same id replaces the one before. */
  data: (name: string, value: unknown, options?: { id?: string; transient?: boolean }) => void
  /** Joins to the metadata of the message. */
  metadata: (value: object) => void
  /** Any piece of the protocol. */
  write: (chunk: UIMessageChunk) => void
  /** Sends another stream inside this one: texts, or pieces such as the ones of `toUIMessageStream` of the `ai` package. */
  merge: (stream: AsyncIterable<string | UIMessageChunk> | ReadableStream<string | UIMessageChunk>) => Promise<void>
}
export interface ChatResponseOptions<M extends AnyMessage = UIMessage> {
  /** The messages that the route received, for `onFinish`. */
  messages?: M[] | undefined
  generateId?: (() => string) | undefined
  /** Runs at the end, also when the visitor leaves: the place to save the conversation. */
  onFinish?: ((event: { message: M; messages: M[]; isAborted: boolean }) => unknown) | undefined
  /** The text that the visitor sees for an error. The error itself stays on the server. */
  onError?: ((error: unknown) => string) | undefined
  headers?: HeadersInit | undefined
  status?: number | undefined
}
async function* itemsOf<T>(stream: AsyncIterable<T> | ReadableStream<T>): AsyncGenerator<T, void, undefined> {
  if (Symbol.asyncIterator in stream) return yield* stream as AsyncIterable<T>
  const reader = (stream as ReadableStream<T>).getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    yield value
  }
}
/** The answer of a route: export const POST = async (request) => chatResponse(async (chat) => { chat.text('Olá') }). */
export function chatResponse<M extends AnyMessage = UIMessage>(run: (chat: ChatWriter) => unknown, { messages = [], generateId: newId = generateId, onFinish, onError = () => 'An error occurred.', headers, status }: ChatResponseOptions<M> = {}): Response {
  const abort = new AbortController()
  const encoder = new TextEncoder()
  const last = messages.at(-1)
  const state = assemblyOf(last, newId())
  let work = Promise.resolve()
  let send: (text: string) => void = () => {}
  let open: { kind: 'text' | 'reasoning'; id: string } | undefined
  const put = (chunk: UIMessageChunk) => {
    if (abort.signal.aborted) return
    send('data: ' + JSON.stringify(chunk) + '\n\n')
    // Builds the same message as the browser, for onFinish.
    if (onFinish && chunk.type !== 'error') work = work.then(() => assemble(state, chunk, { write: () => {} })).catch(() => {})
  }
  const close = () => {
    if (open) put({ type: open.kind + '-end', id: open.id })
    open = undefined
  }
  // A step is one call of the model with its tools. What comes after a result is another step, and so
  // lastAssistantMessageIsCompleteWithToolCalls does not send an answer again.
  let step: 'open' | 'answered' | undefined
  const enter = (kind: string) => {
    if (kind === 'start-step') step = 'open'
    else if (kind === 'finish-step') step = undefined
    else if (!step || (step === 'answered' && /^(text|reasoning)-start$/.test(kind))) {
      if (step) put({ type: 'finish-step' })
      put({ type: 'start-step' })
      step = 'open'
    }
  }
  const write = (chunk: UIMessageChunk) => {
    close()
    if (!/^(data-|message-metadata|start$|finish$|abort|error)/.test(chunk.type)) enter(chunk.type)
    put(chunk)
  }
  const add = (kind: 'text' | 'reasoning') => (delta: string) => {
    if (!delta) return
    if (open?.kind !== kind) {
      close()
      enter(kind + '-start')
      open = { kind, id: newId() }
      put({ type: kind + '-start', id: open.id })
    }
    put({ type: kind + '-delta', id: open.id, delta })
  }
  const text = add('text')
  const errorText = (error: unknown) => onError(error)
  const chat: ChatWriter = {
    signal: abort.signal,
    text,
    reasoning: add('reasoning'),
    write,
    metadata: (messageMetadata) => put({ type: 'message-metadata', messageMetadata }),
    data: (name, data, { id, transient } = {}) => (transient ? put : write)({ type: 'data-' + name, data, ...(id !== undefined && { id }), ...(transient && { transient }) }),
    tool: async (toolName, input, call) => {
      const toolCallId = newId()
      write({ type: 'tool-input-available', toolCallId, toolName, input })
      try {
        const output = await call(input)
        write({ type: 'tool-output-available', toolCallId, output: output ?? null })
        return output
      } catch (error) {
        write({ type: 'tool-output-error', toolCallId, errorText: errorText(error) })
        throw error
      } finally {
        step = 'answered'
      }
    },
    merge: async (stream) => {
      for await (const piece of itemsOf(stream)) {
        if (abort.signal.aborted) return
        if (typeof piece === 'string') text(piece)
        // The message is already open, and it ends with this answer.
        else if (piece.type === 'start' || piece.type === 'finish') {
          if (piece.messageMetadata != null) chat.metadata(piece.messageMetadata)
        } else write(piece)
      }
    },
  }
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      send = (line) => controller.enqueue(encoder.encode(line))
      put({ type: 'start', messageId: state.message.id })
      try {
        await run(chat)
      } catch (error) {
        close()
        put({ type: 'error', errorText: errorText(error) })
      }
      close()
      if (step) put({ type: 'finish-step' })
      put({ type: 'finish' })
      if (!abort.signal.aborted) {
        send('data: [DONE]\n\n')
        controller.close()
      }
      await work
      const message = state.message as M
      await onFinish?.({ message, messages: last?.role === 'assistant' ? [...messages.slice(0, -1), message] : [...messages, message], isAborted: abort.signal.aborted })
    },
    cancel: () => abort.abort(),
  })
  const sent = new Headers(headers)
  for (const [name, value] of [
    ['content-type', 'text/event-stream'],
    ['cache-control', 'no-cache'],
    ['x-vercel-ai-ui-message-stream', 'v1'],
    ['x-accel-buffering', 'no'],
  ] as const)
    if (!sent.has(name)) sent.set(name, value)
  return new Response(stream, { headers: sent, ...(status && { status }) })
}
