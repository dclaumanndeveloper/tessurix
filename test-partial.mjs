// cacheComponents: the build finds the part of each page that is the same for everyone, and the rest arrives later.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

const rt = (names) => `import {${names}} from '@tessurix/runtime'\n`
const { app, put: write, build, serve, remove } = await installedApp('partial', {
  ...(process.env.TESSURIX_REDIS_URL && { ioredis: '^5' }),
  '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19',
  '@types/node': JSON.parse(await readFile('package.json', 'utf8')).devDependencies['@types/node'],
})
const put = (path, text) => write(path, (path.endsWith('.tsx') && !text.startsWith('/**') ? rt('h') : '') + text)
await put('src/pages/_routes.server.ts', `export const cacheComponents=true\nexport const partialPrefetching=true\nexport const exposeTestingApi=true\nexport const protectedPaths=['/cofre']\n`)
await put('src/count.ts', `const box=globalThis as unknown as {counts?:Record<string,number>}
  export const count=(name:string)=>{const all=(box.counts??={});return all[name]=(all[name]??0)+1}
  export const counts=()=>box.counts??{}\n`)
await put('src/pages/app/contador.client.tsx', `${rt('signal')}export default function Contador({nome}:{nome:string}){const n=signal(0)
  return <button id={nome} onClick={()=>n.set(n.get()+1)}>{n.bind(String)}</button>}\n`)
await put('src/pages/app/busca.client.tsx', `${rt('useSearchParams')}export default function Busca(){const s=useSearchParams()
  return <em id="busca">{s.bind(v=>v.get('q')??'nada')}</em>}\n`)
// The layout reads the visitor inside a region, so it does not make its pages dynamic.
await put('src/pages/app/_layout.server.tsx', `${rt('Defer, cookies, Link, type Child')}import Contador from './contador.client.js'
  export default function Layout({children}:{children?:Child}){return <main><Contador nome="moldura"/>
    <Defer fallback={<b class="menu">...</b>}>{()=><b class="menu">{cookies().get('nome')??'visitante'}<Contador nome="menu"/></b>}</Defer>
    <Link id="ir-inicio" href="/app">Início</Link><Link id="ir-produto" href="/app/produto/1">Produto</Link><Link id="ir-lenta" href="/app/lenta">Lenta</Link>
    {children}</main>}\n`)
await put('src/pages/app/index.server.tsx', `${rt('Defer, cache')}import Busca from './busca.client.js'
  import {count} from '../../count.js'
  const preco=cache(async()=>'preço '+count('preco')+'-'+process.pid,{key:'preco',tags:['preco'],life:'hours'})
  export default async function Page(props:{query:URLSearchParams}){count('pagina');return <section><h1>Loja</h1><p id="preco">{await preco()}</p>
    <Defer fallback={<i>nunca aparece</i>}>{async()=><p id="fixa">fixa {await preco()}</p>}</Defer>
    <Defer fallback={<i id="espera">esperando</i>}>{async()=>{await new Promise(r=>setTimeout(r,400));return <p id="consulta">{props.query.get('q')??'sem busca'}</p>}}</Defer>
    <Defer>{()=><div id="fora">por fora<Defer fallback="dentro espera">{()=><p id="dentro">{props.query.get('q')??'vazio'}</p>}</Defer></div>}</Defer>
    <Defer fallback={<i>busca</i>}>{()=><Busca/>}</Defer></section>}\n`)
await put('src/pages/app/produto/[id].server.tsx', `${rt('Defer, headers, notFound')}
  export const generateStaticParams=()=>[{id:'1'}]
  export const generateMetadata=({params}:{params:{id:string}})=>({title:'Produto '+params.id})
  export default function Page({params}:{params:{id:string}}){if(params.id==='x')notFound()
    return <section><h1>Produto {params.id}</h1><Defer fallback={<i>idioma</i>}>{()=><p id="idioma">{headers().get('accept-language')}</p>}</Defer></section>}\n`)
// Its region arrives when the test says so.
await put('src/pages/app/lenta.server.tsx', `${rt('Defer, cookies')}import {counts} from '../../count.js'
  export default function Page(){return <section><h1>Lenta</h1>
  <Defer fallback={<i id="espera">esperando</i>}>{async()=>{const vez=Number(cookies().get('vez')??0);for(let i=0;i<2000&&(counts().solta??0)<vez;i++)await new Promise(r=>setTimeout(r,10));return <p id="fim">chegou</p>}}</Defer></section>}\n`)
await put('src/pages/app/ajustes/_loading.server.tsx', `export default ()=><p id="carregando">carregando</p>\n`)
await put('src/pages/app/ajustes/index.server.tsx', `export default ({user}:{user?:string})=><h1>Ajustes {user??'de ninguém'}</h1>\n`)
// Each of these has a different reason to leave the shared part.
await put('src/pages/motivos/index.server.tsx', `${rt('Defer, after, cache, connection, io')}import {readFile} from 'node:fs/promises'
  const curta=cache(async()=>'curta',{key:'curta',life:'seconds'})
  const dentro=cache(async()=>{await io();return 'com io'},{key:'com-io',life:'hours'})
  const quieto=(run:()=>unknown)=>{try{return String(run())}catch{return 'escondido'}}
  export default (props:{user?:object;locals:object;cookies:{get(name:string):unknown}})=><main><h1>Motivos</h1>
    {Object.entries<()=>unknown>({relogio:()=>Date.now(),sorteio:()=>Math.random(),io:async()=>{await io();return 'io'},conexao:async()=>{await connection();return 'conexão'},
      arquivo:async()=>(await readFile('package.json','utf8')).length,rede:async()=>quieto(()=>0)+(await fetch('data:text/plain,rede').then(r=>r.text())),
      curta:()=>curta(),usuario:()=>props.user?'alguém':'ninguém',locais:()=>Object.keys(props.locals).length,biscoito:()=>quieto(()=>props.cookies.get('nome')),
      depois:()=>{after(()=>{});return 'depois'},tudo:()=>JSON.stringify(Object.keys({...props}).length>0),dentro:()=>dentro(),comum:()=>'comum'})
      .map(([nome,ler])=><Defer fallback={<i data-espera={nome}/>}>{async()=><p id={nome}>{String(await ler())}</p>}</Defer>)}</main>\n`)
