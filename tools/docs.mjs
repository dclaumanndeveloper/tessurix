// Static site of the guides, in .tessurix/docs. Reads only the Markdown that the guides use,
// so it needs no package. Fails on a broken link between guides.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const guides = [
  ['FUNDAMENTOS.md', 'Fundamentos'],
  ['APLICACOES.md', 'Aplicações'],
  ['DESEMPENHO.md', 'Desempenho'],
  ['LOGIN.md', 'Login'],
  ['IDIOMAS.md', 'Idiomas'],
  ['TEXTOS.md', 'Textos'],
  ['FERRAMENTAS.md', 'Ferramentas'],
  ['REACT.md', 'React'],
  ['PAGES.md', 'Aplicação React'],
  ['MIGRACAO.md', 'Migração'],
  ['PARIDADE.md', 'Paridade com o Next.js'],
  ['ESTADO.md', 'Estado'],
  ['CONSULTAS.md', 'Consultas'],
  ['FORMULARIOS.md', 'Formulários'],
  ['NAVEGADOR.md', 'Utilitários do navegador'],
  ['MIUDOS.md', 'Identificadores, cookies, texto, .env e campos'],
  ['FUNCOES.md', 'Funções pequenas'],
  ['PECAS.md', 'Componentes pequenos'],
  ['LOJAS.md', 'Lojas e dados'],
  ['CAMPOS.md', 'Máscaras, cores, datas e recortes'],
  ['DATAS.md', 'Datas'],
  ['AVISOS.md', 'Avisos na tela'],
  ['PAINEIS.md', 'Comandos, gaveta, código e calendário'],
  ['CARROSSEL.md', 'Carrossel e painéis'],
  ['TABELAS.md', 'Tabelas e listas longas'],
  ['PRIMITIVAS.md', 'Componentes do Radix UI'],
  ['ICONES.md', 'Ícones'],
  ['ANIMACOES.md', 'Animações'],
  ['ARRASTAR.md', 'Arrastar e soltar'],
  ['EMAIL.md', 'E-mails'],
  ['CONVERSA.md', 'Conversa com IA'],
  ['DOCUMENTACAO.md', 'Site de documentação'],
  ['BIBLIOTECAS.md', 'Bibliotecas'],
  ['FASE-4.md', 'Operação'],
  ['FASE-5.md', 'Identidade e referência'],
  ['ACESSIBILIDADE-UI.md', 'Acessibilidade da UI'],
  ['SUPORTE.md', 'Suporte'],
  ['SECURITY.md', 'Segurança'],
  ['CHANGELOG.md', 'Histórico'],
]
const escape = (text) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')

