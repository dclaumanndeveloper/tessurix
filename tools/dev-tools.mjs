// What the development server tells to coding agents, in /_tessurix/mcp: the Model Context Protocol over HTTP, without sessions.
const modern = '2026-07-28'
const older = ['2025-11-25', '2025-06-18', '2025-03-26']
const limit = 1024 * 1024
class Refused extends Error {
  constructor(code, message, status = 200, data) {
    super(message)
    Object.assign(this, { code, status, data })
  }
}
const text = { type: 'string' }
/** state: see `tools` in project.mjs. Each tool returns a value that becomes JSON. */
const catalog = (state) => ({
  get_errors: {
    description: 'Errors of the application now: the build, the types, the server and the open browser pages. Places are in src/.',
    run: () => state.errors(),
  },
  get_routes: {
    description: 'Every page and endpoint: address, file, kind (static, partial, dynamic, or unbuilt before somebody opens it) and the files that wrap it.',
    run: () => state.routes(),
  },
  get_page_metadata: {
    description: 'The files and the kind of the page that answers an address. Without path, of the pages open in a browser.',
    properties: { path: { ...text, description: 'Address, such as /blog/hello' } },
    run: ({ path }) => (path === undefined ? state.open() : [path]).map((path) => ({ path, page: state.page(path) ?? null })),
  },
  get_requests: {
    description: 'The latest requests, newest first: route, status, time, cache, and each fetch() that the server made for them.',
    properties: {
      route: { ...text, description: 'Only this route or address' },
      limit: { type: 'integer', minimum: 1, maximum: 200, description: '10 when absent' },
    },
    run: ({ route, limit = 10 }) => state.requests(route).slice(0, limit),
  },
  get_logs: {
    description: 'Path of the file with the output of the terminal and the console of the browser, and its last lines.',
    properties: { lines: { type: 'integer', minimum: 1, maximum: 500, description: '50 when absent' } },
    run: ({ lines = 50 }) => state.logs(lines),
  },
  get_project_metadata: {
    description: 'Folder of the project, address of the server, versions and the folder of the guides of this version.',
    run: () => state.project(),
  },
})
/** Checks what the agent sent. The schemas above only have texts and integers. */
function checked(name, properties = {}, given = {}) {
  if (typeof given !== 'object' || !given || Array.isArray(given)) throw new Refused(-32602, 'Invalid arguments')
  for (const [key, value] of Object.entries(given)) {
    const rule = Object.hasOwn(properties, key) && properties[key]
    const right = rule && (rule.type === 'string' ? typeof value === 'string' : Number.isInteger(value) && value >= rule.minimum && value <= rule.maximum)
    if (!right) throw new Refused(-32602, 'Invalid argument of ' + name + ': ' + key)
  }
  return given
}
async function call(state, { method, params = {} }, now) {
  const tools = catalog(state)
  // Fields that only the current revision has.
  const cache = now ? { resultType: 'complete', ttlMs: 0, cacheScope: 'private' } : {}
  const serverInfo = { name: 'tessurix-dev', version: state.version }
  if (method === 'server/discover')
    return { ...cache, resultType: 'complete', ttlMs: 0, cacheScope: 'private', supportedVersions: [modern, ...older], capabilities: { tools: {} }, _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo } }
  if (method === 'initialize')
    return { protocolVersion: older.includes(params.protocolVersion) ? params.protocolVersion : older[0], capabilities: { tools: {} }, serverInfo }
  if (method === 'ping') return {}
  if (method === 'tools/list')
    return {
      ...cache,
      tools: Object.entries(tools).map(([name, { description, properties = {} }]) => ({
        name,
        description,
        inputSchema: { type: 'object', properties, additionalProperties: false },
        annotations: { readOnlyHint: true },
      })),
    }
  if (method === 'tools/call') {
    const tool = Object.hasOwn(tools, params.name ?? '') && tools[params.name]
    if (!tool) throw new Refused(-32602, 'Unknown tool: ' + params.name)
    const value = await tool.run(checked(params.name, tool.properties, params.arguments))
    return { ...(now && { resultType: 'complete' }), content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] }
  }
  throw new Refused(-32601, 'Method not found', now ? 404 : 200)
}
/** The headers of the current revision repeat what the body says. */
function era(headers, message) {
  const version = message.params?._meta?.['io.modelcontextprotocol/protocolVersion']
  const header = headers['mcp-protocol-version']
  if (version === undefined && (header === undefined || older.includes(header))) return false
  const asked = version ?? header
  if (asked !== modern && !older.includes(asked))
    throw new Refused(-32022, 'Unsupported protocol version', 400, { supported: [modern, ...older], requested: asked })
  if (version !== header) throw new Refused(-32020, 'Header mismatch: MCP-Protocol-Version', 400)
  if (version !== modern) return false
  const name = headers['mcp-name']
  const plain = /^=\?base64\?(.*)\?=$/.exec(name ?? '')
  if (headers['mcp-method'] !== message.method) throw new Refused(-32020, 'Header mismatch: Mcp-Method', 400)
  if (message.method === 'tools/call' && (plain ? Buffer.from(plain[1], 'base64').toString() : name) !== message.params.name)
    throw new Refused(-32020, 'Header mismatch: Mcp-Name', 400)
  return true
}
/** Only programs of this computer: a page of another site has an Origin, and a changed DNS has another Host. */
function near(req, origins) {
  const here = (name) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(name ?? '')
  return /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/.test(req.socket.remoteAddress ?? '') && here(req.headers.host) && (req.headers.origin === undefined || origins.includes(req.headers.origin))
}
export async function answerTools(req, res, state) {
  const send = (status, body) => {
    res.writeHead(status, { 'Cache-Control': 'no-store', ...(body && { 'Content-Type': 'application/json' }), ...(status === 405 && { Allow: 'POST' }) })
    res.end(body && JSON.stringify({ jsonrpc: '2.0', ...body }))
  }
  if (!near(req, state.origins)) {
    req.resume()
    return send(403)
  }
  if (req.method !== 'POST') return send(405)
  let id
  try {
    let body = ''
    // The rest of a long text is read and forgotten, so the answer still arrives.
    for await (const chunk of req.setEncoding('utf8')) if (body.length <= limit) body += chunk
    if (body.length > limit) throw new Refused(-32600, 'Too large', 413)
    let message
    try {
      message = JSON.parse(body)
    } catch {
      throw new Refused(-32700, 'Parse error', 400)
    }
    if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') throw new Refused(-32600, 'Invalid request', 400)
    if (message.id === undefined) return send(202)
    id = message.id
    send(200, { id, result: await call(state, message, era(req.headers, message)) })
  } catch (error) {
    const known = error instanceof Refused
    if (!res.headersSent) send(known ? error.status : 200, { ...(id !== undefined && { id }), error: { code: known ? error.code : -32603, message: error.message, ...(error.data && { data: error.data }) } })
  }
}
