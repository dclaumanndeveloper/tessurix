// The messages of a chat and the protocol that brings them, one part at a time. Shared by the browser and by the route that answers.

// biome-ignore lint/suspicious/noExplicitAny: tools and data have values of many types
type Any = any
export type JsonObject = Record<string, Any>
type ValueOf<T> = T[keyof T]
export type DeepPartial<T> = T extends readonly (infer I)[] ? DeepPartial<I>[] : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T

export type UIDataTypes = Record<string, unknown>
export interface UITool {
  input: unknown
  output: unknown
}
export type UITools = Record<string, UITool>
interface FromModel {
  providerMetadata?: JsonObject | undefined
}
export interface TextUIPart extends FromModel {
  type: 'text'
  text: string
  state?: 'streaming' | 'done' | undefined
  citations?: Any[] | undefined
}
export interface ReasoningUIPart extends FromModel {
  type: 'reasoning'
  id?: string | undefined
  text: string
  state?: 'streaming' | 'done' | undefined
}
export interface CustomContentUIPart extends FromModel {
  type: 'custom'
  kind: `${string}.${string}`
}
export interface SourceUrlUIPart extends FromModel {
  type: 'source-url'
  sourceId: string
  url: string
  title?: string | undefined
}
export interface SourceDocumentUIPart extends FromModel {
  type: 'source-document'
  sourceId: string
  mediaType: string
  title: string
  filename?: string | undefined
}
export interface FileUIPart extends FromModel {
  type: 'file'
  mediaType: string
  filename?: string | undefined
  url: string
  providerReference?: Any
}
export interface ReasoningFileUIPart extends FromModel {
  type: 'reasoning-file'
  mediaType: string
  url: string
}
export interface SteeringMessageUIPart {
  type: 'steering-message'
  id: string
  parts: (TextUIPart | FileUIPart)[]
}
export interface StepStartUIPart {
  type: 'step-start'
  runningToolResults?: Any[] | undefined
  lateToolCallIds?: string[] | undefined
}
export type DataUIPart<D extends UIDataTypes> = ValueOf<{ [N in keyof D & string]: { type: `data-${N}`; id?: string | undefined; data: D[N] } }>
interface Approval {
  id: string
  approved?: boolean | undefined
  reason?: string | undefined
  requestReason?: string | undefined
  descriptor?: unknown
  isAutomatic?: boolean | undefined
  signature?: string | undefined
  inputSchemaInput?: unknown
}
type Call<S extends string, T> = { state: S; callProviderMetadata?: JsonObject | undefined } & T
type NoResult = { output?: never; errorText?: never }
type Ended = { resultProviderMetadata?: JsonObject | undefined; approval?: (Approval & { approved: true }) | undefined }
/** Where a call to a tool is, from the first letters of its input to its result. */
export type ToolProgress<I, O> =
  | Call<'input-streaming', NoResult & { input?: DeepPartial<I> | undefined; rawInput?: string | undefined; inputEncoding?: 'json' | 'text' | undefined; approval?: never }>
  | Call<'input-available', NoResult & { input: I; approval?: never }>
  | Call<'approval-requested', NoResult & { input: I; approval: Approval & { approved?: never; reason?: never } }>
  | Call<'approval-responded', NoResult & { input: I; approval: Approval & { approved: boolean } }>
  | Call<'output-available', Ended & { input: I; output: O; errorText?: never; preliminary?: boolean | undefined }>
  | Call<'output-error', Ended & { input: I | undefined; rawInput?: unknown; output?: never; errorText: string }>
  | Call<'output-denied', NoResult & { input: I; approval: Approval & { approved: false } }>
interface ToolCallInfo {
  toolCallId: string
  title?: string | undefined
  toolMetadata?: JsonObject | undefined
  providerExecuted?: boolean | undefined
}
export type UIToolInvocation<T extends UITool> = ToolCallInfo & ToolProgress<T['input'], T['output']>
export type ToolUIPart<T extends UITools = UITools> = ValueOf<{ [N in keyof T & string]: { type: `tool-${N}` } & UIToolInvocation<T[N]> }>
export type DynamicToolUIPart = { type: 'dynamic-tool'; toolName: string; dynamic?: false } & ToolCallInfo & ToolProgress<unknown, unknown>
export type ToolOutputErrorUIPart<T extends UITools = UITools> = Extract<ToolUIPart<T> | DynamicToolUIPart, { state: 'output-error' }>
export type UIMessagePart<D extends UIDataTypes = UIDataTypes, T extends UITools = UITools> =
  | TextUIPart
  | CustomContentUIPart
  | ReasoningUIPart
  | ToolUIPart<T>
  | DynamicToolUIPart
  | SourceUrlUIPart
  | SourceDocumentUIPart
  | FileUIPart
  | ReasoningFileUIPart
  | DataUIPart<D>
  | SteeringMessageUIPart
  | StepStartUIPart
