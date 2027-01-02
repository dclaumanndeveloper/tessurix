// The conversation with a model that Tessurix has in place of the hooks of the AI SDK, and the conversion to it.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { answerStore, Chat, chatResponse, complete, DefaultChatTransport, lastAssistantMessageIsCompleteWithToolCalls, partialJson } from './dist/chat.js'
import { ownPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const wait = (time) => new Promise((done) => setTimeout(done, time))
{
  // An object that has not all arrived.
  assert.deepEqual(['{"a":[1,{"b":"x', '{"a":tr', '{"a":1,"b', '[1,-', 'tru', '', '{"a":1}}', 'x'].map(partialJson), [{ a: [1, { b: 'x' }] }, { a: true }, { a: 1 }, [1], true, undefined, undefined, undefined])
}
{
  // The route and the browser build the same message.
  const saved = []
  const route = (messages) =>
    chatResponse(
      async (chat) => {
        chat.metadata({ modelo: 'a' })
        chat.reasoning('pen')
        chat.reasoning('sando')
        const { graus } = await chat.tool('tempo', { cidade: 'Recife' }, async () => ({ graus: 30 }))
        chat.data('aviso', 1, { transient: true })
        chat.data('lista', [1], { id: 'l' })
        chat.data('lista', [1, 2], { id: 'l' })
        await chat.merge((async function* () { yield 'Faz '; yield graus + ' graus' })())
        if (messages.length > 2) throw Error('segredo')
      },
      { messages, onFinish: (event) => saved.push(event), onError: () => 'Falhou' },
    )
  const seen = []
  const chat = new Chat({
    transport: new DefaultChatTransport({ fetch: async (_url, { body }) => route(JSON.parse(body).messages) }),
    onData: (part) => seen.push(part),
    onError: (error) => seen.push(error.message),
  })
  const texts = []
  chat.on('messages', () => texts.push(chat.messages.at(-1).parts.at(-1)?.text))
  await chat.sendMessage({ text: 'Tempo?' })
  assert.deepEqual([chat.status, chat.messages.length], ['ready', 2])
  const { id, ...answer } = chat.messages[1]
  assert(id)
  assert.deepEqual(
    answer.parts.map(({ type, text, state, data, output }) => [type, text ?? data ?? output, state]),
    [
      ['step-start', undefined, undefined],
      ['reasoning', 'pensando', 'done'],
      ['tool-tempo', { graus: 30 }, 'output-available'],
      ['data-lista', [1, 2], undefined],
      ['step-start', undefined, undefined],
      ['text', 'Faz 30 graus', 'done'],
    ],
  )
  assert.deepEqual(answer.metadata, { modelo: 'a' })
  assert(texts.includes('Faz '))
  assert.deepEqual(seen.splice(0).map(({ type, data }) => [type, data]), [['data-aviso', 1], ['data-lista', [1]], ['data-lista', [1, 2]]])
  await wait(5)
  assert.deepEqual(JSON.parse(JSON.stringify(saved[0])), JSON.parse(JSON.stringify({ message: chat.messages[1], messages: chat.messages, isAborted: false })))
  // The visitor sees the text of onError, and not the error of the server.
  await chat.sendMessage({ text: 'De novo' })
  assert.deepEqual([chat.status, chat.error.message, seen.at(-1)], ['error', 'Falhou', 'Falhou'])
}
{
  // A tool of the browser answers, and the conversation goes on by itself. Stop reaches the server.
  let stopped = false
  let asked = 0
  const chat = new Chat({
    transport: new DefaultChatTransport({
      fetch: async (_url, { body, signal }) => {
        const { messages } = JSON.parse(body)
        asked++
        const answer = chatResponse(
          async (out) => {
            if (messages.at(-1).role === 'assistant') return out.text('São ' + messages.at(-1).parts.at(-1).output)
            if (asked > 2) {
              out.text('um')
              return new Promise((done) => out.signal.addEventListener('abort', () => done((stopped = true))))
            }
            out.write({ type: 'tool-input-available', toolCallId: 'h', toolName: 'hora', input: {} })
          },
          { messages },
        )
        const reader = answer.body.getReader()
        signal.addEventListener('abort', () => reader.cancel())
        return new Response(new ReadableStream({ async pull(to) { const { done, value } = await reader.read(); if (signal.aborted) to.error(signal.reason); else if (done) to.close(); else to.enqueue(value) } }))
      },
    }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    onToolCall: ({ toolCall }) => void chat.addToolOutput({ tool: toolCall.toolName, toolCallId: toolCall.toolCallId, output: 'meio-dia' }),
  })
  await chat.sendMessage({ text: 'Que horas são?' })
  for (let n = 0; n < 100 && chat.messages.at(-1).parts.at(-1).text !== 'São meio-dia'; n++) await wait(5)
  assert.equal(chat.messages.at(-1).parts.at(-1).text, 'São meio-dia')
  await wait(5)
  const sent = chat.sendMessage({ text: 'Conte' })
  for (let n = 0; n < 100 && chat.messages.at(-1).parts.at(-1)?.text !== 'um'; n++) await wait(5)
  await chat.stop()
  await sent
  await wait(5)
  assert.deepEqual([chat.status, stopped, chat.messages.at(-1).parts.at(-1)?.text], ['ready', true, 'um'])
}
{
  // AnswerStore: starting a second request aborts the first and suppresses its onFinish/onError.
  const store = answerStore(undefined, '')
  let firstAborted = false
  let firstFinished = false
  let firstErrored = false
  let secondFinished = ''
  const first = complete(store, 'um', {
    streamProtocol: 'text',
    fetch: (_url, init) =>
      new Promise((resolve) => {
        const signal = init.signal
        signal.addEventListener('abort', () => {
          firstAborted = true
          resolve(new Response('parcial'))
        })
      }),
    onFinish: () => {
      firstFinished = true
    },
    onError: () => {
      firstErrored = true
    },
  })
  const second = complete(store, 'dois', {
    streamProtocol: 'text',
    fetch: async () => new Response('ok'),
    onFinish: (_prompt, text) => {
      secondFinished = text
    },
  })
  await Promise.all([first, second])
  assert.deepEqual([firstAborted, firstFinished, firstErrored, secondFinished], [true, false, false, 'ok'])
  // answerStore() caps inactive entries at 200.
  const prevDoc = globalThis.document
  globalThis.document = {}
  const slot = Symbol.for('tessurix.answers')
  delete globalThis[slot]
  try {
    for (let i = 0; i < 230; i++) answerStore('k-' + i, '')
    assert.equal(globalThis[slot].size, 200)
    assert.equal(globalThis[slot].has('k-0'), false)
    assert.equal(globalThis[slot].has('k-229'), true)
  } finally {
    delete globalThis[slot]
    if (prevDoc === undefined) delete globalThis.document
    else globalThis.document = prevDoc
  }
}
{
  const convert = (files) => {
    const output = new Map(Object.entries(files))
    const gone = ownPackages(output)
    return [Object.fromEntries(output), [...gone].sort()]
  }
  const screen = "import { useChat, type UseChatHelpers } from '@ai-sdk/react'\nimport { DefaultChatTransport, type UIMessage, type InferUITools } from 'ai'"
  const route = "import { streamText, generateId, type UIMessage } from 'ai'"
  // The model stays with the AI SDK, on the server.
  assert.deepEqual(convert({ 'src/a.tsx': screen, 'src/pages/api/chat.server.ts': route }), [
    {
      'src/a.tsx': "import { useChat } from '@tessurix/react/chat'\nimport type { UseChatHelpers } from '@tessurix/react/chat'\nimport { DefaultChatTransport } from '@tessurix/react/chat'\nimport { type UIMessage, type InferUITools } from 'ai'",
      'src/pages/api/chat.server.ts': route,
    },
    ['@ai-sdk/react'],
  ])
  // Only the screen: nothing of the AI SDK is left.
  assert.deepEqual(convert({ 'src/a.tsx': screen.replace(', type InferUITools', ''), 'src/b.ts': "import type { UIMessage } from 'ai'" }), [
    {
      'src/a.tsx': "import { useChat } from '@tessurix/react/chat'\nimport type { UseChatHelpers } from '@tessurix/react/chat'\nimport { DefaultChatTransport } from '@tessurix/react/chat'\nimport { type UIMessage } from '@tessurix/react/chat'",
      'src/b.ts': "import type { UIMessage } from '@tessurix/react/chat'",
    },
    ['@ai-sdk/react', 'ai'],
  ])
  const realtime = { 'src/a.tsx': "import { experimental_useRealtime } from '@ai-sdk/react'", 'src/b.tsx': screen }
  assert.deepEqual(convert(realtime), [realtime, []])
}

const { app, root, cli, put, build, serve, remove } = await installedApp('conversa-propria', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19', '@types/node': '^24', ai: '^7', zod: '^4' })
const project = {
  'package.json': JSON.stringify({ name: 'conversa', dependencies: { next: '16', react: '19', 'react-dom': '19', ai: '^7', '@ai-sdk/react': '^4', zod: '^4' } }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./*'] } } }),
  'lib/tools.ts': `import { tool, type InferUITools, type UIMessage } from "ai"
import { z } from "zod"
export const tools = { tempo: tool({ description: "O tempo", inputSchema: z.object({ cidade: z.string() }), execute: async ({ cidade }) => ({ cidade, graus: 30 }) }) }
export type Mensagem = UIMessage<{ modelo?: string }, { aviso: string }, InferUITools<typeof tools>>
`,
  'app/api/chat/route.ts': `import { convertToModelMessages, simulateReadableStream, stepCountIs, streamText } from "ai"
import { MockLanguageModelV4 } from "ai/test"
import { tools, type Mensagem } from "@/lib/tools"
export const maxDuration = 30
const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } }
export async function POST(req: Request) {
  const { messages }: { messages: Mensagem[] } = await req.json()
  let passo = 0
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream<any>({
        chunkDelayInMs: 20,
        chunks: passo++ === 0
          ? [{ type: "tool-call", toolCallId: "t" + messages.length, toolName: "tempo", input: '{"cidade":"Recife"}' }, { type: "finish", finishReason: { unified: "tool-calls", raw: undefined }, usage }]
          : [{ type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta: "Faz 30 " }, { type: "text-delta", id: "1", delta: "graus" }, { type: "text-end", id: "1" }, { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage }],
      }),
    }),
  })
  const result = streamText({ model, tools, messages: await convertToModelMessages(messages), stopWhen: stepCountIs(3) })
  return result.toUIMessageStreamResponse({ messageMetadata: ({ part }) => part.type === "start" ? { modelo: "falso" } : undefined })
}
`,
  'components/conversa.tsx': `"use client"
import { useState } from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import type { Mensagem } from "@/lib/tools"
export function Conversa() {
  const [texto, setTexto] = useState("")
  const { messages, sendMessage, status, error } = useChat<Mensagem>({ transport: new DefaultChatTransport({ api: "/api/chat" }) })
  return (
    <section>
      <ol id="lista">
        {messages.map((m) => (
          <li key={m.id} data-papel={m.role}>
            {m.metadata?.modelo && <small>{m.metadata.modelo}: </small>}
            {m.parts.map((p, i) => p.type === "text" ? <span key={i}>{p.text}</span> : p.type === "tool-tempo" ? <b key={i}>{p.state === "output-available" ? p.output.cidade + " " + p.output.graus + " " : "..."}</b> : null)}
          </li>
        ))}
      </ol>
      <p id="estado">{status}{error?.message}</p>
      <form onSubmit={(e) => { e.preventDefault(); sendMessage({ text: texto }); setTexto("") }}><input id="texto" value={texto} onChange={(e) => setTexto(e.target.value)} disabled={status !== "ready"} /></form>
    </section>
  )
}
`,
  'app/layout.tsx': 'export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': 'import { Conversa } from "@/components/conversa"\nexport default function Home() { return <main><h1>Conversa</h1><Conversa /></main> }',
}
const browser = await launchBrowser()
const visit = async (address, log) => {
  const errors = []
  const page = await browser.newPage({ locale: 'pt-BR' })
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => /error|warning/.test(message.type()) && !/favicon\.ico/.test(message.location().url) && errors.push(message.text()))
  const scripts = []
  page.on('response', (answer) => /javascript/.test(answer.headers()['content-type'] ?? '') && scripts.push(answer.text().catch(() => '')))
  await page.goto(address)
  await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
  for (let turn = 1; turn < 3; turn++) {
    // React may not be ready for the first letters.
    await page.waitForFunction(() => document.getElementById('estado').textContent === 'ready' && !document.getElementById('texto').disabled)
    for (let n = 0; n < 50 && (await page.locator('#lista li').count()) < turn * 2 - 1; n++) {
      await page.fill('#texto', 'Oi ' + turn)
      await page.press('#texto', 'Enter')
      await wait(100)
    }
    await page.waitForFunction((count) => document.querySelectorAll('#lista li').length === count && document.getElementById('estado').textContent === 'ready', turn * 2)
  }
  const rows = (await page.locator('#lista li').allTextContents()).map((text) => text.replaceAll(/\s+/g, ' ').trim())
  assert.deepEqual(rows, ['Oi 1', 'falso: Recife 30 Faz 30 graus', 'Oi 2', 'falso: Recife 30 Faz 30 graus'], log())
  assert.equal(await page.inputValue('#texto'), '')
  assert.deepEqual(errors, [], log())
  // The screen does not bring the package of the server.
  const code = await Promise.all(scripts)
  assert(code.length && !code.some((text) => /AI_InvalidArgumentError|MockLanguageModel/.test(text)))
  await page.close()
}
const check = async () => {
  const made = build()
  assert.equal(made.status, 0, made.stdout + made.stderr)
  await serve('start', visit)
  await serve('dev', visit)
}
try {
  const next = join(root, 'next')
  for (const [path, text] of Object.entries(project)) {
    await mkdir(dirname(join(next, path)), { recursive: true })
    await writeFile(join(next, path), text)
  }
  const empty = async () => {
    for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
  }
  await empty()
  const run = spawnSync(process.execPath, [cli, 'migrate-next', next, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  assert.deepEqual(['ai', '@ai-sdk/react'].map((name) => name in dependencies), [true, false])
  await check()

  // The same with signals and without packages.
  await empty()
  await put('src/style.css', "@import 'tailwindcss';\n")
  await put('src/pages/api/chat.server.ts', `import { chatResponse, type UIMessage } from '@tessurix/runtime/chat'
export const POST = async (request: Request) => {
  const { messages } = (await request.json()) as { messages: UIMessage[] }
  return chatResponse(async (chat) => {
    chat.metadata({ modelo: 'falso' })
    const { graus } = await chat.tool('tempo', { cidade: 'Recife' }, async ({ cidade }) => ({ cidade, graus: 30 }))
    for (const piece of ['Faz ', graus + ' ', 'graus']) {
      await new Promise((done) => setTimeout(done, 20))
      chat.text(piece)
    }
  }, { messages })
}
`)
  await put('src/pages/index.server.tsx', `import { h } from '@tessurix/runtime'
import Conversa from './conversa.client.js'
export default function Home() { return <main><h1>Conversa</h1><Conversa /></main> }`)
  await put('src/pages/conversa.client.tsx', `import { computed, h, List } from '@tessurix/runtime'
import { useChat, type UIMessage } from '@tessurix/runtime/chat'
type Mensagem = UIMessage<{ modelo?: string }, Record<string, never>, { tempo: { input: { cidade: string }; output: { cidade: string; graus: number } } }>
export default function Conversa() {
  const chat = useChat<Mensagem>({ api: '/api/chat' })
  return (
    <section>
      <ol id="lista">
        <List each={chat.rows} by={(row) => row.id}>
          {(row) => (
            <li data-papel={row.role}>
              <small>{row.message.bind((m) => (m.metadata?.modelo ? m.metadata.modelo + ': ' : ''))}</small>
              <List each={row.parts} by={(part) => part.key}>
                {(part) => <span>{part.type === 'text' ? part.text : part.part.bind((p) => (p.type === 'tool-tempo' && p.state === 'output-available' ? p.output.cidade + ' ' + p.output.graus + ' ' : ''))}</span>}
              </List>
            </li>
          )}
        </List>
      </ol>
      <p id="estado">{chat.status}</p>
      <form onSubmit={chat.submit}><input id="texto" value={chat.input} disabled={chat.busy} onInput={(event) => chat.input.set((event.target as HTMLInputElement).value)} /></form>
    </section>
  )
}`)
  await check()
} finally {
  await browser.close()
  await remove()
}
console.log('Own chat passed')