await put('src/pages/fora/cookie.server.tsx', `${rt('cookies')}export default ()=><h1>{cookies().get('nome')??'ninguém'}</h1>\n`)
await put('src/pages/fora/relogio.server.tsx', `export default ()=><h1>{Date.now()}</h1>\n`)
await put('src/pages/fora/solta.server.tsx', `${rt('cookies')}const quem=async()=>cookies().get('nome')??'ninguém'
  export default async()=>{const nome=quem();await new Promise(r=>setTimeout(r,30));return <h1>{await nome}</h1>}\n`)
// Regions of the address, one placed by the layout and one after the page, and an island of React.
await put('src/pages/painel/_layout.server.tsx', `${rt('type Child')}export default ({children,equipe}:{children?:Child;equipe?:Child})=><main>{children}<aside>{equipe}</aside></main>\n`)
await put('src/pages/painel/_slot-equipe/_loading.server.tsx', `export default ()=><i>equipe chegando</i>\n`)
await put('src/pages/painel/_slot-equipe/index.server.tsx', `export default ({user}:{user?:object})=><p id="equipe">{user?'equipe':'sem equipe'}</p>\n`)
await put('src/pages/painel/onde.client.tsx', `/** @jsxRuntime automatic */\n/** @jsxImportSource react */
  import {reactComponent} from '@tessurix/react'\nimport {usePathname,useSearchParams} from '@tessurix/react/navigation'\nimport {useId} from 'react'
  function Onde(){return <em id="onde" data-id={useId()}>{usePathname()}</em>}
  function Filtro(){return <em id="filtro">{useSearchParams().get('q')??'nada'}</em>}
  export default reactComponent(({filtro}:{filtro?:boolean})=>filtro?<Filtro/>:<Onde/>)\n`)
await put('src/pages/painel/index.server.tsx', `${rt('Defer')}import Onde from './onde.client.js'
  export default ()=><section><h1>Painel</h1><Onde/><Defer fallback={<i>filtro</i>}>{()=><Onde filtro/>}</Defer></section>\n`)
// Data of one visitor, which the browser keeps.
await put('src/pages/minha/_layout.server.tsx', `${rt('Link, type Child')}export default ({children}:{children?:Child})=><main><Link id="ir-a" href="/minha">A</Link><Link id="ir-b" href="/minha/outra">B</Link>{children}</main>\n`)
await put('src/pages/minha/outra.server.tsx', `export default ()=><h1 id="outra">Outra</h1>\n`)
await put('src/pages/minha/index.server.tsx', `${rt('Defer, cache, connection, cookies, privateCache')}import Contador from '../app/contador.client.js'
  import {count} from '../../count.js'
  const nome=privateCache(async(tipo:string)=>tipo+' '+(cookies().get('nome')??'ninguém')+' '+count('minha'),{stale:60})
  const curto=privateCache(async()=>count('curto'),{stale:1})
  const Cartao=privateCache(async({id}:{id:string})=><b id={id}>cartão {count('cartao')}</b>,{stale:Infinity})
  const publico=cache(async()=>nome('dentro'),{key:'publico',life:'hours'})
  export default ()=><section><h1 id="minha">Minha</h1>
    <Defer fallback={<i>.</i>}>{async()=><div id="um">{await nome('eu')}|{await nome('eu')}<Contador nome="somar"/></div>}</Defer>
    <Defer fallback={<i>.</i>}>{async()=>{await connection();return <p id="vivo">{await nome('eu')} vez {count('vivo')}</p>}}</Defer>
    <Defer fallback={<i>.</i>}>{async()=><p id="curto">{await nome('eu')} {await curto()}</p>}</Defer>
    <Defer fallback={<i>.</i>}>{()=><Cartao id="cartao"/>}</Defer>
    <Defer fallback={<i>.</i>}>{async()=><p id="erro">{await publico().catch((e:Error)=>e.message)}</p>}</Defer></section>\n`)
// The metadata depends on the visitor, and the page does not.
await put('src/pages/titulo/_layout.server.tsx', `${rt('Link, type Child')}export default ({children}:{children?:Child})=><main><Link id="ir-titulo" href="/titulo">T</Link><Link id="ir-saida" href="/titulo/saida">S</Link><Link id="ir-lento" href="/titulo/lento">L</Link>{children}</main>\n`)
await put('src/pages/titulo/index.server.tsx', `${rt('cookies, notFound, redirect')}export const generateMetadata=async()=>{const nome=cookies().get('nome')
  if(nome==='some')notFound()
  if(nome==='vai')redirect('/minha/outra')
  if(nome==='quebra')throw Error('metadados quebrados')
  return {title:'De '+(nome??'ninguém'),description:'<'+nome+'>'}}
  export default ()=><h1 id="titulo">Igual para todos</h1>\n`)
await put('src/pages/titulo/saida.server.tsx', `${rt('Defer, cookies, redirect')}export const metadata={title:'Saída'}\nexport default ()=><section><h1 id="saida">Saída</h1><Defer fallback={<i>.</i>}>{()=>{if(cookies().get('nome')!=='fica')redirect('/minha/outra');return <p id="ficou">ficou</p>}}</Defer></section>\n`)
await put('src/pages/titulo/lento.server.tsx', `${rt('cookies')}export const generateMetadata=async()=>{await new Promise(r=>setTimeout(r,300));return {title:'Lento'}}
  export default ()=><h1 id="lento">{cookies().get('nome')??'ninguém'}</h1>\n`)
