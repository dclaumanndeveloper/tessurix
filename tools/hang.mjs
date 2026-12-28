// Texts in MDX, fonts of Google and typed addresses, in an app installed from the packages.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fallback, googleAddress } from '../ssr/fonts.mjs'
import { fontMirror, installedApp } from '../tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const has = (text, part) => assert(text.includes(part), part + '\n' + text)
assert.equal(
  googleAddress({ family: 'Open Sans', weight: ['700', 400], style: ['italic', 'normal'], display: 'swap' }).split('?')[1],
  'family=Open+Sans:ital,wght@0,400;0,700;1,400;1,700&display=swap',
)
assert.equal(googleAddress({ family: 'Inter', weight: '100..900', axes: { opsz: '14..32', GRAD: 0 }, display: 'swap' }).split('?')[1], 'family=Inter:opsz,wght,GRAD@14..32,100..900,0&display=swap')
assert.throws(() => googleAddress({ family: 'Inter', weight: '400&x=1' }), /Invalid/)
const inter = fallback('Inter', await readFile('public/fonts/inter.woff2'))
const ratio = Number(/size-adjust:([\d.]+)%/.exec(inter)[1])
assert(Math.abs(ratio - 107.1) < 1, inter)

const { app, put, cli } = await installedApp('conteudo', { '@mdx-js/mdx': '^3.1.1', 'remark-gfm': '^4.0.1' })
const mirror = await fontMirror()
const env = { TESSURIX_GOOGLE_FONTS: mirror.url }
await rm(join(app, 'src/pages'), { recursive: true })
await mkdir(join(app, 'public/fonts'), { recursive: true })
await copyFile('public/fonts/inter.woff2', join(app, 'public/fonts/local.woff2'))
const spec = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
await writeFile(join(app, 'package.json'), JSON.stringify({ ...spec, tessurix: { mdx: { remarkPlugins: ['remark-gfm'] } } }))
for (const [path, text] of Object.entries({
  'pages/_routes.server.ts':
    rt('googleFont,localFont') +
    `export const typedRoutes = true
export const protectedPaths=['/privado']
export const site={fonts:[googleFont({family:'Inter Tight',weight:'100..900',variable:'--texto'}),localFont({family:'Titulo',src:'/fonts/local.woff2',weight:'100 900',preload:false,fallback:'Times New Roman'})]}\n`,
  'pages/index.server.tsx':
    rt('h,Link,type Route') +
    `import Aviso,{metadata} from '../textos/aviso.mdx'
    export default function I(){return <main style="font-family:var(--texto)"><h1>Início</h1><Aviso components={{strong:({children}:{children:never})=><b class="meu">{children}</b>}}/><i>{String(metadata?.title)}</i>
    <Link href="/guia">Guia</Link><Link href="/textos/um?a=1">Um</Link><Link href="#x">x</Link><Link href="https://site.example">y</Link><Link href={('/fora' as string) as Route}>z</Link></main>}\n`,
  'pages/_layout.server.tsx': rt('h,type LayoutProps') + `export default function L({children}:LayoutProps){return <div id="moldura">{children}</div>}\n`,
  'pages/conta.client.tsx': rt('h,signal') + `export default function C({inicio}:{inicio:number}){const n=signal(inicio);return <button onClick={()=>n.set(n.get()+1)}>{n.bind((x)=>'cliques '+x)}</button>}\n`,
  'pages/guia.mdx': `import Conta from './conta.client.js'

export const metadata = { title: 'Guia', description: 'Texto' }

# Guia *rápido*

Olá, **mundo** em {props.path} com \`<código>\`.

| a | b |
| - | -: |
| 1 | 2 |

<div className="caixa" style={{ marginTop: 4, lineHeight: 2 }}>

- item

</div>

<Conta inicio={3} />
`,
  'pages/privado/nota.mdx': '# Nota\n',
  'pages/textos/[nome].server.tsx':
    rt('h,notFound,type ServerProps') +
    `const nomes=['um','dois']
    export const generateStaticParams=()=>nomes.map((nome)=>({nome}))
    export default async function T({params}:ServerProps<{nome:string}>){if(!nomes.includes(params.nome))notFound();const {default:Texto}=await import(\`../../textos/\${params.nome}.mdx\`);return <article><Texto/></article>}\n`,
  'mdx-components.tsx': rt('h,type Child') + `export function useMDXComponents(){return {h1:({children}:{children?:Child})=><h1 class="titulo">{children}</h1>}}\n`,
  'textos/aviso.mdx': "export const metadata = { title: 'Aviso' }\n\nTexto **importante**.\n",
  'textos/um.mdx': '# Texto um\n',
  'textos/dois.mdx': '# Texto dois\n',
}))
  await put('src/' + path, text)
const end = Date.now() + Number(process.argv[2]) * 60_000
const wide = Number(process.argv[3])
let count = 0
let slow = 0
let stopped = false
async function loop(n) {
  while (Date.now() < end && !stopped) {
    const root = join(app, '..', 'w' + n)
    await rm(root, { recursive: true, force: true })
    spawnSync('cp', ['-a', app, root])
    const start = Date.now()
    const child = spawn(process.execPath, [cli.replace(app, root), 'build'], { cwd: root, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
    child.stdin.end()
    let text = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (text += data))
    const done = new Promise((ok) => child.once('close', ok))
    let timer
    const code = await Promise.race([done, new Promise((ok) => (timer = setTimeout(ok, 90_000, 'hang')))])
    clearTimeout(timer)
    count++
    slow = Math.max(slow, Date.now() - start)
    if (code === 'hang' && !stopped) {
      stopped = true
      console.log('HANG', n, 'after', count, text)
      const list = spawnSync('ps', ['-eo', 'pid=,ppid=,etime=,time=,stat=,wchan:24=,args='], { encoding: 'utf8' }).stdout.split('\n')
      const own = new Set([child.pid])
      for (const line of [...list, ...list, ...list]) {
        const [pid, parent] = line.trim().split(/\s+/).map(Number)
        if (own.has(parent)) own.add(pid)
      }
      for (const line of list) if (own.has(Number.parseInt(line, 10))) console.log(line.slice(0, 260))
      for (const pid of own) {
        console.log('== ' + pid)
        console.log(spawnSync('sudo', ['gdb', '-p', String(pid), '-batch', '-ex', 'thread apply all bt 25'], { encoding: 'utf8', maxBuffer: 1e8 }).stdout.split('\n').filter((line) => /^(#|Thread)/.test(line)).map((line) => line.slice(0, 230)).join('\n'))
        console.log(spawnSync('sudo', ['bash', '-c', 'ls -l /proc/' + pid + '/fd; cat /proc/' + pid + '/status | head -12'], { encoding: 'utf8' }).stdout)
      }
      for (const pid of own) process.kill(pid, 'SIGKILL')
    } else if (code !== 0 && !stopped) {
      stopped = true
      console.log('FAIL', code, text.slice(-3000))
    }
  }
}
await Promise.all(Array.from({ length: wide }, (_, n) => loop(n)))
console.log('builds', count, 'slowest', slow)
mirror.stop()
process.exit(stopped ? 1 : 0)
