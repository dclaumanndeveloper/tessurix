// tessurix.loaders runs the loaders of webpack, and an SVG can be imported as a component, in the pages and in the islands.
import assert from 'node:assert/strict'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'
import { loaderRules } from './ssr/build-loaders.mjs'

for (const [value, message] of [
  [[], /needs an object/],
  [{ '*.x': 'a' }, /needs a list of loaders/],
  [{ '*.x': [{ options: {} }] }, /name of each loader/],
  [{ '*.x': { loaders: ['a'], as: '*.css' } }, /unknown "as"/],
  [{ '*.x': { loaders: ['a'], as: '*.js', type: 'text' } }, /not both/],
  [{ '*.x': { loaders: ['a'], type: 'outro' } }, /unknown type/],
  [{ '*.x': { loaders: ['a'], type: 'asset' } }, /no loaders with the type asset/],
  [{ '*.x': { loaders: ['a'], condition: 'mobile' } }, /unknown condition/],
  [{ '*.x': { loaders: ['a'], condition: { size: '1' } } }, /unknown condition/],
])
  assert.throws(() => loaderRules(value), message)

const react = JSON.parse(await readFile('package.json', 'utf8')).devDependencies
const { app, cli, put, build, serve, remove } = await installedApp('loaders', { '@types/node': '^24', '@tessurix/react': '', react: react.react, 'react-dom': react['react-dom'], '@types/react': react['@types/react'], '@types/react-dom': react['@types/react-dom'] })
const browser = await launchBrowser()
try {
  await rm(join(app, 'src/pages/index.tsx'))
  const pkg = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
  pkg.tessurix = {
    ...pkg.tessurix,
    loaders: {
      '*.dados': { loaders: ['./loaders/junta.cjs', { loader: './loaders/linhas.mjs', options: { separador: '=' } }], as: '*.json' },
      '*.lado': [
        { condition: 'browser', loaders: ['./loaders/lado.cjs'], as: '*.js' },
        { condition: { not: 'browser' }, loaders: [{ loader: './loaders/lado.cjs', options: { nome: 'servidor' } }], as: '*.js' },
      ],
      '*.aviso': { loaders: ['loader-de-texto'], type: 'text' },
      'src/marcados/**/*.ts': { condition: { content: '__VERSAO__' }, loaders: ['./loaders/versao.cjs'] },
    },
  }
  await put('package.json', JSON.stringify(pkg))
  // The chain runs from the last to the first, and a loader may answer later.
  await put('loaders/linhas.mjs', `export default function(source){const {separador}=this.getOptions();const done=this.async();this.addDependency(this.context+'/extra.txt');this.fs.readFile(this.context+'/extra.txt','utf8',(error,extra)=>done(error,JSON.stringify((source+extra).trim().split('\\n').map(line=>line.split(separador)))))}`)
  await put('loaders/junta.cjs', `module.exports=function(source){if(!this.resourcePath.endsWith('src'+require('node:path').sep+'lista.dados'))throw Error('caminho '+this.resourcePath);return JSON.stringify(Object.fromEntries(JSON.parse(source)))}`)
  await put('loaders/lado.cjs', `module.exports=()=>{throw Error('a parada vem antes')}\nmodule.exports.pitch=function(){return 'export const lado='+JSON.stringify(this.query.nome??this.target)}`)
  await put('loaders/versao.cjs', `module.exports=function(source){this.callback(null,source.replace('__VERSAO__',"'v7'"))}`)
  await put('node_modules/loader-de-texto/package.json', '{"name":"loader-de-texto","version":"1.0.0","main":"i.js"}')
  await put('node_modules/loader-de-texto/i.js', `exports.__esModule=true;exports.default=function(source){return Buffer.from(source.toString('utf8').toUpperCase())};exports.raw=true`)
  await put('src/lista.dados', 'um=1\ndois=2\n')
  await put('src/extra.txt', 'extra=3')
  await put('src/onde.lado', '')
  await put('src/a.aviso', 'olá')
  await put('src/marcados/versao.ts', `export const versao: string = __VERSAO__\ndeclare const __VERSAO__: string\n`)
  await put('src/desenhos/marca.svg', `<?xml version="1.0" encoding="UTF-8"?>
<!-- feito em um programa -->
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:x="http://x.example" version="1.1" viewBox="0 0 24 24" width="24" height="24" fill="none" x:nome="1">
  <defs><style>.a{fill:rgb(1, 2, 3);} .a, .b { stroke-width : 2 }</style>
    <linearGradient id="cor"><stop offset="0" stop-color="#fff"/></linearGradient></defs>
  <x:grupo><path d="M9 9"/></x:grupo>
  <rect class="a" width="10" height="10" id="caixa"/>
  <circle class="b fica" cx="12" cy="12" r="4" fill="url(#cor)" stroke-linecap="round"/>
  <use xlink:href="#caixa"/>
  <text x="1">A &amp; B</text>
  <animate attributeName="opacity" values="0;1" dur="1s"/>
</svg>`)
  await put('src/contas/index.ts', 'export const soma=(a:number,b:number)=>a+b')
  await put('src/estilos.module.css', '.caixa{color:rgb(4,5,6)}')
  await put('src/pages/ilha.client.tsx', `import{h,signal}from'@tessurix/runtime'
import{lado}from'../onde.lado'
import Marca from'@/desenhos/marca.svg?component'
export default function Ilha(){const texto=signal('');return <button id="ilha" onClick={()=>texto.set(lado+' 1')}><Marca class="na-ilha"/>{texto}</button>}`)
  await put('src/pages/moldura.client.tsx', `/** @jsxRuntime automatic */
/** @jsxImportSource react */
import{useState}from'react'
import{reactComponent}from'@tessurix/react'
import Marca from'../desenhos/marca.svg?react'
import Icone from'../desenhos/marca.svg?react&icon'
function Moldura(){const[vezes,mais]=useState(0);return <button id="react" onClick={()=>mais(vezes+1)}><Marca className="em-react" title="Marca" data-n={vezes}/><Icone/>{vezes}</button>}
export default reactComponent(Moldura)`)
  await put('src/pages/index.server.tsx', `import{h}from'@tessurix/runtime'
import lista from'../lista.dados'
import aviso from'../a.aviso'
import foto from'@/desenhos/marca.svg'
import{soma}from'@/contas'
import estilos from'@/estilos.module.css'
import Marca from'../desenhos/marca.svg?component&icon'
import{lado}from'../onde.lado'
import{versao}from'../marcados/versao'
import Ilha from'@/pages/ilha.client'
import Moldura from'./moldura.client'
export const metadata={title:'Loaders',description:'Loaders'}
export default()=><main><p id="lista">{JSON.stringify(lista)}</p><p id="aviso">{aviso.trim()}</p><p id="lado">{lado}</p><p id="versao" class={estilos.caixa}>{versao}{soma(1,1)}</p><p id="foto">{foto.src}</p><Marca class="na-pagina" title="Início"/><Ilha/><Moldura/></main>`)

  const built = build()
  assert.equal(built.status, 0, built.stdout + built.stderr)
  await put('src/soma.test.ts', `import assert from 'node:assert/strict'\nimport{test}from'node:test'\nimport{soma}from'@/contas'\ntest('soma',()=>assert.equal(soma(2,3),5))`)
  const tested = spawnSync(process.execPath, [cli, 'test'], { cwd: app, encoding: 'utf8' })
  assert.equal(tested.status, 0, tested.stdout + tested.stderr)
  const check = async (base, log) => {
    const errors = []
    const context = await browser.newContext({ locale: 'pt-BR' })
    const page = await context.newPage()
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !/favicon/.test(message.location().url) && errors.push(message.text()))
    await page.goto(base)
    await page.waitForFunction(() => performance.getEntriesByName('tessurix:boot').length)
    const text = (id) => page.locator('#' + id).textContent()
    assert.deepEqual(JSON.parse(await text('lista')), { um: '1', dois: '2', extra: '3' })
    assert.deepEqual([await text('aviso'), await text('lado'), await text('versao')], ['OLÁ', 'servidor', 'v72'])
    assert.equal(await page.locator('#versao').evaluate((el) => getComputedStyle(el).color), 'rgb(4, 5, 6)')
    assert.match(await text('foto'), /^\/_media\/marca\.\w+\.svg$/)
    await page.locator('#ilha').click()
    await page.locator('#react').click()
    const clicked = () => document.querySelector('#ilha').textContent.endsWith('web 1') && document.querySelector('.em-react').dataset.n === '1'
    await page.waitForFunction(clicked, undefined, { timeout: 8000 }).catch(async () => assert.fail(errors.join('\n') + (await page.locator('main').innerHTML()) + log()))
    const drawn = await page.evaluate(() =>
      ['.na-pagina', '.na-ilha', '.em-react'].map((name) => {
        const svg = document.querySelector(name)
        const [rect, circle] = [svg.querySelector('rect'), svg.querySelector('circle')]
        return {
          title: svg.querySelector(':scope > title')?.textContent,
          size: svg.getAttribute('width'),
          fill: getComputedStyle(rect).fill,
          stroke: getComputedStyle(circle).strokeWidth,
          kept: circle.getAttribute('class'),
          cap: circle.getAttribute('stroke-linecap'),
          found: [circle.getAttribute('fill').slice(5, -1), svg.querySelector('use').getAttribute('href').slice(1)].map((id) => !!document.getElementById(id) && id.startsWith('s')),
          text: svg.querySelector('text').textContent,
          names: svg.getAttributeNames().filter((name) => name.includes(':')),
          tags: svg.querySelectorAll('*').length,
        }
      }))
    const same = { fill: 'rgb(1, 2, 3)', stroke: '2px', kept: 'fica', cap: 'round', found: [true, true], text: 'A & B', names: [] }
    assert.deepEqual(drawn, [
      { title: 'Início', size: '1em', ...same, tags: 9 },
      { title: undefined, size: '24', ...same, tags: 8 },
      { title: 'Marca', size: '24', ...same, tags: 9 },
    ].map(({ title, size, ...rest }) => ({ title, size, ...rest })), log())
    assert.deepEqual(errors, [], log())
    return page
  }
  await serve('start', async (base, log) => {
    await (await check(base, log)).close()
  })
  await serve('dev', async (base, log) => {
    const page = await check(base, log)
    const until = async (id, text) => {
      for (let n = 0; n < 150; n++) {
        if ((await page.locator('#' + id).textContent({ timeout: 5000 }).catch(() => '')).includes(text)) return
        await sleep(200)
      }
      assert.fail(id + ' did not get ' + text + '\n' + log())
    }
    // The file, another one that the loader read, and the loader itself.
    await writeFile(join(app, 'src/lista.dados'), 'um=10\ndois=2\n')
    await until('lista', '"um":"10"')
    await writeFile(join(app, 'src/extra.txt'), 'extra=30')
    await until('lista', '"extra":"30"')
    await writeFile(join(app, 'loaders/versao.cjs'), `module.exports=(source)=>source.replace('__VERSAO__',"'v8'")`)
    await until('versao', 'v8')
    await page.close()
  })
  for (const [text, message] of [
    ['<svg><style>.a > .b{fill:red}</style></svg>', /marca\.svg cannot be a component: its <style> has the selector/],
    ['<svg><script>1</script></svg>', /it has a <script>/],
    ['<svg><g></svg>', /closes nothing/],
  ]) {
    await put('src/desenhos/marca.svg', text)
    const failed = build()
    assert.notEqual(failed.status, 0)
    assert.match(failed.stdout + failed.stderr, message)
  }
} finally {
  await browser.close()
  await remove()
}
console.log('OK · loaders do webpack e desenhos como componentes')
