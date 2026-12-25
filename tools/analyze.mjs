// tessurix analyze: which files each page sends to the browser, and what is inside them.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const size = (bytes) => (bytes / 1024).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' KB'
const safe = (text) => String(text).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt() + ';')
const sorted = (object) => Object.entries(object).sort(([, a], [, b]) => b - a)

export function summary({ pages }) {
  const rows = pages.map(({ path, files, gzip }) => [path, size(gzip), String(files.length)]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const head = ['Página', 'JavaScript (gzip)', 'Arquivos']
  const width = head.map((name, i) => Math.max(name.length, ...rows.map((row) => row[i].length)))
  return [head, ...rows].map(([path, total, count]) => path.padEnd(width[0]) + '  ' + total.padStart(width[1]) + '  ' + count.padStart(width[2])).join('\n')
}
function html({ pages, files, version }) {
  const largest = Math.max(1, ...Object.values(files).map(({ bytes }) => bytes))
  const section = ([name, { bytes, gzip, modules, later, of }]) => `<details id="${safe(name)}"><summary><b>${safe(of ?? (name === 'navigation.js' ? 'Tessurix: navegação' : 'Código compartilhado'))}</b> <code>${safe(name)}</code> ${size(gzip)} gzip · ${size(bytes)}<i style="width:${((bytes / largest) * 100).toFixed(1)}%"></i></summary>
<table><thead><tr><th scope="col">Módulo<th scope="col">Tamanho<th scope="col">Parte</thead><tbody>${sorted(modules).map(([module, part]) => `<tr><td>${safe(module)}<td>${size(part)}<td>${((part / bytes) * 100).toFixed(1)}%`).join('')}</table>${later.length ? '<p>Carrega depois: ' + later.map(link).join(', ') : ''}</details>`
  const link = (name) => `<a href="#${safe(name)}">${safe(files[name]?.of ?? name)}</a>`
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>JavaScript do projeto</title>
<style>:root{color-scheme:light dark}body{font:15px/1.5 system-ui,sans-serif;max-width:70rem;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:.3rem .6rem;border-bottom:1px solid #8884;overflow-wrap:anywhere;vertical-align:top}th:nth-child(2),td:nth-child(2),th:nth-child(3),td:nth-child(3){text-align:right;white-space:nowrap}details{border:1px solid #8884;border-radius:6px;margin:.5rem 0;padding:.5rem .8rem}summary{cursor:pointer}summary i{display:block;height:4px;border-radius:2px;background:#2563eb;margin-top:.3rem}#paginas td:nth-child(3){text-align:left;white-space:normal}#paginas th:nth-child(3){text-align:left}</style>
<h1>JavaScript do projeto</h1><p>Tessurix ${safe(version)}. Uma ilha só é carregada quando aparece ou é usada, conforme <code>hydrateOn</code>.
<table id="paginas"><thead><tr><th scope="col">Página<th scope="col">gzip<th scope="col">Arquivos</thead><tbody>${[...pages].sort((a, b) => b.gzip - a.gzip).map((page) => `<tr><td>${safe(page.path)}<br><small>${safe(page.file)}</small><td>${size(page.gzip)}<td>${page.files.map(link).join(', ')}`).join('')}</table>
<h2>Arquivos</h2>${Object.entries(files).sort(([, a], [, b]) => b.gzip - a.gzip).map(section).join('\n')}
<script>const open=()=>{const el=document.getElementById(decodeURIComponent(location.hash.slice(1)));if(el){el.open=true;el.scrollIntoView()}};addEventListener('hashchange',open);open()</script></html>`
}
/** Saves the numbers and a page that opens without a server. */
export async function writeAnalysis(root, name, data) {
  if (!/^[\w][\w.-]*$/.test(name)) throw Error('Nome inválido em --snapshot: ' + name)
  const folder = join(root, '.tessurix/analyze', name)
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'data.json'), JSON.stringify(data, null, 2))
  await writeFile(join(folder, 'index.html'), html(data))
  return pathToFileURL(join(folder, 'index.html')).href
}
