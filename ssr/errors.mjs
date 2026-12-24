import { escape } from './renderer.mjs'
/** Stack with project paths shortened, so the first lines name the source file. */
export function describe(error) {
  const text = error instanceof Error ? (error.stack ?? String(error)) : String(error)
  const cause = error?.cause ? '\nCausa: ' + describe(error.cause) : ''
  const root = process.cwd().replaceAll('\\', '/') + '/'
  return (
    text
      .split('\n')
      .filter((line) => !/\bnode:internal\//.test(line))
      .map((line) => {
        const path = line.replaceAll('\\', '/')
        const at = path.indexOf(root)
        return at < 0 || !/^\s+at /.test(line)
          ? line
          : path.slice(0, at).replace(/file:\/+$/, '') + path.slice(at + root.length)
      })
      .join('\n') + cause
  )
}
/** Development only. Production responses never include the cause.
 * version: the build that made this page. A newer one reloads it, even if ready before the script. */
export function errorPage(title, detail, version = '') {
  return (
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escape(title) +
    '</title><body style="font:16px/1.5 system-ui;margin:2rem;color:#1c1917;background:#fff"><h1 style="font-size:1.4rem;color:#b91c1c">' +
    escape(title) +
    '</h1><pre style="white-space:pre-wrap;overflow-wrap:anywhere;background:#f5f5f4;padding:1rem;border-radius:6px">' +
    escape(detail) +
    '</pre><p>Corrija o arquivo e salve. A página recarrega sozinha.</p><script type="module" src="/_tessurix/dev.js?v=' +
    encodeURIComponent(version) +
    '"></script></body></html>'
  )
}