/** A message of the chat. The types say what goes with it: UIMessage<Metadata, Data, Tools>. */
export interface UIMessage<M = unknown, D extends UIDataTypes = UIDataTypes, T extends UITools = UITools> {
  id: string
  role: 'system' | 'user' | 'assistant'
  metadata?: M
  parts: UIMessagePart<D, T>[]
}
/** What every message has. The ones of the `ai` package fit too. */
export interface AnyMessage {
  id: string
  role: 'system' | 'user' | 'assistant'
  metadata?: unknown
  parts: { type: string }[]
}
export type PartOf<M extends AnyMessage> = M['parts'][number]
export type MetadataOf<M extends AnyMessage> = M['metadata']
type InputOf<P> = P extends { state: 'input-available'; input: infer I } ? I : never
type OutputOf<P> = P extends { state: 'output-available'; output: infer O } ? O : never
type Named<P, N extends string> = P extends { type: `tool-${infer X}` } ? (N extends X ? P : never) : never
export type ToolNameOf<M extends AnyMessage> = PartOf<M> extends infer P ? (P extends { type: `tool-${infer N}` } ? N : never) : never
export type ToolInputOf<M extends AnyMessage, N extends string> = InputOf<Named<PartOf<M>, N>>
export type ToolOutputOf<M extends AnyMessage, N extends string> = OutputOf<Named<PartOf<M>, N>>
export type DataPartOf<M extends AnyMessage> = Extract<PartOf<M>, { type: `data-${string}` }>
export type ToolCallOf<M extends AnyMessage> = ValueOf<{ [N in ToolNameOf<M>]: { toolCallId: string; toolName: N; input: ToolInputOf<M, N>; dynamic?: false } }> | { toolCallId: string; toolName: string; input: unknown; dynamic: true }

type Typed = { type: string }
type WithType<P, T extends string> = Extract<P, { type: T }>
const typed =
  <T extends string>(type: T) =>
  <P extends Typed>(part: P): part is WithType<P, T> =>
    part.type === type
export const isTextUIPart = /* @__PURE__ */ typed('text')
export const isReasoningUIPart = /* @__PURE__ */ typed('reasoning')
export const isFileUIPart = /* @__PURE__ */ typed('file')
export const isReasoningFileUIPart = /* @__PURE__ */ typed('reasoning-file')
export const isCustomContentUIPart = /* @__PURE__ */ typed('custom')
export const isDynamicToolUIPart = /* @__PURE__ */ typed('dynamic-tool')
export const isDataUIPart = <P extends Typed>(part: P): part is WithType<P, `data-${string}`> => part.type.startsWith('data-')
export const isStaticToolUIPart = <P extends Typed>(part: P): part is WithType<P, `tool-${string}`> => part.type.startsWith('tool-')
export const isToolUIPart = <P extends Typed>(part: P): part is WithType<P, `tool-${string}` | 'dynamic-tool'> => part.type === 'dynamic-tool' || part.type.startsWith('tool-')
export const isToolOutputErrorUIPart = <P extends Typed>(part: P): part is Extract<P, { state: 'output-error' }> => isToolUIPart(part) && (part as Any).state === 'output-error'
export const getStaticToolName = (part: Typed): string => part.type.slice(5)
/** The name of the tool that a part calls. */
export const getToolName = (part: Typed): string => (part.type === 'dynamic-tool' ? (part as Any).toolName : getStaticToolName(part))