/** link: (address) => address in the site. */
export function markdown(source, link = (href) => href) {
  const headings = []
  const ids = new Map()
  function inline(text) {
    const kept = []
    const keep = (html) => '\0' + (kept.push(html) - 1) + '\0'
    return escape(text.replaceAll('\0', ''))
      .replace(/`([^`]+)`/g, (_, code) => keep('<code>' + code + '</code>'))
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
        if (/^[a-z][a-z\d+.-]*:/i.test(href) && !/^https:|^http:\/\/127\.0\.0\.1:/.test(href)) throw Error('Unsafe link: ' + href)
        return keep('<a href="' + link(href) + '">') + label + '</a>'
      })
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\0(\d+)\0/g, (_, i) => kept[i])
  }
  const lines = source.replaceAll('\r', '').split('\n')
  const cells = (line) =>
    line
      .trim()
      .replace(/^\||\|$/g, '')
      .split(/(?<!\\)\|/)
      .map((cell) => inline(cell.trim().replaceAll('\\|', '|')))
  const html = []
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]
    const fence = /^(\s*)```(\w*)/.exec(line)
    const heading = /^(#{1,6}) (.+)$/.exec(line)
    if (!line.trim()) i++
    else if (fence) {
      const code = []
      while (++i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i].slice(fence[1].length))
      if (i++ === lines.length) throw Error('Unclosed code block')
      html.push('<pre tabindex="0"><code>' + escape(code.join('\n')) + '</code></pre>')
    } else if (heading) {
      const level = heading[1].length
      const base = slug(heading[2])
      const n = ids.get(base) ?? 0
      ids.set(base, n + 1)
      const id = n ? base + '-' + n : base
      headings.push({ level, id, text: heading[2].replaceAll('`', '') })
      html.push('<h' + level + ' id="' + id + '">' + inline(heading[2]) + '</h' + level + '>')
      i++
    } else if (line.trim().startsWith('|') && /^\s*\|[\s:|-]+$/.test(lines[i + 1] ?? '')) {
      const row = (tag) => '<tr>' + cells(lines[i]).map((c) => '<' + tag + '>' + c + '</' + tag + '>').join('') + '</tr>'
      const head = row('th')
      let body = ''
      for (i += 2; lines[i]?.trim().startsWith('|'); i++) body += row('td')
      html.push('<div class="table" tabindex="0"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>')
    } else if (/^(-|\d+\.) /.test(line)) {
      const tag = line[0] === '-' ? 'ul' : 'ol'
      const items = []
      for (; i < lines.length && (/^(-|\d+\.) /.test(lines[i]) || /^\s+\S/.test(lines[i])); i++)
        if (/^\s/.test(lines[i])) items.push(items.pop() + ' ' + lines[i].trim())
        else items.push(lines[i].replace(/^(-|\d+\.) /, ''))
      html.push('<' + tag + '>' + items.map((item) => '<li>' + inline(item) + '</li>').join('') + '</' + tag + '>')
    } else {
      const text = [line]
      while (++i < lines.length && lines[i].trim() && !/^(#{1,6} |```|\||- |\d+\. )/.test(lines[i])) text.push(lines[i])
      html.push('<p>' + inline(text.join(' ')) + '</p>')
    }
  }
  return { html: html.join('\n'), headings }
}

const css = `:root{color-scheme:light dark;--fundo:#fff;--texto:#1c1917;--suave:#57534e;--linha:#e7e5e4;--bloco:#f5f5f4;--link:#1d4ed8}
@media(prefers-color-scheme:dark){:root{--fundo:#171412;--texto:#f5f5f4;--suave:#b8b2ac;--linha:#3b3632;--bloco:#24201d;--link:#93b4ff}}
*{box-sizing:border-box}body{margin:0;background:var(--fundo);color:var(--texto);font:1rem/1.65 system-ui,sans-serif}
a{color:var(--link)}.pular{position:absolute;left:-99rem}.pular:focus{left:1rem;top:1rem}
.corpo{display:grid;grid-template-columns:15rem minmax(0,46rem);gap:3rem;max-width:70rem;margin:auto;padding:2rem 1.25rem}
nav ul{list-style:none;margin:0;padding:0}nav a{display:block;padding:.3rem 0;color:var(--suave);text-decoration:none}
nav a:hover,nav a[aria-current]{color:var(--texto);text-decoration:underline;text-underline-offset:.25em}
nav strong{display:block;margin-bottom:.75rem;font-size:1.1rem}nav strong a{color:var(--texto)}
h1{font-size:2rem;line-height:1.2;margin:0 0 1rem}h2{font-size:1.4rem;margin:2.5rem 0 .75rem}h3{font-size:1.1rem;margin:2rem 0 .5rem}
code{font:.9em ui-monospace,monospace;background:var(--bloco);padding:.1em .3em;border-radius:4px;overflow-wrap:anywhere}
pre{background:var(--bloco);padding:1rem;border-radius:8px;overflow-x:auto}pre code{padding:0;overflow-wrap:normal}
.table{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:.5rem .75rem .5rem 0;border-bottom:1px solid var(--linha)}
@media(max-width:50rem){.corpo{display:block}nav{border-bottom:1px solid var(--linha);padding-bottom:1rem;margin-bottom:1.5rem}nav ul{columns:2}}
`
const file = (name) => name.slice(0, -3).toLowerCase() + '.html'
export async function site(out) {
  const { version, homepage } = JSON.parse(await readFile('package.json', 'utf8'))
  const repository = homepage.replace(/#.*$/, '')
  const known = new Map(guides.map(([name]) => [name, file(name)]))
  const pages = []
  const anchors = []
  for (const [name, title] of guides) {
    const link = (href) => {
      if (/^https?:/.test(href)) return href
      const [target, hash] = href.split('#')
      const to = target || name
      if (hash) anchors.push([name, to, decodeURIComponent(hash)])
      // Other files of the repository stay on GitHub.
      return (known.get(to) ?? repository + '/blob/main/' + to) + (hash ? '#' + hash : '')
    }
    pages.push({ name, title, ...markdown(await readFile(name, 'utf8'), link) })
  }
  for (const [from, to, hash] of anchors) {
    const page = pages.find((p) => p.name === to)
    if (page && !page.headings.some((h) => h.id === hash)) throw Error('Broken link in ' + from + ': ' + to + '#' + hash)
  }
  const shell = (current, title, html) =>
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escape(title) +
    '</title><link rel="stylesheet" href="docs.css"></head><body><a class="pular" href="#conteudo">Ir para o conteúdo</a><div class="corpo"><nav aria-label="Guias"><strong><a href="index.html">Tessurix</a></strong><ul>' +
    pages
      .map((p) => '<li><a href="' + file(p.name) + '"' + (p.name === current ? ' aria-current="page"' : '') + '>' + escape(p.title) + '</a></li>')
      .join('') +
    '</ul></nav><main id="conteudo">' +
    html +
    '</main></div></body></html>\n'
  await rm(out, { recursive: true, force: true })
  await mkdir(out, { recursive: true })
  await writeFile(join(out, 'docs.css'), css)
  for (const page of pages) await writeFile(join(out, file(page.name)), shell(page.name, page.title + ' | Tessurix', page.html))
  const intro = markdown(
    `# Tessurix\n\nFramework TypeScript com TSX, renderização no servidor e atualização direta do DOM. Versão ${version}, em fase alpha.\n\n\`\`\`sh\npnpm create tessurix@latest meu-app\ncd meu-app\npnpm install\npnpm dev\n\`\`\`\n\nO Tessurix não é compatível com a API do Next.js. Para trazer um projeto, veja o [guia de migração](migracao.html).\n\n[Código no GitHub](${repository})`,
  )
  await writeFile(join(out, 'index.html'), shell('', 'Tessurix', intro.html))
  return pages.length + 1
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log('Docs', await site('.tessurix/docs'), 'páginas em .tessurix/docs')