// What a link shows before the server answers.
await put('src/pages/antes/_layout.server.tsx', `${rt('Form, Link, type Child')}export default ({children}:{children?:Child})=><main><Link id="i-casa" href="/antes">casa</Link><Link id="i-comum" href="/antes/comum">comum</Link><Link id="i-toda" href="/antes/toda">toda</Link><Link id="i-minha" href="/antes/minha" prefetch="full">minha</Link><Link id="i-nunca" href="/antes/nunca">nunca</Link><Link id="i-cookie" href="/antes/solta" prefetch="full">solta</Link><Link id="i-nenhum" href="/antes/nenhum" prefetch="none">nenhum</Link><Form id="f-busca" action="/antes/busca"><input name="q"/><button>Buscar</button></Form><Form action="/antes/quieta" prefetch={false}><button>Quieta</button></Form>{children}</main>\n`)
await put('src/pages/antes/busca.server.tsx', `${rt('Defer')}export default ({query}:{query:URLSearchParams})=><section><h1 id="busca">Busca</h1><Defer fallback={<i id="procurando">.</i>}>{()=><p id="achou">{query.get('q')}</p>}</Defer></section>\n`)
await put('src/pages/antes/quieta.server.tsx', `export default ()=><h1>Quieta</h1>\n`)
await put('src/pages/antes/index.server.tsx', `export default ()=><h1 id="casa">Casa</h1>\n`)
await put('src/pages/antes/comum.server.tsx', `${rt('Defer, cache, cookies')}import {count,counts} from '../../count.js'
  const versao=cache(async()=>count('versao-comum'),{key:'versao-comum',tags:['comum'],life:'hours'})
  export const metadata={title:'Comum'}
  export default async()=><section><h1 id="comum">Comum {await versao()}</h1><Defer fallback={<i id="espera">.</i>}>{()=><p id="quem">{cookies().get('nome')} {counts().versao??0}</p>}</Defer></section>\n`)
await put('src/pages/antes/toda.server.tsx', `export const metadata={title:'Toda'}\nexport const ensureStatic='navigation'\nexport default ()=><h1 id="toda">Toda</h1>\n`)
await put('src/pages/antes/minha.server.tsx', `${rt('Defer, connection, cookies, navigation, privateCache')}import {count} from '../../count.js'
  const nome=privateCache(async()=>cookies().get('nome')+' '+count('antes-minha'))
  export default ()=><section><h1 id="antes-minha">Minha</h1><Defer fallback={<i>.</i>}>{async()=><p id="guardada">{await nome()}</p>}</Defer>
  <Defer fallback={<i>.</i>}>{async()=>{await navigation();return <p id="depois">{await nome()} {count('antes-depois')}</p>}}</Defer>
  <Defer fallback={<i>.</i>}>{async()=>{await connection();return <p id="agora">{count('antes-agora')}</p>}}</Defer></section>\n`)
await put('src/pages/antes/nunca.server.tsx', `export const prefetch='force-disabled'\nexport default ()=><h1 id="nunca">Nunca</h1>\n`)
await put('src/pages/antes/nenhum.server.tsx', `export default ()=><h1 id="nenhum">Nenhum</h1>\n`)
await put('src/pages/antes/solta.server.tsx', `${rt('cookies')}export const instant=false\nexport default ()=><h1 id="solta">{cookies().get('nome')}</h1>\n`)
// Pages that are left keep their state.
await put('src/pages/viva/_layout.server.tsx', `${rt('Link, type Child')}export default ({children}:{children?:Child})=><main><nav><Link id="v-a" href="/viva">a</Link><Link id="v-q" href="/viva?q=1">q</Link>{['b','c','d','e'].map(x=><Link id={'v-'+x} href={'/viva/'+x}>{x}</Link>)}</nav>{children}</main>\n`)
await put('src/pages/viva/[letra].server.tsx', `export const generateStaticParams=()=>['b','c','d','e'].map(letra=>({letra}))\nexport default ({params}:{params:{letra:string}})=><h1 id={'pagina-'+params.letra}>{params.letra}</h1>\n`)
await put('src/pages/viva/nativa.client.tsx', `${rt('signal, effect')}const log=(text:string)=>{((window as unknown as {log?:string[]}).log??=[]).push(text)}
  export default function Nativa({nome}:{nome:string}){const n=signal(0)
  effect(()=>{const agora=n.get();log(nome+' liga '+agora);return ()=>log(nome+' desliga '+agora)})
  return <div><button id={nome} onClick={()=>n.set(n.get()+1)}>{n.bind(String)}</button></div>}\n`)
await put('src/pages/viva/reage.client.tsx', `/** @jsxRuntime automatic */\n/** @jsxImportSource react */
  import {reactComponent} from '@tessurix/react'\nimport {useRouter} from '@tessurix/react/navigation'\nimport {useEffect,useState} from 'react'
  const log=(text:string)=>{((window as unknown as {log?:string[]}).log??=[]).push(text)}
  function Conta({id}:{id:string}){const [n,set]=useState(0);useEffect(()=>{log(id+' liga');return ()=>log(id+' desliga')},[]);return <button id={id} onClick={()=>set(n+1)}>{n}</button>}
  export default reactComponent(function Reage(){const {bfcacheId}=useRouter();return <div><Conta id="reage"/><Conta key={bfcacheId} id="visita"/></div>})\n`)
await put('src/pages/viva/index.server.tsx', `${rt('Defer, cookies')}import Nativa from './nativa.client.js'\nimport Reage from './reage.client.js'\nimport {count} from '../../count.js'
  export default ()=><section><h1 id="pagina-a">a</h1><Nativa nome="nativa"/><Reage/><input id="campo" name="campo"/><details id="mais"><summary>Mais</summary>texto</details>
    <div id="caixa" style="height:50px;overflow:auto"><div style="height:500px">alto</div></div>
    <Defer fallback={<i>.</i>}>{()=><div id="viva-regiao"><b>{cookies().get('nome')??''} {count('viva')}</b><Nativa nome="tardia"/><textarea name="nota"></textarea></div>}</Defer></section>\n`)
await put('src/pages/fora/privada.server.tsx', `${rt('privateCache')}const x=privateCache(async()=>1)\n  export default async()=><h1>{await x()}</h1>\n`)
await put('src/pages/inteira.server.tsx', `${rt('Defer')}export default ()=><h1>Inteira <Defer>{async()=><b>mesmo</b>}</Defer></h1>\n`)
await put('src/pages/cofre.server.tsx', `export default ()=><h1>segredo</h1>\n`)
await put('src/pages/mudou.server.tsx', `${rt('Defer, cookies')}import {counts} from '../count.js'
  export default ()=><main><h1>Versão {counts().versao??0}</h1><Defer fallback={<i>...</i>}>{()=><p id="nome">{cookies().get('nome')??'ninguém'}</p>}</Defer></main>\n`)