/** The place of the last item that matches, or -1. */
export function lastIndex<T>(items: readonly T[], matches: (item: T, index: number) => boolean): number {
  let index = items.length - 1
  while (index >= 0 && !matches(items[index]!, index)) index--
  return index
}
const lastStep = (message: AnyMessage | undefined): Any[] => {
  if (message?.role !== 'assistant') return []
  const start = message.parts.map((part) => part.type).lastIndexOf('step-start')
  return message.parts.slice(start + 1)
}
const ended = (part: Any) => (part.state === 'output-available' && part.preliminary !== true) || part.state === 'output-error'
/** For `sendAutomaticallyWhen`: every tool of the last step has its result, so the model can go on. */
export function lastAssistantMessageIsCompleteWithToolCalls({ messages }: { messages: readonly AnyMessage[] }): boolean {
  const step = lastStep(messages.at(-1))
  const mine = (part: Any) => isToolUIPart(part) && !(part as Any).providerExecuted
  const last = step.map(mine).lastIndexOf(true)
  return last >= 0 && step.filter(mine).every(ended) && !step.slice(last + 1).some((part) => part.type === 'text' && part.state !== 'done')
}
/** For `sendAutomaticallyWhen`: the visitor has answered every request for approval of the last step. */
export function lastAssistantMessageIsCompleteWithApprovalResponses({ messages }: { messages: readonly AnyMessage[] }): boolean {
  const tools = lastStep(messages.at(-1)).filter(isToolUIPart) as Any[]
  return tools.some((part) => part.state === 'approval-responded') && tools.every((part) => ended(part) || part.state === 'output-denied' || part.state === 'approval-responded')
}