await put('src/pages/api/controle.server.ts', `import {count,counts} from '../../count.js'
  import type {RouteContext} from '@tessurix/runtime'
  export const GET=async(request:Request,{revalidateTag}:RouteContext)=>{const url=new URL(request.url)
    if(url.searchParams.has('tag'))await revalidateTag(url.searchParams.get('tag')!)
    if(url.searchParams.has('soma'))count(url.searchParams.get('soma')!)
    return Response.json(counts())}\n`)
try {
  // ensureStatic stops the build before a page starts to depend on the request.
  for (const [value, body, message] of [
    ['navigation', "<h1>{cookies().get('x')}</h1>", /exige isso: cookies\(\)/],
    ['navigation', "<h1><Defer>{()=><b>{cookies().get('x')}</b>}</Defer></h1>", /uma parte depende da requisição/],
    ['sempre', '<h1/>', /ensureStatic needs/],
  ]) {
    await put('src/pages/exige.server.tsx', `${rt('Defer, cookies')}export const ensureStatic='${value}'\nexport default ()=>{void [Defer,cookies];return ${body}}\n`)
    const { status, stdout, stderr } = build()
    assert.notEqual(status, 0)
    assert.match(stdout + stderr, message)
  }
  await rm(join(app, 'src/pages/exige.server.tsx'))
  const { status, stdout, stderr } = build()
  const out = stdout + stderr
  assert.equal(status, 0, out)
  assert.match(out, /\/fora\/cookie não tem parte estática: cookies\(\) fora de <Defer>/)
  assert.match(out, /\/fora\/relogio não tem parte estática: um valor que muda/)
  assert.match(out, /\/fora\/privada não tem parte estática: privateCache\(\) fora de <Defer>/)
  assert.match(out, /\/fora\/solta não tem parte estática/)
  assert.match(out, /^ƒ \/fora\/cookie$/m)
  assert.match(out, /^◐ \/motivos$/m)
  assert.match(out, /^○ \/inteira$/m)
  // instant = false
  assert.doesNotMatch(out, /\/antes\/solta não/)
  assert.doesNotMatch(out, /\/(motivos|app|app\/lenta|app\/ajustes|inteira|mudou|painel|minha|viva|antes|titulo|titulo\/saida) não tem/)
  await serve('start', async (base, log) => {
    const get = async (path, headers = {}) => {
      const started = performance.now()
      const response = await fetch(base + path, { headers })
      const text = new TextDecoder()
      let html = '', first
      for await (const part of response.body) {
        first ??= performance.now() - started
        html += text.decode(part, { stream: true })
      }
      const [shell, rest = ''] = html.replace(/<style data-tx-css>.*?<\/style>/s, '').split('<template data-tx-shell></template>')
      return { status: response.status, cache: response.headers.get('x-tessurix-cache'), html, shell, rest, first, total: performance.now() - started }
    }
    const counts = () => fetch(base + '/api/controle').then((r) => r.json())
    {
      const page = await get('/app?q=azul', { cookie: 'nome=Ana' })
      assert.equal(page.cache, 'PARTIAL')
      // What is the same for everyone goes first, before the region that takes 400 ms.
      assert(page.total >= 390 && page.total - page.first >= 200, JSON.stringify([page.first, page.total]))
      for (const part of [/<h1>Loja/, /preço 1/, /id="fixa">fixa/, /id="fora">por fora/, /dentro espera/, /id="espera"/, /class="menu">\.\.\./]) assert.match(page.shell, part)
      assert.doesNotMatch(page.shell, /nunca aparece|Ana|azul/)
      for (const part of [/Ana/, /id="consulta">azul/, /id="dentro">azul/, /id="busca">azul/]) assert.match(page.rest, part)
      assert(page.html.endsWith('</html>'))
      // The build and this process are not the same, and nobody drew the page again.
      assert.doesNotMatch(page.html, /data-tx-again/)
      const other = await get('/app', { cookie: 'nome=Bia' })
      assert.equal(other.shell, page.shell)
      assert.match(other.rest, /Bia/)
      assert.doesNotMatch(other.html, /Ana|azul/)
    }
    {
      const { shell, rest } = await get('/motivos')
      const waiting = [...shell.matchAll(/data-espera="(\w+)"/g)].map(([, name]) => name)
      assert.deepEqual(waiting.sort(), ['arquivo', 'biscoito', 'conexao', 'curta', 'depois', 'io', 'locais', 'rede', 'relogio', 'sorteio', 'tudo', 'usuario'])
      assert.match(shell, /id="dentro">com io/)
      assert.match(shell, /id="comum">comum/)
      for (const name of waiting) assert.match(rest, new RegExp('<p id="' + name + '">[^<]+'), name)
    }
    {
      // Nothing depends on the request, so the page is a static one.
      const whole = await get('/inteira')
      assert.deepEqual([whole.cache, whole.rest], ['SSG', ''])
      assert.match(whole.html, /Inteira .*mesmo/)
      assert.match((await get('/fora/cookie', { cookie: 'nome=Ana' })).html, /<h1>Ana/)
      // Only who has a session sees it, even without anything of the visitor in it.
      const closed = await fetch(base + '/cofre', { redirect: 'manual' })
      assert.doesNotMatch(await closed.text(), /segredo/)
      assert([302, 303, 307, 401].includes(closed.status), String(closed.status))
      const waiting = await get('/app/ajustes')
      assert.match(waiting.shell, /carregando/)
      assert.match(waiting.rest, /Ajustes <!--sep-->de ninguém/)
    }
    {
      const { shell, rest, cache } = await get('/painel?q=azul')
      assert.equal(cache, 'PARTIAL')
      for (const part of [/id="onde"[^>]*>\/painel</, /equipe chegando/, />filtro</]) assert.match(shell, part)
      assert.match(rest, /id="equipe">sem equipe/)
      assert.match(rest, /id="filtro">azul/)
    }
    {
      const { shell, rest } = await get('/minha', { cookie: 'nome=Ana' })
      assert.doesNotMatch(shell, /Ana|cartão/)
      // Several regions read the same data, and it ran once.
      assert.match(rest.replaceAll('<!--sep-->', ''), /id="um">eu Ana 1\|eu Ana 1</)
      // Data of a visitor never enters the cache of everyone.
      assert.match(shell, /id="erro">privateCache\(\) does not work inside cache\(\)/)
      const marks = Object.fromEntries([...rest.matchAll(/<div data-tx-fill="([^"]+)"(?: data-tx-stale="(\d+) ([^"]+)")?><(?:p|b|div) id="(\w+)"/g)].map(([, key, seconds, edition, id]) => [id, { key, seconds, edition }]))
      assert.deepEqual(Object.entries(marks).map(([id, { seconds }]) => [id, seconds]).sort(), [['cartao', undefined], ['curto', '1'], ['um', '60'], ['vivo', undefined]])
      const { edition, key } = marks.um
      const less = await get('/minha', { cookie: 'nome=Ana', 'x-tessurix-have': edition + ':' + key + ',nada' })
      assert.match(less.rest, new RegExp('data-tx-mine="' + key + '"'))
      assert.doesNotMatch(less.rest, /id="um"/)
      assert.match(less.rest, /id="vivo"/)
      // With another shared part, everything comes.
      assert.match((await get('/minha', { 'x-tessurix-have': 'velha:' + key })).rest, /id="um"/)
    }
    {
      const page = await get('/titulo', { cookie: 'nome=Ana' })
      assert.equal(page.cache, 'PARTIAL')
      assert.match(page.shell, /Igual para todos/)
      assert.doesNotMatch(page.shell, /<title|Ana/)
      assert.match(page.rest, /<title>De Ana<\/title>.*name="description" content="&lt;Ana&gt;"/)
      // A robot that only reads the head waits for the whole of it.
      const robot = await get('/titulo', { cookie: 'nome=Ana', 'user-agent': 'Twitterbot/1.0' })
      assert.notEqual(robot.cache, 'PARTIAL')
      assert.match(robot.html, /<title>De Ana<\/title>.*<body>.*Igual para todos/s)
      assert.match((await get('/titulo', { cookie: 'nome=vai' })).rest, /http-equiv="refresh" content="0;url=\/minha\/outra"/)
      assert.match((await get('/titulo', { cookie: 'nome=some' })).rest, /content="noindex".*data-tx-again/)
      assert.match((await get('/titulo/saida')).rest, /http-equiv="refresh"/)
      // Without a shared part, the page does not wait for the metadata either.
      const slow = await get('/titulo/lento')
      assert.equal(slow.cache, null)
      assert(slow.total - slow.first > 150, JSON.stringify([slow.first, slow.total]))
      assert.match(slow.shell, /id="lento">ninguém/)
      assert.match(slow.rest, /<title>Lento/)
      assert.match((await get('/titulo/lento', { 'user-agent': 'Slackbot' })).html, /<title>Lento<\/title>.*<body>/s)
    }
    {
      const one = await get('/app/produto/1', { 'accept-language': 'pt' })
      assert.equal(one.cache, 'PARTIAL')
      assert.match(one.shell, /<title>Produto 1.*Produto 1/s)
      assert.match(one.rest, /id="idioma">pt/)
      // An address that the build did not know gets its shared part after the first visit.
      const first = await get('/app/produto/2')
      assert.match(first.html, /Produto 2/)
      assert.equal(first.cache, null)
      let next
      for (let i = 0; i < 40 && next?.cache !== 'PARTIAL'; i++) {
        await sleep(25)
        next = await get('/app/produto/2')
      }
      assert.equal(next.cache, 'PARTIAL')
      for (let i = 0; i < 3; i++) assert.equal((await get('/app/produto/x')).status, 404)
    }
    {
      // The data of the shared part refreshes it.
      const before = (await counts()).preco ?? 0
      await fetch(base + '/api/controle?tag=preco')
      const page = await get('/app')
      let fresh = page
      for (let i = 0; i < 40 && !fresh.shell.includes('preço ' + (before + 1)); i++) {
        await sleep(25)
        fresh = await get('/app')
      }
      assert.match(fresh.shell, new RegExp('preço ' + (before + 1)))
      assert.equal(fresh.cache, 'PARTIAL')
    }
    const browser = await launchBrowser()
    try {
      const context = await browser.newContext()
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
      const release = () => fetch(base + '/api/controle?soma=solta')
      // The HTML of a region arrives before its code, and until then a click does nothing.
      const press = async (selector) => {
        const old = await page.textContent(selector)
        for (let i = 0; i < 100 && (await page.textContent(selector)) === old; i++) {
          await page.click(selector)
          await sleep(20)
        }
      }
      await context.addCookies([{ name: 'nome', value: 'Ana', url: base }, { name: 'vez', value: '1', url: base }])
      await page.goto(base + '/app/lenta', { waitUntil: 'commit' })
      // The islands of the shared part work before the page ends.
      await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
      await page.click('#moldura')
      assert.equal(await page.textContent('#moldura'), '1')
      assert.equal(await page.locator('#espera').count(), 1)
      await release()
      await page.waitForSelector('#fim')
      const menu = () => page.textContent('.menu')
      assert.equal(await menu(), 'Ana0')
      await press('#menu')
      assert.equal(await menu(), 'Ana1')
      // The layout stays, with the state of its islands, also in the region whose data changed.
      await page.click('#ir-produto')
      await page.waitForSelector('#idioma')
      assert.deepEqual([await page.textContent('#moldura'), await menu()], ['1', 'Ana1'])
      await context.addCookies([{ name: 'nome', value: 'Bia', url: base }])
      await page.click('#ir-inicio')
      await page.waitForSelector('#consulta')
      await page.waitForFunction(() => document.querySelector('.menu').textContent === 'Bia1')
      await press('#menu')
      assert.deepEqual([await page.textContent('#moldura'), await menu()], ['1', 'Bia2'])
      // Leaving before the region arrives does not lose the one of the layout.
      await context.addCookies([{ name: 'vez', value: '2', url: base }])
      await page.click('#ir-lenta')
      await page.waitForSelector('#espera')
      await page.click('#ir-produto')
      await page.waitForSelector('#idioma')
      await release()
      assert.equal(await menu(), 'Bia2')
      await page.goto(base + '/painel?q=azul')
      await page.waitForSelector('#equipe')
      await page.waitForFunction(() => document.querySelector('#filtro')?.textContent === 'azul')
      assert.equal(await page.textContent('#onde'), '/painel')
      const visit = (value) => page.context().addCookies([{ name: 'nome', value, url: base }])
      const head = () => page.evaluate(() => [document.title, document.head.querySelectorAll('title').length, document.head.querySelector('meta[name=description]')?.content, document.querySelectorAll('meta[name=description]').length, document.querySelectorAll('[data-tx-late]').length])
      await visit('Ana')
      await page.goto(base + '/titulo')
      await page.waitForFunction(() => document.title === 'De Ana' && !document.querySelector('[data-tx-late]'))
      assert.deepEqual(await head(), ['De Ana', 1, '<Ana>', 1, 0])
      await page.click('#ir-lento')
      await page.waitForFunction(() => document.title === 'Lento')
      await visit('Bia')
      await page.click('#ir-titulo')
      await page.waitForFunction(() => document.title === 'De Bia')
      assert.deepEqual(await head(), ['De Bia', 1, '<Bia>', 1, 0])
      // A redirect after the answer started, in a region, in the metadata of a navigation and of a document.
      await page.click('#ir-saida')
      await page.waitForURL(base + '/minha/outra')
      await visit('vai')
      await page.goto(base + '/titulo/lento')
      await page.waitForFunction(() => document.title === 'Lento')
      await page.click('#ir-titulo')
      await page.waitForURL(base + '/minha/outra')
      // The page is not there for this visitor. The answer of the server takes its place, once.
      for (const [value, text] of [['some', 'Página não encontrada'], ['quebra', 'Erro interno']]) {
        await visit(value)
        await page.goto(base + '/titulo')
        await page.waitForFunction((text) => document.body.textContent.includes(text), text)
        assert.match(errors.pop() ?? '', value === 'some' ? /404/ : /500/)
        assert.deepEqual(errors, [])
      }
      await visit('Bia')
      {
        // Links show the shared part before the server answers.
        const context = await browser.newContext()
        await context.addCookies([{ name: 'nome', value: 'Bia', url: base }])
        const page = await context.newPage()
        const answers = new Map()
        let free
        let gate
        const hold = () => {
          gate = new Promise((resolve) => {
            free = resolve
          })
        }
        await page.route('**/antes/**', async (route) => {
          const early = route.request().headers()['x-tessurix-prefetch']
          if (!early && gate) await gate
          await route.continue()
        })
        page.on('response', (response) => {
          const { pathname } = new URL(response.url())
          const early = response.request().headers()['x-tessurix-prefetch']
          if (pathname.startsWith('/antes/')) answers.set((early ?? 'pedido') + ' ' + pathname.slice(7), [response.status(), response.headers()['x-tessurix-cache'], response.headers()['x-tessurix-shell']])
        })
        await page.goto(base + '/antes')
        const seen = (name) => assert.doesNotReject(async () => {
          for (let i = 0; !answers.has(name); i++) {
            if (i > 200) throw Error('Sem ' + name)
            await new Promise((resolve) => setTimeout(resolve, 25))
          }
        })
        for (const name of ['shell comum', 'shell toda', 'full minha', 'shell nunca', 'full solta', 'shell busca']) await seen(name)
        await page.waitForTimeout(200)
        assert.deepEqual([...answers].sort(), [
          ['full minha', [200, 'PARTIAL', undefined]],
          ['full solta', [200, undefined, undefined]],
          ['shell busca', [200, 'SHELL', undefined]],
          ['shell comum', [200, 'SHELL', undefined]],
          ['shell nunca', [204, undefined, undefined]],
          ['shell toda', [200, 'SSG', undefined]],
        ])
        const open = async (name) => {
          hold()
          await page.click('#i-' + name)
          await page.waitForSelector('#' + (name === 'minha' ? 'antes-minha' : name))
        }
        await open('comum')
        assert.equal(await page.textContent('#comum'), 'Comum 1')
        assert.equal(await page.title(), 'Comum')
        assert.equal(await page.locator('#espera').count(), 1)
        assert.equal(await page.locator('#quem').count(), 0)
        free()
        await page.waitForSelector('#quem')
        assert.equal(await page.textContent('#quem'), 'Bia 0')
        assert.deepEqual(answers.get('pedido comum'), [200, 'PARTIAL', 'same'])
        // A form shows the same part, whatever the visitor typed.
        await page.fill('#f-busca input', 'chá')
        hold()
        await page.click('#f-busca button')
        await page.waitForSelector('#procurando')
        assert.equal(await page.locator('#achou').count(), 0)
        free()
        await page.waitForSelector('#achou')
        assert.equal(await page.textContent('#achou'), 'chá')
        assert.equal(new URL(page.url()).search, '?q=ch%C3%A1')
        assert.deepEqual(answers.get('pedido busca'), [200, 'PARTIAL', 'same'])
        await open('toda')
        free()
        await page.waitForFunction(() => document.title === 'Toda' && document.activeElement?.id === 'toda')
        assert.deepEqual(answers.get('pedido toda'), [200, 'SSG', 'same'])
        // The data of the visitor also came. What asks for the click did not.
        await open('minha')
        await page.waitForSelector('#guardada')
        assert.equal(await page.textContent('#guardada'), 'Bia 1')
        assert.equal(await page.locator('#depois,#agora').count(), 0)
        free()
        await page.waitForSelector('#agora')
        await page.waitForSelector('#depois')
        assert.equal(await page.textContent('#guardada'), 'Bia 1')
        assert.equal(await page.textContent('#agora'), '1')
        assert.match(await page.textContent('#depois'), / 1$/)
        // Without a shared part, the whole page came.
        hold()
        await page.click('#i-cookie')
        await page.waitForSelector('#solta')
        free()
        assert.equal(await page.textContent('#solta'), 'Bia')
        assert(!answers.has('pedido solta'))
        // The shared part changed after the link brought it.
        await open('casa')
        free()
        // The count of the server starts after the one of the build.
        for (let i = 0; i < 2; i++) {
          await context.request.get(base + '/api/controle?tag=comum')
          await context.request.get(base + '/antes/comum')
        }
        await page.click('#i-comum')
        await page.waitForFunction(() => document.getElementById('comum')?.textContent === 'Comum 2' && document.getElementById('quem'))
        // The mark leaves when the answer ends, right after its last part.
        await page.waitForFunction(() => !document.querySelector('[aria-busy]'))
        for (const name of ['nunca', 'nenhum']) {
          gate = undefined
          await page.click('#i-' + name)
          await page.waitForSelector('#' + name)
        }
        assert(!answers.has('shell nenhum'))
        // Nobody gets a page that asks for the login.
        const locked = await context.request.get(base + '/cofre', { headers: { 'x-tessurix-prefetch': 'shell' }, maxRedirects: 0 })
        assert.doesNotMatch(await locked.text(), /segredo/)
        await context.close()
      }
      {
        const asked = []
        page.on('request', (request) => new URL(request.url()).pathname === '/viva' && !request.headers()['x-tessurix-prefetch'] && asked.push(request.url()))
        await page.goto(base + '/viva')
        await page.waitForSelector('#tardia')
        for (const id of ['#nativa', '#reage', '#visita', '#tardia']) await press(id)
        await page.fill('#campo', 'escrito')
        await page.fill('textarea', 'anotado')
        await page.click('summary')
        await page.evaluate(() => { document.getElementById('caixa').scrollTop = 120 })
        await page.waitForTimeout(100)
        const read = () => page.evaluate(() => [...['nativa', 'reage', 'visita', 'tardia'].map((id) => document.getElementById(id).textContent), document.getElementById('campo').value, document.querySelector('textarea').value, document.getElementById('mais').open])
        const region = () => page.evaluate(() => document.querySelector('#viva-regiao b').textContent)
        const log = () => page.evaluate(() => window.log.splice(0))
        const go = async (letter) => {
          await page.click('#v-' + letter)
          await page.waitForSelector('#pagina-' + letter)
        }
        const all = ['1', '1', '1', '1', 'escrito', 'anotado', true]
        assert.deepEqual(await read(), all)
        await log()
        const before = await region()
        await go('b')
        // The page leaves the document, and its effects stop.
        assert.equal(await page.locator('#nativa').count(), 0)
        assert.deepEqual((await log()).sort(), ['nativa desliga 1', 'reage desliga', 'tardia desliga 1', 'visita desliga'])
        asked.length = 0
        await page.goBack()
        await page.waitForSelector('#pagina-a')
        assert.deepEqual(await read(), all)
        assert.equal(await region(), before)
        assert.equal(await page.evaluate(() => document.getElementById('caixa').scrollTop), 120)
        assert.deepEqual((await log()).sort(), ['nativa liga 1', 'reage liga', 'tardia liga 1', 'visita liga'])
        // Nothing was asked to the server.
        assert.deepEqual(asked, [])
        await press('#nativa')
        await page.goForward()
        await page.waitForSelector('#pagina-b')
        // A link brings new data to the same state. bfcacheId starts its component again.
        await log()
        await go('a')
        await page.waitForSelector('#tardia')
        assert.equal(asked.length, 1)
        assert.deepEqual(await read(), ['2', '1', '0', '1', 'escrito', 'anotado', true])
        assert.notEqual(await region(), before)
        assert.deepEqual((await log()).filter((text) => !text.startsWith('visita')).sort(), ['nativa liga 2', 'reage liga', 'tardia liga 1'])
        // Another query is the same page.
        await page.click('#v-q')
        await page.waitForURL(base + '/viva?q=1')
        await page.waitForSelector('#tardia')
        assert.deepEqual((await read()).slice(0, 3), ['2', '1', '0'])
        await go('b')
        // After a change of the data the server answers again, and the state stays.
        await page.evaluate(() => document.dispatchEvent(new Event('tessurix:changed')))
        asked.length = 0
        await page.goBack()
        await page.waitForSelector('#tardia')
        assert.equal(asked.length, 1)
        assert.deepEqual((await read()).slice(0, 2), ['2', '1'])
        // Only the last three pages stay.
        for (const [letters, state] of [[['b', 'c', 'd', 'a'], ['2', '1']], [['b', 'c', 'd', 'e', 'a'], ['0', '0']]]) {
          for (const letter of letters) await go(letter)
          await page.waitForSelector('#tardia')
          assert.deepEqual((await read()).slice(0, 2), state)
        }
      }
      await page.goto(base + '/minha')
      await page.waitForSelector('#vivo')
      await page.waitForSelector('#curto')
      await page.waitForSelector('#cartao')
      await press('#somar')
      const show = async () => {
        await page.waitForSelector('#um')
        await page.waitForSelector('#vivo')
        await page.waitForSelector('#curto')
        return Object.fromEntries(await page.evaluate(() => ['um', 'vivo', 'curto'].map((id) => [id, document.getElementById(id).textContent])))
      }
      const first = await show()
      assert.match(first.um, /1$/)
      const leave = async () => {
        await page.click('#ir-b')
        await page.waitForSelector('#outra')
      }
      await leave()
      await sleep(1100)
      await page.click('#ir-a')
      const second = await show()
      // The same data, and the island keeps its state.
      assert.equal(second.um, first.um)
      assert.notEqual(second.vivo, first.vivo)
      assert.notEqual(second.curto, first.curto)
      await press('#somar')
      assert.equal((await show()).um, first.um.replace(/1$/, '2'))
      await leave()
      await page.evaluate(() => document.dispatchEvent(new Event('tessurix:changed')))
      await page.click('#ir-a')
      assert.notEqual((await show()).um, second.um)
      // The shared part got old without a tag: the browser asks for the page once more.
      await page.goto(base + '/mudou')
      assert.equal(await page.textContent('#nome'), 'Bia')
      await fetch(base + '/api/controle?soma=versao')
      await page.goto(base + '/mudou')
      await page.waitForFunction(() => document.querySelector('h1').textContent === 'Versão 1' && document.querySelector('#nome')?.textContent === 'Bia')
      assert.deepEqual(errors, [])
      {
        // instant(): the data waits while the test looks at what a visitor sees first.
        const context = await browser.newContext({ baseURL: base })
        await context.addCookies([{ name: 'nome', value: 'Ana', url: base }])
        const page = await context.newPage()
        const { instant } = await import(pathToFileURL(join(app, 'node_modules/@tessurix/runtime/dist/playwright.js')))
        const settled = (key) => page.waitForFunction((key) => performance.getEntriesByName(key).length > 0, key)
        await assert.rejects(instant(page, async () => {}), /baseURL/)
        assert.equal(await instant(page, async () => {
          await page.goto('/antes/minha', { waitUntil: 'commit' })
          await page.waitForSelector('#antes-minha')
          await sleep(300)
          assert.equal(await page.locator('#guardada, #agora').count(), 0)
          return 'visto'
        }, { baseURL: base }), 'visto')
        await page.waitForSelector('#agora')
        await page.goto('/antes')
        await settled('tessurix:boot')
        await page.waitForLoadState('networkidle')
        await instant(page, async () => {
          await page.click('#i-comum')
          await page.waitForSelector('#comum')
          await sleep(300)
          assert.equal(await page.locator('#quem').count(), 0)
        })
        await page.waitForSelector('#quem')
        // A page without a static part does not appear, and the check of the test fails.
        // The navigation that gave up may still arrive, so it stays in its own tab.
        const other = await context.newPage()
        await assert.rejects(instant(other, () => other.goto('/antes/solta', { timeout: 700 }), { baseURL: base }), /Timeout/)
        await other.close()
        await page.goto('/antes/solta')
        assert.equal(await page.textContent('#solta'), 'Ana')
        assert.equal((await fetch(base + '/_tessurix/instant?hold=x', { method: 'POST' })).status, 400)
        await context.close()
      }
    } finally {
      await browser.close()
    }
    // The page that fails on purpose is reported.
    assert.match(log(), /metadados quebrados/)
    assert.doesNotMatch(log().replaceAll('Error: metadados quebrados', ''), /failed|Error/)
  })
  // While developing, the same page arrives complete, with the regions of the visitor.
  await serve('dev', async (base, log) => {
    const page = await fetch(base + '/app', { headers: { cookie: 'nome=Dev' } }).then((r) => r.text())
    assert.match(page, /Dev/, log())
    assert.match(page, /preço/)
    assert.equal((await fetch(base + '/app/produto/7')).status, 200)
    const at = (path) => fetch(base + '/_tessurix/dev?path=' + path).then((r) => r.json()).then(({ route }) => [route.kind, route.why])
    // What a page does is known after somebody opens it.
    assert.deepEqual(await at('/fora/cookie'), ['unbuilt', undefined])
    for (const path of ['/fora/cookie', '/antes/solta']) assert.equal((await fetch(base + path)).status, 200)
    assert.deepEqual(await at('/fora/cookie'), ['dynamic', 'cookies()'])
    assert.deepEqual(await at('/antes/solta'), ['dynamic', undefined])
    assert.deepEqual(await at('/app'), ['partial', undefined])
    // The indicator says which page keeps the visitor waiting, and what does it.
    const browser = await launchBrowser()
    const view = await browser.newPage()
    const said = []
    view.on('console', (message) => message.type() === 'info' && said.push(message.text()))
    await view.goto(base + '/fora/cookie')
    await view.locator('tessurix-dev[data-waits]').waitFor()
    assert.deepEqual(said.filter((text) => text.startsWith('[tessurix]')), ['[tessurix] /fora/cookie não mostra nada antes dos dados: cookies() fora de <Defer>. Se é o esperado, exporte instant = false na página.'])
    await browser.close()
    assert.doesNotMatch(log(), /failed|Error/)
  })
  // The function of Vercel carries the shared parts.
  const vercel = build({}, '--vercel')
  assert.equal(vercel.status, 0, vercel.stdout + vercel.stderr)
  const folder = join(app, '.vercel/output/functions/tessurix.func')
  assert((await readdir(join(folder, '.tessurix'))).some((name) => name.endsWith('.shell')))
  const code = `const {createServer}=await import('node:http');const {handler}=JSON.parse(await (await import('node:fs/promises')).readFile('.vc-config.json','utf8'))
    const server=createServer((await import((await import('node:url')).pathToFileURL(handler).href)).default).listen(0,'127.0.0.1',async()=>{
      const response=await fetch('http://127.0.0.1:'+server.address().port+'/app',{headers:{cookie:'nome=Nuvem'}})
      console.log(response.headers.get('x-tessurix-cache'),/Nuvem/.test(await response.text()));process.exit()})`
  const env = Object.fromEntries(Object.entries({ ...process.env, VERCEL_URL: 'demo.example' }).filter(([name]) => !name.startsWith('TESSURIX_')))
  const answer = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: folder, encoding: 'utf8', env, timeout: 30000, windowsHide: true })
  assert.match(answer.stdout, /PARTIAL true/, answer.stdout + answer.stderr)
  if (process.env.TESSURIX_REDIS_URL)
    // The data that one process invalidates refreshes the shared part of the other one.
    await serve('start', (a) =>
      serve('start', async (b) => {
        const price = async (base) => /preço (\d+-\d+)/.exec((await fetch(base + '/app').then((r) => r.text())).split('data-tx-shell')[0])[1]
        const old = await price(b)
        assert.equal(await price(a), old)
        await fetch(a + '/api/controle?soma=preco')
        await fetch(a + '/api/controle?tag=preco')
        let next
        for (let i = 0; i < 80 && (next === undefined || next === old); i++) {
          await sleep(25)
          next = await price(b)
        }
        assert.notEqual(next, old)
      }),
    )
  console.log('Partial: shared part, regions, reasons, new addresses, tags, layouts and old parts OK')
} finally {
  await remove()
}