// ---- JSON that has not arrived whole
const token = /[\s]*(?:([{}[\],:])|("(?:[^"\\]|\\[^u]|\\u[\da-fA-F]{4})*)("?)|(-?\d[\d.eE+-]*|-)|([a-z]+))/y
/** The value of the JSON so far: `{"nome": "An` is { nome: 'An' }. */
export function partialJson(text: string): Any {
  try {
    return JSON.parse(text)
  } catch {}
  // Up to `end` the text is valid once `close` ends what is open.
  let [end, close, tail, open, key] = [0, '', '', '', false]
  const valid = (at: number, more = '') => {
    ;[end, close, tail] = [at, open, more]
  }
  token.lastIndex = 0
  for (let found = token.exec(text); found; found = token.exec(text)) {
    const [, mark, string, quote, number, word] = found
    const at = token.lastIndex
    if (mark === '{' || mark === '[') {
      open = (mark === '{' ? '}' : ']') + open
      key = mark === '{'
      valid(at)
    } else if (mark === '}' || mark === ']') {
      open = open.slice(1)
      key = false
      valid(at)
    } else if (mark === ',') key = open[0] === '}'
    else if (mark === ':') key = false
    else if (string !== undefined) {
      if (key) {
        if (!quote) break
      } else valid(at, quote ? '' : '"')
      if (!quote) break
    } else if (number !== undefined) {
      const whole = number.replace(/[^\d]+$/, '')
      if (whole) valid(at - number.length + whole.length)
    } else {
      const full = ['true', 'false', 'null'].find((name) => name.startsWith(word!))
      if (!full) break
      valid(at, full.slice(word!.length))
    }
  }
  try {
    return JSON.parse(text.slice(0, end) + tail + close)
  } catch {
    return undefined
  }
}

// ---- schemas
/** A schema of Zod, Valibot, ArkType or `jsonSchema` of the `ai` package, or a function that returns it. */
export type ChatSchema = object
export type SchemaOutput<S> = S extends { '~standard': { types?: infer T } } ? (NonNullable<T> extends { output: infer O } ? O : unknown) : S extends { _type: infer O } ? O : S extends () => infer L ? SchemaOutput<L> : unknown
export async function checkSchema(schema: ChatSchema, value: unknown): Promise<{ value: Any; error?: undefined } | { value?: undefined; error: Error }> {
  const given = (typeof schema === 'function' && !('~standard' in schema) ? (schema as () => Any)() : schema) as Any
  if (given['~standard']) {
    const result = await given['~standard'].validate(value)
    return result.issues ? { error: Error(result.issues.map((issue: Any) => (issue.path?.length ? issue.path.map((part: Any) => part?.key ?? part).join('.') + ': ' : '') + issue.message).join('\n')) } : { value: result.value }
  }
  if (given.validate) {
    const result = await given.validate(value)
    return result.success ? { value: result.value } : { error: result.error }
  }
  return { value }
}

// ---- the parts as they arrive
/** One piece of an answer, as the `ai` package sends it. */
export type UIMessageChunk = { type: string; [more: string]: Any }
export interface Assembly {
  message: Omit<AnyMessage, 'parts'> & { parts: Any[] }
  /** Where each open text is among the parts. */
  texts: Map<string, number>
  thoughts: Map<string, number>
  inputs: Map<string, { text: string; info: Any }>
  finishReason?: string | undefined
}
const clean = <T extends object>(value: T): T => {
  for (const name in value) if (value[name] === undefined) delete value[name]
  return value
}
export function assemblyOf(last: AnyMessage | undefined, id: string): Assembly {
  const message = last?.role === 'assistant' ? last : { id, role: 'assistant' as const, parts: [] }
  const inputs: Assembly['inputs'] = new Map()
  for (const part of lastStep(message))
    if (isToolUIPart(part) && (part as Any).state === 'input-streaming') {
      const { rawInput = '', toolCallId, inputEncoding, title, toolMetadata, type } = part as Any
      inputs.set(toolCallId, { text: rawInput, info: { inputEncoding, title, toolMetadata, toolName: getToolName(part), dynamic: type === 'dynamic-tool' } })
    }
  return { message, texts: new Map(), thoughts: new Map(), inputs }
}
const isObject = (value: unknown): value is JsonObject => value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date) && !(value instanceof RegExp)
function merged(base: Any, more: Any): Any {
  if (!isObject(base) || !isObject(more)) return more
  const result = { ...base }
  for (const [name, value] of Object.entries(more)) if (value !== undefined && !/^(?:__proto__|constructor|prototype)$/.test(name)) result[name] = Object.hasOwn(base, name) ? merged(base[name], value) : value
  return result
}
export interface AssemblyHooks {
  /** The message changed. `waiting` when nothing to show arrived. */
  write: (waiting?: boolean) => void
  onToolCall?: ((event: { toolCall: Any }) => unknown) | undefined
  onData?: ((part: Any) => void) | undefined
  metadataSchema?: ChatSchema | undefined
  dataSchemas?: Record<string, ChatSchema> | undefined
  /** The answer starts a new message instead of going on with this one. */
  restart?: (chunk: UIMessageChunk) => boolean
}
const wrong = (chunk: UIMessageChunk, what: string): never => {
  throw Error('"' + chunk.type + '" arrived without ' + what)
}
/** Adds a piece to the message. The parts that do not change stay the same objects, so only the others are drawn again. */
export async function assemble(state: Assembly, chunk: UIMessageChunk, hooks: AssemblyHooks): Promise<void> {
  const { write } = hooks
  const { type } = chunk
  const parts = (): Any[] => state.message.parts
  const setParts = (next: Any[]) => {
    state.message = { ...state.message, parts: next }
  }
  const push = (part: Any) => {
    setParts([...parts(), clean(part)])
    return parts().length - 1
  }
  const put = (index: number, part: Any) => setParts(parts().map((old, at) => (at === index ? clean(part) : old)))
  const stepAt = () => parts().map((part) => part.type).lastIndexOf('step-start')
  const setMetadata = async (more: Any) => {
    if (more === undefined || more === null) return
    const metadata = merged(state.message.metadata, more)
    if (hooks.metadataSchema) {
      const { error } = await checkSchema(hooks.metadataSchema, metadata)
      if (error) throw error
    }
    state.message = { ...state.message, metadata }
  }
  const { providerMetadata } = chunk

  // Text and reasoning
  const [, kind, moment] = /^(text|reasoning)-(start|delta|end)$/.exec(type) ?? []
  if (kind) {
    const active = kind === 'text' ? state.texts : state.thoughts
    if (moment === 'start') active.set(chunk.id, push({ type: kind, id: kind === 'text' ? undefined : chunk.id, text: '', providerMetadata, state: 'streaming' }))
    else {
      const index = active.get(chunk.id) ?? wrong(chunk, '"' + kind + '-start" for "' + chunk.id + '"')
      const part = parts()[index]
      put(index, { ...part, text: part.text + (chunk.delta ?? ''), providerMetadata: providerMetadata ?? part.providerMetadata, ...(moment === 'end' && { state: 'done', citations: chunk.citations ?? part.citations }) })
      if (moment === 'end') active.delete(chunk.id)
    }
    return write()
  }

  const isCall = (part: Any, id: string): boolean => part.toolCallId === id && isToolUIPart(part)
  /** A call of this step or, for a tool that took longer, of the ones before. */
  const callAt = (id: string) => {
    const step = stepAt()
    const now = parts().findIndex((part, index) => index > step && isCall(part, id))
    return now >= 0 ? now : lastIndex(parts(), (part) => isCall(part, id))
  }
  /** Writes how far a tool went, in its part or in a new one. */
  const setTool = (info: Any, next: Any, index = -1) => {
    const dynamic = !!info.dynamic
    const { toolCallId, toolName, title, toolMetadata, providerExecuted } = info
    const given = info.providerMetadata ?? undefined
    const [meta, other] = /^output-/.test(next.state) ? ['resultProviderMetadata', 'callProviderMetadata'] : ['callProviderMetadata', 'resultProviderMetadata']
    const at = index >= 0 ? index : parts().findIndex((part, place) => place > stepAt() && isCall(part, toolCallId) && (part.type === 'dynamic-tool') === dynamic)
    const old = parts()[at]
    const part = {
      ...(old?.approval && { approval: old.approval }),
      type: dynamic ? 'dynamic-tool' : 'tool-' + toolName,
      toolName: dynamic ? toolName : undefined,
      toolCallId,
      title: title ?? old?.title,
      toolMetadata: toolMetadata ?? old?.toolMetadata,
      providerExecuted: providerExecuted ?? old?.providerExecuted,
      [meta!]: given ?? old?.[meta!],
      [other!]: old?.[other!],
      ...next,
    }
    if (old) put(at, part)
    else push(part)
  }
  switch (type) {
    case 'tool-input-start': {
      const { toolCallId, toolName, inputEncoding, dynamic, title, toolMetadata } = chunk
      state.inputs.set(toolCallId, { text: '', info: { toolName, inputEncoding, dynamic, title, toolMetadata } })
      setTool(chunk, { state: 'input-streaming', inputEncoding })
      return write()
    }
    case 'tool-input-delta': {
      const input = state.inputs.get(chunk.toolCallId) ?? wrong(chunk, '"tool-input-start" for "' + chunk.toolCallId + '"')
      input.text += chunk.inputTextDelta
      const { inputEncoding } = input.info
      setTool({ ...input.info, toolCallId: chunk.toolCallId }, { state: 'input-streaming', inputEncoding, input: inputEncoding === 'text' ? input.text : partialJson(input.text), rawInput: input.text })
      return write()
    }
    case 'tool-input-available':
      setTool(chunk, { state: 'input-available', input: chunk.input })
      write()
      if (!chunk.providerExecuted) await hooks.onToolCall?.({ toolCall: chunk })
      return
    case 'tool-input-error': {
      const index = parts().findIndex((part, place) => place > stepAt() && isCall(part, chunk.toolCallId))
      const dynamic = index < 0 ? chunk.dynamic : parts()[index].type === 'dynamic-tool'
      setTool({ ...chunk, dynamic, title: undefined }, { state: 'output-error', input: chunk.input, errorText: chunk.errorText }, index)
      return write()
    }
    case 'tool-output-available':
    case 'tool-output-error': {
      const index = callAt(chunk.toolCallId)
      if (index < 0) wrong(chunk, 'a call "' + chunk.toolCallId + '"')
      const old = parts()[index]
      const dynamic = old.type === 'dynamic-tool'
      const result = type === 'tool-output-available' ? { state: 'output-available', output: chunk.output, preliminary: chunk.preliminary } : { state: 'output-error', errorText: chunk.errorText, rawInput: dynamic ? undefined : old.rawInput }
      setTool({ ...chunk, dynamic, toolName: getToolName(old) }, { ...result, input: old.input }, index)
      return write()
    }
    case 'tool-approval-request':
    case 'tool-output-denied': {
      const index = callAt(chunk.toolCallId)
      if (index < 0) wrong(chunk, 'a call "' + chunk.toolCallId + '"')
      const { approvalId: id, approvalDescriptor: descriptor, inputSchemaInput, reason: requestReason, isAutomatic, signature } = chunk
      put(index, { ...parts()[index], ...(type === 'tool-output-denied' ? { state: 'output-denied' } : { state: 'approval-requested', approval: clean({ id, descriptor: descriptor ?? undefined, inputSchemaInput, requestReason: requestReason ?? undefined, isAutomatic: isAutomatic === true || undefined, signature: signature ?? undefined }) }) })
      return write()
    }
    case 'tool-approval-response': {
      const index = parts().findIndex((part) => isToolUIPart(part) && (part as Any).approval?.id === chunk.approvalId)
      if (index < 0) wrong(chunk, 'a request "' + chunk.approvalId + '"')
      const old = parts()[index]
      const { approved, reason } = chunk
      put(index, { ...old, state: 'approval-responded', approval: { ...old.approval, approved, ...(reason != null && { reason }) }, providerExecuted: chunk.providerExecuted ?? old.providerExecuted, callProviderMetadata: providerMetadata ?? old.callProviderMetadata })
      return write()
    }
    case 'file':
    case 'reasoning-file':
      push({ type, mediaType: chunk.mediaType, url: chunk.url, filename: type === 'file' ? (chunk.filename ?? undefined) : undefined, providerMetadata: providerMetadata ?? undefined })
      return write()
    case 'custom':
    case 'source-url':
    case 'source-document':
    case 'steering-message':
      push({ ...chunk })
      return write()
    case 'start-step':
      push({ type: 'step-start' })
      return
    case 'finish-step': {
      const { runningToolResults, lateToolCallIds } = chunk
      if (!runningToolResults && !lateToolCallIds) return
      const step = (before: number, change: (part: Any) => Any) => {
        const at = lastIndex(parts(), (part, index) => index < before && part.type === 'step-start')
        if (at >= 0) put(at, { ...parts()[at], ...change(parts()[at]) })
      }
      for (const result of runningToolResults ?? []) {
        const at = lastIndex(parts(), (part) => isCall(part, result.toolCallId))
        step(at < 0 ? parts().length - 1 : at, (part) => ({ runningToolResults: [...(part.runningToolResults ?? []), result] }))
      }
      if (lateToolCallIds) step(Number.POSITIVE_INFINITY, (part) => ({ lateToolCallIds: [...(part.lateToolCallIds ?? []), ...lateToolCallIds] }))
      return write()
    }
    case 'reset-step': {
      for (const open of [state.texts, state.thoughts, state.inputs]) open.clear()
      const kept = stepAt() + 1
      if (kept === parts().length) return
      setParts(parts().slice(0, kept))
      return write()
    }
    case 'start': {
      const { messageId, messageMetadata } = chunk
      const again = hooks.restart?.(chunk)
      if (again) Object.assign(state, assemblyOf(undefined, messageId ?? state.message.id))
      if (messageId != null) state.message = { ...state.message, id: messageId }
      await setMetadata(messageMetadata)
      if (again || messageId != null || messageMetadata != null) write(true)
      return
    }
    case 'finish':
      state.finishReason = chunk.finishReason ?? state.finishReason
      await setMetadata(chunk.messageMetadata)
      if (chunk.messageMetadata != null) write()
      return
    case 'message-metadata':
      await setMetadata(chunk.messageMetadata)
      if (chunk.messageMetadata != null) write()
      return
    case 'error':
      throw Error(chunk.errorText)
  }
  if (!type.startsWith('data-')) return
  const schema = hooks.dataSchemas?.[type.slice(5)]
  if (schema) {
    const { error } = await checkSchema(schema, chunk.data)
    if (error) throw error
  }
  if (!chunk.transient) {
    const index = chunk.id == null ? -1 : parts().findIndex((part) => part.type === type && part.id === chunk.id)
    if (index < 0) push({ ...chunk })
    else put(index, { ...parts()[index], data: chunk.data })
  }
  hooks.onData?.(chunk)
  if (!chunk.transient) write()
}

// ---- the stream
/** The pieces of an answer in text/event-stream. */
export async function* readChunks(stream: ReadableStream<Uint8Array>): AsyncGenerator<UIMessageChunk, void, undefined> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let [rest, data] = ['', [] as string[]]
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      // A \r at the end may be half of a \r\n.
      const lines = (rest + decoder.decode(value, { stream: true })).split(/\r\n|\n|\r(?!$)/)
      rest = lines.pop()!
      for (const line of lines) {
        if (line.startsWith('data:')) data.push(line.slice(line[5] === ' ' ? 6 : 5))
        else if (!line && data.length) {
          const text = data.join('\n')
          data = []
          if (text === '[DONE]') continue
          const chunk = JSON.parse(text)
          if (typeof chunk?.type !== 'string') throw Error('The answer has a piece without a type: ' + text.slice(0, 200))
          yield chunk
        }
      }
    }
  } finally {
    // Stops the request when the reader leaves before the end.
    reader.cancel().catch(() => {})
  }
}
/** The same for an answer in plain text. */
export async function* readText(stream: ReadableStream<Uint8Array>): AsyncGenerator<string, void, undefined> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      const text = decoder.decode(value, { stream: !done })
      if (text) yield text
      if (done) return
    }
  } finally {
    reader.cancel().catch(() => {})
  }
}
const letters = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
/** An identifier that does not repeat, for messages and calls. */
export function generateId(size = 16): string {
  return Array.from({ length: size }, () => letters[Math.floor(Math.random() * letters.length)]).join('')
}
