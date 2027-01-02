import { openedAction, setActionKeys } from './form-actions.mjs'
import { metadata, laterHead, setManifest, viewportText, imageList, picturesOf, pictureKey, iconSize, resources, language, unknownMetadata, sitemapFiles } from './seo.mjs'
import {
  match,
  pathname,
  localPath,
  canonicalPath,
  parseSegments,
  destination,
  redirectOrigins,
} from './patterns.mjs'
import { checkActions } from './forms.mjs'
import { vercelDraws } from './files.mjs'
import { imageCache, imageSettings, remoteImages, imageOf } from './images.mjs'
import { createHash, randomUUID } from 'node:crypto'
import { renderScheduler } from './scheduler.mjs'
import { handlerStore, sharedPage } from './store.mjs'
import { metadataHandler } from './metadata-files.mjs'
import { dataCache, installCache, pulseKey, recordTags, setLives, softEnd, softToken, staleWindow, tagKey } from './data.mjs'
import { readFile, writeFile, stat } from 'node:fs/promises'
import { storedAnswer } from './http.mjs'
import { localeRouter, shown, siteOf, staticParams, withoutLocale } from './i18n.mjs'
import { compileRules, pathMatcher } from './rules.mjs'
import { development } from './logging.mjs'
import { keepAnswers } from './hmr.mjs'
import { senders } from './origins.mjs'
import { installFetch, locate, memoryOf, oneRender } from './fetch.mjs'
import { installIntl, prepareIntl, textsOf } from './intl.mjs'
import { withoutVisitor } from './request.mjs'
import { complete, escape, styleText } from './renderer.mjs'
import { basePath, combinedPath, crossOrigin, fillVersions, pageUrl, setAssets, setCrossOrigin, setBase, setSlash, stylesheetLink, versions, withAssets, withVersion } from './base.mjs'
import { combinedCss, fonts, loadFonts } from './fonts.mjs'
import { selected, withProps } from './slots.mjs'
import { control } from './control.mjs'
import { anonymous, attempt, digest, drawShell, fillHoles, holeMark, holeView, pack, unread, withData, withFill } from './shell.mjs'

// Used by the build. loadRoutes() installs the store of the server.
installCache(dataCache())
installFetch()
// Stacks point to src/ instead of the generated bundles.
process.setSourceMapsEnabled(true)
async function load(route) {
  if (route.kind === 'island') return route
  // `tessurix dev` builds it in the first visit.
  if (route.pending) return { ...route, page: {}, heads: [], wrappers: [], boundaries: {}, intercepts: [], pictures: {} }
  const mod = await import(new URL('../.tessurix/' + route.id + '.mjs', import.meta.url).href)
  const loaded = { ...route, ...mod }
  // The answer needs site, which arrives later in the same object.
  if (route.meta) loaded.page = metadataHandler(loaded)
  return loaded
}

function interception(source) {
  if (!source) return ''
  // Preserve the original exact-path convention for single literal origins.
  if (typeof source === 'string' && !source.includes('['))
    return ' data-intercept="' + escape(localPath(source)) + '"'
  const paths = Array.isArray(source) ? source : [source]
  const patterns = paths.map((path) => {
    localPath(path)
    return path.includes('[') ? parseSegments(path.slice(1).split('/')) : path
  })
  return ' data-intercept-patterns="' + escape(JSON.stringify(patterns)) + '"'
}

/** Address and scope of a tree. Libraries such as React use the scope in their identifiers.
 * below: the parts of the address under a layout, and the ones of its regions. */
function at({ path = '/', query, params }, scope, below = [[], {}], name = scope) {
  const search = query?.[unread] ? '' : String(query ?? '')
  // A modal may open above another page, so the identifiers of a page depend on its address.
  if (!scope.startsWith('l'))
    scope += createHash('sha256').update(path).digest('hex').slice(0, 6)
  // The contexts of React around this part: the ones of its own place, or of the children of the last layout.
  const under = name === 'l0' ? [] : [name, 'page']
  return { scope, text: JSON.stringify([path, search, params ?? {}, ...below]), contexts: memoryOf()?.contexts ?? {}, under }
}
/** Some component of the project created a context of React. */
const hasContexts = () => !!globalThis[Symbol.for('tessurix.context')]
const outletMark = '<!--outlet-->'
/** The layouts of a page. draw() gives the HTML with the places of its Defer regions, and value: the parts that follow the address. */
function layoutParts(route, props, here = props) {
  const regions = regionsOf(route, here)
  const parts = selected(route.tree ?? [], here.params ?? {})
  // Each layout is drawn after the one around it, when there are contexts of React to receive.
  const turns = []
  const frame = (i, ...rest) => {
    const drawn = route.frame(route.wrappers[i], props, ...rest, hasContexts() ? turns[i - 1] : undefined)
    turns[i] = drawn.then(() => {}, () => {})
    return drawn
  }
  const list = route.wrappers.map((_, i) => {
    const folder = route.layouts[i].split('/').slice(0, -1).join('/')
    // What useSelectedLayoutSegments() reads in each layout.
    const below = [
      parts.slice(folder ? folder.split('/').length : 0),
      Object.fromEntries(Object.entries(regions).filter(([, [from]]) => from === folder).map(([name, [, segments]]) => [name, segments])),
    ]
    const own = Object.keys(regions).filter((name) => regions[name][0] === folder)
    const scope = at(here, 'l' + i, below)
    const key = 'l' + i
    return {
      key,
      whole: () => frame(i, scope, own, undefined),
      async draw() {
        const holes = []
        const [before, after, value] = await frame(i, { ...scope, holes, key }, own, 'holes')
        return { html: before + outletMark + after, value, holes: holesOf(route, props, key, holes, here) }
      },
    }
  })
  return Object.assign(list, { drawn: () => hasContexts() && Promise.all(turns) })
}
const regionsOf = (route, props) => Object.fromEntries(slots(route, props).map(([name, { from, segments, missed }]) => [name, [from, segments, missed ? 1 : 0]]))
const holesOf = (route, props, key, holes, here) =>
  holes.map(({ view, fallback }, i) => ({ key: key + '.' + i, view, fallback, draw: () => drawPart(route, props, key + '.' + i, view, 'r' + (key + '-' + i).replaceAll('.', '-'), here) }))
/** A view as HTML, with the places of its Defer regions. */
async function drawPart(route, props, key, view, scope, here = props, layouts, name = scope) {
  const holes = []
  const place = at(here, scope, undefined, name)
  const tree = await globalThis[Symbol.for('tessurix.rendering')].run(place, async () => route.settle(await view(), 'holes'))
  await layouts?.drawn()
  return { html: tree == null || tree === false ? '' : await complete(route.render(tree, { ...place, holes, key })), holes: holesOf(route, props, key, holes, here) }
}
/**
 * With cacheComponents, the key of a layout does not have what its regions show, and each region can change alone.
 * regions: receives the ones that arrive later. Without it, they are part of the HTML.
 */
const partialFrame = (route, props, regions) => async ({ draw }) => {
  const { html, value, holes } = await draw()
  const ready = new Map(
    await Promise.all(
      holes.map(async ({ key, view, fallback }) => {
        if (!regions) return [key, holeView(key, await complete(route.render(await route.settle(await view()), at(props, 'r' + key.replaceAll('.', '-')))), false)]
        regions.push({ view, key })
        return [key, holeView(key, fallback)]
      }),
    ),
  )
  return [...html.split(outletMark), value, (part) => fillHoles(part, (key) => ready.get(key))]
}
const framesOf = (route, props, regions) => Promise.all(layoutParts(route, props).map(route.partial ? partialFrame(route, props, regions) : ({ whole }) => whole()))
/** site.html: other attributes of <html>. */
function rootAttributes(attributes) {
  let text = ''
  for (const [name, value] of Object.entries(attributes ?? {})) {
    if (!/^(class|style|id|translate|prefix|data-[\w-]+)$/.test(name) || name.startsWith('data-tx')) throw Error('site.html does not accept ' + name + '. Use class, style, id, translate, prefix or data-*')
    if (value != null && value !== false) text += ' ' + name + '="' + escape(name === 'style' ? styleText(value) : value === true ? '' : value) + '"'
  }
  return text
}
/** frames: the layouts, when they are already drawn. */
async function documentParts(route, props, meta = {}, regions, frames) {
  const { page, layouts, serverOnly } = route
  const parts = selected(route.tree ?? [], props.params ?? {})
  const places = regionsOf(route, props)
  frames ??= await framesOf(route, props, regions)
  const marker = page.criticalCss !== undefined ? '<!--tx-critical:' + route.id + '-->' : ''
  const css = page.stylesheet === false ? '' : marker + stylesheetLink('/style.css')
  const script = serverOnly ? '' : withAssets('/_tessurix/' + route.asset + '.js')
  const preload = script ? '<link rel="modulepreload"' + credentials() + ' href="' + script + '">' : ''
  let head = `<!doctype html><html lang="${escape(meta.locale ?? 'pt-BR')}" dir="${escape(meta.dir ?? 'ltr')}"${rootAttributes(route.site?.html)}><head><meta charset="utf-8"><meta name="viewport" content="${escape(meta.viewport ?? viewportText())}">${meta.title === null ? '' : '<title>' + escape(meta.title ?? page.title ?? 'Tessurix') + '</title>'}${css}${meta.html ?? '<meta data-tx-head name="robots" content="noindex">'}${meta.fonts ?? ''}${preload}${boot()}</script></head><body><div id="tessurix"${basePath() ? ' data-base="' + basePath() + '"' : ''}>`
  let tail = '</div></body></html>'
  frames.forEach(([before, after, changes, fill = (part) => part], i) => {
    // The browser keeps a layout, and the state inside it, while its HTML is the same.
    // The nonce changes on each response, so it is not part of the key.
    // A part that follows the address, such as the current link of a menu, updates itself.
    const stable = (html) => {
      for (const [part, fixed] of changes) html = html.replace(part, () => fixed)
      if (changes.length) html = html.replaceAll(/ data-at="[^"]*"/g, '')
      // The moment of the relative times is another one in each answer.
      html = html.replace(/ data-now="\d+"/g, '')
      return html.includes(' nonce="') ? html.replace(/ nonce="[^"]*"/g, '') : html
    }
    const key = createHash('sha256')
      .update(stable(before))
      .update('\0')
      .update(stable(after))
      // A template starts again on each address.
      .update(/(^|\/)_template\./.test(layouts[i]) ? '\0' + props.path : '')
      .digest('base64url')
    head += `<div data-tx-layout="${escape(layouts[i])}" data-key="${key.slice(0, 16)}">` + fill(before) + '<div data-tx-outlet>'
    tail = '</div>' + fill(after) + '</div>' + tail
  })
  const identity = page.identity
    ? ' data-identity="' +
      escape(JSON.stringify({ user: props.user, ssoEnabled: props.ssoEnabled })) +
      '"'
    : ''
  head +=
    '<div' +
    identity +
    interception(page.interceptFrom) +
    ' data-locale="' +
    escape(meta.locale ?? 'pt-BR') +
    '" data-tx-page="' +
    script +
    (route.intercepts?.length ? '" data-intercepts="' + escape(JSON.stringify(route.intercepts.map(({ name, segments }) => [name, segments]))) : '') +
    '" data-params="' +
    escape(JSON.stringify(props.params)) +
    (parts.length ? '" data-segments="' + escape(JSON.stringify(parts)) : '') +
    (Object.keys(places).length ? '" data-regions="' + escape(JSON.stringify(places)) : '') +
    '">'
  return [head, '</div>' + tail]
}

/** Regions of the page, each with the view that this address chooses. */
function slots(route, props) {
  const list = Object.entries(route.boundaries ?? {}).filter(([key]) => key.startsWith('slot:'))
  if (!list.length || !route.segments) return []
  const path = pathname(route.segments, props.params ?? {})
  return list.map(([key, slot]) => [
    key.slice(5),
    slot.pick?.(path) ?? { View: slot, params: {}, from: route.slots?.[key.slice(5)] ?? '', segments: [], missed: false },
  ])
}
function auxiliary(route, props, regions) {
  return slots(route, props).map(([name, { View, params }]) => [
    name,
    Promise.resolve()
      .then(() => View(withProps(props, { params: { ...props.params, ...params } })))
      // A region may have nothing to show.
      .then((tree) => (tree == null || tree === false ? undefined : route.settle(tree, regions))),
  ])
}
const regionMark = (name) => '<!--tx-region:' + name + '-->'
const withoutMarks = (html) => html.replace(/<!--tx-region:[\w-]+-->/g, '')
/** regions: receives the parts of the page that are sent later. Without it, the page is complete.
 * frame: the document, when it is known. */
async function output(route, props, regions, frame) {
  locate(at(props, 'p'), memoryOf()?.actionPath ?? canonicalPath(props.path ?? '/'))
  // The layouts may read it before the metadata is ready.
  props.locale ??= language(route.site, props.params)
  await prepareIntl(route, props)
  const head = frame ? undefined : metadata(route, props)
  head?.catch(() => {})
  const regional = auxiliary(route, props, regions)
  // As in the other pages, the loading file covers only the page.
  const loading = regions && route.serverOnly && route.boundaries?.loading
  const later = loading && regions.push({ view: () => route.page.default(props) }) - 1
  const jobs = await Promise.allSettled([
    frame ? undefined : framesOf(route, props, regions),
    (async () =>
      loading ? route.settle(await loading(props)) : route.serverOnly ? route.settle(await route.page.default(props), regions) : route.hydrated(() => route.page.default(props)))(),
    ...regional.map(([, p]) => p),
  ])
  // A redirect in the layout must win over an error in the page it protects.
  const failed = jobs.find((job) => job.status === 'rejected')
  if (failed) throw failed.reason
  const [frames, tree, ...views] = jobs.map((job) => job.value)
  const [top, tail] = frame ?? (await documentParts(route, props, await headFor(props, head, regions), regions, frames))
  let body = await complete(route.render(tree, at(props, loading ? 'w' : 'p')))
  if (loading) body = '<div class="contents" data-tx-defer="' + later + '" aria-busy="true"><div role="status">' + body + '</div></div>'
  const whole = arrange([top, body, tail], await Promise.all(views.map(async (view, i) => [regional[i][0], view === undefined ? '' : await complete(route.render(view, at(props, 's' + i, undefined, 'region:' + regional[i][0])))])))
  liftHeads(whole)
  return regions?.length || regions?.head ? streamed(whole) : whole.join('')
}
const headAllowed = new Set(['title', 'base', 'link', 'meta', 'style', 'script', 'noscript'])
/** What Head of @tessurix/react received inside the page goes to the head of the document. */
function liftHeads(parts) {
  if (!parts.some((part) => part.includes('<template data-tx-heads="'))) return
  const sign = globalThis[Symbol.for('tessurix.sign')]
  const list = []
  for (const [i, part] of parts.entries())
    parts[i] = part.replace(/<template data-tx-heads="([^"]*)"(?: data-tx-code="([\w-]*)")?><\/template>/g, (_, json, mark) => {
      const raw = json.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code))
      if (sign && !(mark && sign('heads\0' + raw, mark))) return ''
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed))
          for (const item of parsed)
            if (Array.isArray(item) && typeof item[0] === 'string' && headAllowed.has(item[0]) && typeof item[1] === 'string' && typeof item[2] === 'string')
              list.push(item)
      } catch {}
      return ''
    })
  const end = parts[0].indexOf('</head>')
  if (end < 0) return
  let head = parts[0].slice(0, end)
  for (const [name, about, html] of list) {
    if (name === 'title') head = head.replace(/<title>[^<]*<\/title>|$/, () => html)
    else if (name === 'meta' && about === 'viewport') head = head.replace(/(<meta name="viewport" content=")[^"]*/, (_, start) => start + (/ content="([^"]*)"/.exec(html)?.[1] ?? ''))
    else if (about !== 'charset') {
      // The page knows more than the settings of the site.
      if (name === 'meta' && about) head = head.replace(new RegExp('<meta data-tx-head (?:name|property)="' + escape(about).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*>', 'g'), '')
      else if (name === 'link' && about === 'canonical') head = head.replace(/<link data-tx-head rel="canonical"[^>]*>/g, '')
      head += html
    }
  }
  parts[0] = head + parts[0].slice(end)
}
/** The metadata, or an empty head when all the rest is ready before it. Then the metadata goes with the regions. */
async function headFor(props, job, regions) {
  if (!regions || props.whole || props.fresh) return job
  const ready = await Promise.race([job, new Promise((done) => setImmediate(done))])
  if (ready) return ready
  regions.head = job
  return laterHead(props)
}
/** The metadata after the page. A page that does not exist is asked again, and the server answers with the right one. */
const lateHead = (route, props, job) =>
  job
    .then(({ title, html, viewport }) => '<title>' + escape(title ?? route.page.title ?? 'Tessurix') + '</title>' + html + '<meta name="viewport" content="' + escape(viewport) + '">')
    .catch((error) => {
      if (control(error)?.txRedirect) return leave(route, error)
      if (!error?.txNotFound && !error?.txDenied) props.reportFailure?.('render', error)
      return '<meta data-tx-head name="robots" content="noindex"><template data-tx-again></template>'
    })
    .then((html) => ({ name: 'head', html: '<div hidden data-tx-late>' + html + '</div><template data-tx-done></template>' }))
/** A redirect after the answer started. It works without JavaScript too. */
const leave = (route, error) => '<meta data-tx-head http-equiv="refresh" content="0;url=' + escape(pageUrl(destination(error.txRedirect, route.origins))) + '">'
/** Puts each region where its layout asks for it. */
function arrange([head, body, tail], views) {
  for (const [name, inside] of views) {
    const placed = '<div class="contents" data-tx-region="' + name + '">' + inside + '</div>'
    // Only the HTML of the layouts has these marks. A region that no layout places goes after the page.
    if (head.includes(regionMark(name))) head = head.replace(regionMark(name), () => placed)
    else if (tail.includes(regionMark(name))) tail = tail.replace(regionMark(name), () => placed)
    else body += '<div data-parallel="' + name + '">' + inside + '</div>'
  }
  return [head, body, tail]
}
/** cacheComponents: the parts of a page. here: the address without what belongs to the visitor. */
function pageParts(route, props, here) {
  const { page, boundaries } = route
  const loading = boundaries.loading
  const layouts = layoutParts(route, props, here)
  return [
    {
      key: 'exists',
      async draw() {
        if (page.exists && !(await page.exists(props))) throw Object.assign(Error('not found'), { txNotFound: true })
        return { html: '' }
      },
    },
    {
      key: 'head',
      late: true,
      async draw() {
        const value = await metadata(route, props)
        return { html: JSON.stringify(value), value }
      },
    },
    ...layouts,
    {
      key: 'p',
      async draw() {
        if (!loading) return drawPart(route, props, 'p', () => page.default(props), 'p', here, layouts)
        const fallback = '<div role="status">' + (await drawPart(route, props, 'w', () => loading(props), 'w', here, layouts)).html + '</div>'
        return { html: holeMark('p.0'), holes: holesOf(route, props, 'p', [{ view: () => page.default(props), fallback }], here) }
      },
    },
    ...slots(route, here).map(([name, { View, params }], i) => ({
      key: 's-' + name,
      draw: () => drawPart(route, props, 's-' + name, () => View(withProps(props, { params: { ...here.params, ...params } })), 's' + i, here, layouts, 'region:' + name),
    })),
  ]
}
/** The shared part of a page, as the text that is stored: one line about it, then the HTML. */
async function shellOf(route, params, path) {
  const here = { ...publicProps(params, path), locale: language(route.site, params) }
  // The texts come first, because a file that is still being read is not part of the shared part.
  const read = new Set()
  let intl
  try {
    intl = await recordTags(read, () => textsOf(route, here))
  } catch (error) {
    return { text: 'null\n', why: error.txDynamic ?? String(error?.message ?? error), tags: [], life: error.txDynamic ? undefined : 60 }
  }
  let contexts
  const { why, failed, values, parts, holes, shapes, data, fill, tags, life } = await drawShell(() => {
    contexts = memoryOf()?.contexts
    locate(at(here, 'p'), canonicalPath(path))
    return pageParts(route, anonymous(here, route.nonce), here)
  }, intl)
  // A failure may pass, such as a database that was away.
  if (why) return { text: 'null\n', why, tags: [], life: failed ? 60 : undefined }
  const frames = route.wrappers.map((_, i) => [...parts['l' + i].split(outletMark), values['l' + i], fill])
  const [head, tail] = await documentParts(route, here, values.head ?? laterHead(here), undefined, frames)
  const views = slots(route, here).map(([name]) => [name, fill(parts['s-' + name])])
  const whole = arrange([head, fill(parts.p), tail], views)
  if (holes.length) whole.splice(0, whole.length, ...streamed(whole))
  // The regions need the contexts of the layouts, which are not in the text.
  const around = contexts?.page ? route.wrappers.map((_, i) => 'l' + i) : undefined
  return { text: JSON.stringify({ holes, around, shapes, data: pack(data), v8: process.versions.v8 }) + '\n' + whole.join(''), holes, tags: [...new Set([...read, ...tags])], life: read.life === undefined ? life : Math.min(read.life, life ?? Infinity) }
}
/** Sends the shared part at once, and then what each region shows to this visitor. */
function resumed(route, props, here, { holes, around = [], shapes, data, v8, edition }, html, miss, have) {
  // The regions that the browser kept, while the shared part is still the one it knows.
  const known = have?.startsWith(edition + ':') ? have.slice(edition.length + 1).split(',') : []
  const kept = holes.filter((key) => known.includes(key))
  const late = holes.includes('head')
  const waiting = holes.length - kept.length > (late ? 1 : 0)
  return {
    cache: 'PARTIAL',
    edition,
    progressive: !route.page.interceptFrom,
    async *chunks(progressive = false) {
      await prepareIntl(route, props)
      const regions = Object.assign([], { edition, early: props.early, ...(late && !props.early && { head: metadata(route, props) }) })
      // The format of the data belongs to the version of Node.js that wrote it.
      const stored = v8 === process.versions.v8 ? data : {}
      // Only the views with regions run again. When one of them has another text, the shared part is old.
      const follow = async ({ key, draw }) => {
        const { html, holes: found } = await draw()
        if (digest(html) !== shapes[key]) throw Error('The shared part changed')
        await Promise.all(
          found.map((hole) => {
            if (kept.includes(hole.key)) return false
            if (holes.includes(hole.key)) return regions.push({ view: hole.view, key: hole.key, around: (run) => withData(stored, run) })
            return Object.hasOwn(shapes, hole.key) && follow(hole)
          }),
        )
      }
      const jobs = new Map(
        pageParts(route, props, here)
          .filter(({ key }) => waiting && (Object.hasOwn(shapes, key) || around.includes(key)))
          .map((part) => [part.key, withData(stored, () => (Object.hasOwn(shapes, part.key) ? follow(part) : part.draw())).then(() => ({ name: part.key, html: '' }))]),
      )
      for (const job of jobs.values()) job.catch(() => {})
      const parts = arrivals(route, props, jobs, regions)
      const first = parts.next()
      first.catch(() => {})
      yield progressive ? html : html.slice(0, -closing.length) + '<template data-tx-shell></template>'
      for (const key of kept) yield '<template data-tx-mine="' + key + '"></template>'
      try {
        for (let part = await first; !part.done; part = await parts.next()) if (part.value) yield part.value
      } catch {
        // The browser asks for the page again, and it comes without the shared part.
        miss()
        yield '<template data-tx-again></template>'
      }
      if (!progressive) yield closing
    },
  }
}
// The page becomes interactive before the last region arrives.
const credentials = () => (crossOrigin() ? ' crossorigin="' + crossOrigin() + '"' : '')
const boot = () => '<script type="module"' + credentials() + ' src="' + withVersion('/_tessurix/navigation.js') + '">'
function streamed([head, ...rest]) {
  const now = boot().replace(' src', ' async data-tx-stream src')
  const before = / data-tx-before(?=[ >])[^>]*>[^<]*(?:<(?!\/script>)[^<]*)*<\/script>/g
  const parts = [head, ...rest]
  const last = parts.findLastIndex((part) => part.search(before) >= 0)
  if (last < 0) return [head.replace(boot(), now), ...rest]
  // The parser stops at a script with beforeInteractive, so it only finds the start of the page after them.
  parts[0] = head.replace(boot() + '</script>', '')
  const end = [...parts[last].matchAll(before)].at(-1)
  const at = end.index + end[0].length
  parts[last] = parts[last].slice(0, at) + now + '</script>' + parts[last].slice(at)
  return parts
}
async function fallbackView(route, props, error) {
  if (control(error)?.txRedirect) return leave(route, error)
  const answer = route.boundaries[denied[error?.txDenied] ?? (error?.txNotFound ? 'not-found' : '')]
  if (answer) return complete(route.render(await route.settle(await answer(props)), at(props, 'e')))
  props.reportFailure?.('slot', error)
  return route.boundaries.error
    ? await complete(route.render(await route.settle(await route.boundaries.error(props)), at(props, 'e')))
    : '<p role="alert">Falha ao carregar conteúdo.</p>'
}
const limitedBots =
  /[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i
const denied = { 401: 'unauthorized', 403: 'forbidden' }
/** For how long the browser may show the region again, and with which shared part. */
const lasting = ({ stale, live }, edition) => (edition && !live && stale > 0 && stale < Infinity ? ' data-tx-stale="' + stale + ' ' + edition + '"' : '')
/** Yields each part as soon as it is ready, with the regions that the parts declare. */
async function* arrivals(route, props, jobs, regions) {
  let next = 0
  if (regions.head) jobs.set('head', lateHead(route, props, regions.head))
  const start = () => {
    for (; next < regions.length; next++) {
      const { view, key: id = next, around = (run) => run() } = regions[next]
      const fill = { stale: Infinity }
      const job = around(() =>
        withFill(fill, async () => complete(route.render(await route.settle(await view(), regions), at(props, 'r' + String(id).replaceAll('.', '-')))), regions.early),
      ).catch((error) => {
        fill.live = true
        if (regions.early) return ''
        return fallbackView(route, props, error)
      })
      jobs.set(
        'region ' + id,
        job.then((html) => ({
          name: 'region ' + id,
          // The click brings what the browser may not keep.
          html: regions.early && !lasting(fill, regions.edition) ? '' : '<div data-tx-fill="' + id + '"' + lasting(fill, regions.edition) + '>' + html + '</div><template data-tx-done></template>',
        })),
      )
    }
  }
  start()
  while (jobs.size) {
    const { name, html } = await Promise.race(jobs.values())
    jobs.delete(name)
    start()
    yield html
  }
}
const closing = '</div></body></html>'
/** The whole page first, with a fallback in each region. Then the regions, in the order they finish. */
function deferred(route, props, [head, body, tail], regions) {
  return {
    progressive: !route.page.interceptFrom,
    async *chunks(progressive = false) {
      const parts = arrivals(route, props, new Map(), regions)
      const first = parts.next()
      first.catch(() => {})
      yield progressive
        ? head + body + tail
        : head + body + tail.slice(0, -closing.length) + '<template data-tx-shell></template>'
      for (let part = await first; !part.done; part = await parts.next()) yield part.value
      if (!progressive) yield closing
    },
  }
}
const publicProps = (params = {}, path = '/') => ({ params, path: shown(path), query: new URLSearchParams(), locals: {} })
const shared = (route, params, path) => withoutVisitor('page', () => oneRender(() => (route.kind === 'api' ? storedAnswer(route, params, path) : output(route, publicProps(params, path)))))
const covers = (paths = [], path) => paths.some((p) => path === p || path.startsWith(p + '/'))
const draw = (...args) => oneRender(() => drawImage(...args))
async function drawImage(route, { kind, view }, props, { id, size = kind.endsWith('icon') ? iconSize(kind) : undefined }) {
  props.locale = language(route.site, props.params)
  await prepareIntl(route, props)
  return imageOf(view({ ...props, id }), route, size)
}
const levels = ['auto', 'shell', 'prefetch', 'navigation', false]
/** What a page or its nearest layout exports. */
const nearest = ({ page, heads = [] }, name) => [page, ...[...heads].reverse()].find((item) => item[name] !== undefined)?.[name]
function prefetchOf(route) {
  const value = nearest(route, 'prefetch') ?? 'auto'
  if (!['auto', 'partial', 'force-disabled'].includes(value)) throw Error("prefetch needs 'partial' or 'force-disabled'")
  return value
}
/** ensureStatic: the highest level of the page and of its layouts. */
function staticLevel({ page, heads = [] }) {
  const values = [...heads, page].map((item) => item.ensureStatic).filter((value) => value !== undefined)
  if (values.some((value) => !levels.includes(value))) throw Error("ensureStatic needs 'shell', 'prefetch', 'navigation' or false")
  const highest = Math.max(0, ...values.map((value) => (value ? levels.indexOf(value) : 0)))
  if (highest && values.includes(false)) throw Error("ensureStatic = false does not allow '" + levels[highest] + "'")
  return levels[highest]
}
/** instant: whether the build says that a page shows nothing before the server answers. */
function instantOf(route) {
  const value = nearest(route, 'instant') ?? true
  const { level, ...rest } = Object(value)
  if (typeof value !== 'boolean' && (typeof value !== 'object' || (level !== undefined && level !== 'warning') || Object.keys(rest).length))
    throw Error("instant needs true, false or { level: 'warning' }")
  return value !== false
}
/** cacheComponents: pages that say nothing about how they are stored. */
const canShare = ({ page, serverOnly }) =>
  serverOnly && !page.stream && !page.identity && page.staticShell === undefined && page.prerender !== true && page.revalidate === undefined && page.cdn === undefined
/** The nonce of the policy is different on each request. */
const usesNonce = (config) => !!config.csp?.['script-src']?.includes("'nonce'")
/** A handler whose GET says that its answer is the same for everyone. */
const keeps = (page) => typeof page.GET === 'function' && page.prerender !== false && (page.prerender === true || !!page.generateStaticParams || page.revalidate !== undefined)
/** Answers of a handler that are made in the build. */
export async function generateAnswers(route, site, closed = () => false, config = {}) {
  const mod = await load(route)
  const { page } = mod
  if (!keeps(page)) return
  if (page.revalidate !== undefined && (!Number.isSafeInteger(page.revalidate) || page.revalidate < 1)) throw Error('Invalid revalidate interval')
  const many = route.segments.some((s) => s.startsWith(':'))
  if (many && !page.generateStaticParams && !page.revalidate) throw Error('prerender needs generateStaticParams() in a handler with parameters')
  Object.assign(mod, { site, origins: redirectOrigins(config.redirectOrigins) })
  route.dynamic = true
  route.entries = []
  for (const given of many ? ((await page.generateStaticParams?.()) ?? []) : [{}]) {
    const path = pathname(route.segments, given)
    if (route.entries.some((entry) => entry.path === path)) throw Error('Duplicate static params ' + path)
    if (closed(path)) throw Error(path + ' is in protectedPaths, so its answer cannot be stored')
    const file = route.id + '-' + route.entries.length + '.answer'
    const tags = new Set()
    await writeFile('.tessurix/' + file, await recordTags(tags, () => shared(mod, match(route.segments, path), path)))
    route.entries.push({ file, path, ...(tags.size && { tags: [...tags] }), ...(tags.life && { life: tags.life }) })
  }
}
/** A build that only compiled: each page is made in its first visit. */
async function makesLater(route, config = {}) {
  const { page } = route
  if (route.kind === 'api' ? !keeps(page) : page.prerender !== true && page.revalidate === undefined && !page.generateStaticParams) {
    if (page.staticShell) route.shell = route.render(await route.settle(await page.staticShell()))
    return
  }
  // Its shared part is not known yet, so each visit draws the page.
  if (route.kind === 'page' && config.cacheComponents && canShare(route)) return
  if (route.kind === 'page' && (!route.serverOnly || page.stream || page.identity || page.exists)) return
  route.dynamic = true
  route.entries = []
  route.auto = choice(route, config) === 'auto'
}
/** dynamicParams = false in such a build: the list is only known now. */
async function unlisted(route, path) {
  if (!closes(route)) return false
  if (!route.later) return true
  route.list ??= staticParams(route).then((list) => new Set((list ?? [{}]).map((params) => pathname(route.segments, params))))
  try {
    return !(await route.list).has(path)
  } catch (error) {
    route.list = undefined
    throw error
  }
}
/** The shortest revalidate of the layouts, for the pages that say nothing. */
const around = ({ heads = [] }) => Math.min(...heads.map(({ revalidate }) => (revalidate > 0 ? revalidate : Infinity)))
/** prerender = 'auto', in the page or in _routes.server.ts: made in the build when it reads nothing of the visitor. A layout with prerender = false covers the pages below it. */
const choice = ({ page, heads = [] }, config) => page.prerender ?? (heads.some((layout) => layout.prerender === false) ? false : config.prerender)
/** dynamicParams = false, in the page or in a layout: only the addresses of generateStaticParams() exist. */
const closes = ({ page, heads = [] }) => [...heads, page].some((part) => part.dynamicParams === false)
function decides(mod, config) {
  const { page, serverOnly } = mod
  return choice(mod, config) === 'auto' && serverOnly && !process.env.TESSURIX_DEV_ID && !config.cacheComponents &&
    ['stream', 'identity', 'exists', 'actions'].every((name) => !page[name]) &&
    ['staticShell', 'revalidate', 'cdn'].every((name) => page[name] === undefined)
}
/** prerender = 'auto' in a page with parameters: path -> what was drawn. undefined: it reads something of the visitor, or nobody listed the addresses. */
async function everyPath(mod, route, config, closed) {
  if (!decides(mod, config)) return
  const list = await staticParams(mod)
  if (!list || (!list.length && !mod.page.generateStaticParams)) return
  const paths = [...new Set(list.map((params) => pathname(route.segments, params)))]
  if (paths.some((path) => closed.protected?.(path))) return
  const ready = new Map()
  for (const path of paths) {
    const made = await attempt(() => output(mod, anonymous(publicProps(match(route.segments, path), path), mod.nonce)))
    if (made.error) {
      if (mod.page.generateStaticParams) throw made.error
      return void console.warn('[tessurix] ' + path + ' não foi feita no build, e responde a cada visita: ' + (made.error.message ?? made.error))
    }
    // redirect() and notFound() answer when someone visits it.
    if (made.html !== undefined) ready.set(path, made)
    else if (!made.ends) return
  }
  return ready
}
/** config: what _routes.server.ts exports. */
export async function generateStatic(route, site, closed = () => false, config = {}) {
  const mod = await load(route)
  mod.site = site
  mod.partial = globalThis[Symbol.for('tessurix.activity')] = config.cacheComponents === true
  mod.nonce = usesNonce(config)
  const { page } = mod
  for (const { metadata } of [...(mod.heads ?? []), page]) {
    const extra = unknownMetadata(metadata)
    if (extra) throw Error('Unknown metadata key: ' + extra)
  }
  checkActions(page.actions, route.serverOnly)
  mod.open = (path) => !closed.protected?.(path)
  const many = route.segments.some((s) => s.startsWith(':'))
  const own = many ? undefined : pathname(route.segments, {})
  const found = !many && decides(mod, config) && !closed.protected?.(own) ? await attempt(() => output(mod, anonymous(publicProps({}, own), mod.nonce))) : undefined
  if (found?.error) console.warn('[tessurix] ' + own + ' não foi feita no build, e responde a cada visita: ' + (found.error.message ?? found.error))
  const ready = many ? await everyPath(mod, route, config, closed) : undefined
  if (many && !ready && page.generateStaticParams && page.revalidate === undefined && !config.cacheComponents && choice(mod, config) === 'auto') {
    // The page answers each request, but only these addresses.
    if (closes(mod)) route.only = (await staticParams(mod)).map((params) => pathname(route.segments, params))
    return
  }
  const made = page.prerender === true || found?.html !== undefined || !!ready
  // Pages that change get a fresh image on request. Vercel can draw it when the build runs on the same system.
  const fixed = page.revalidate === undefined || (process.env.TESSURIX_TARGET === 'vercel' && !vercelDraws)
  const pictures = picturesOf(mod)
  if (pictures.length && (page.revalidate === undefined ? !(made || page.generateStaticParams) : !fixed)) route.drawsLater = true
  async function drawn(path, params) {
    if (!pictures.length || !fixed || closed(path)) return
    const hashes = {}
    for (const picture of pictures)
      for (const image of await imageList(picture.source, publicProps(params, path))) {
        const png = await draw(mod, picture, publicProps(params, path), image)
        const hash = createHash('sha256').update(png).digest('hex')
        await writeFile('.tessurix/' + hash + '.asset', png)
        hashes[pictureKey(picture.kind, image.id)] = hash
      }
    mod.og = route.og = { ...route.og, [path]: hashes }
  }
  if (
    (page.stream || Object.keys(mod.boundaries).some((k) => k.startsWith('slot:'))) &&
    !route.serverOnly
  )
    throw Error('Streaming and parallel slots require .server.tsx')
  if (page.staticShell !== undefined) {
    if (!route.serverOnly || typeof page.staticShell !== 'function')
      throw Error('staticShell must be a function exported by a .server.tsx page')
    if (made || page.generateStaticParams || page.revalidate !== undefined || page.cdn !== undefined)
      throw Error('staticShell cannot be combined with full-page caching or static generation')
    // Only this fragment is public. Request data and metadata stay out of the manifest.
    route.shell = mod.render(await mod.settle(await page.staticShell()))
    return
  }
  let complete = false
  prefetchOf(mod)
  const level = staticLevel(mod)
  const instant = instantOf(mod)
  if (level !== 'auto' && !config.cacheComponents) throw Error('ensureStatic needs cacheComponents in _routes.server.ts')
  const whole = level === 'navigation'
  if (whole && !canShare(mod) && !made && !page.generateStaticParams && page.revalidate === undefined)
    throw Error("ensureStatic = 'navigation' needs a page without stream, identity or staticShell")
  if (config.cacheComponents && canShare(mod)) {
    const list = many ? ((await staticParams(mod)) ?? []) : [{}]
    if (whole && !list.length) throw Error("ensureStatic = 'navigation' needs generateStaticParams() with at least one address")
    const shells = []
    for (const given of list) {
      const path = pathname(route.segments, given)
      if (shells.some((item) => item.path === path)) throw Error('Duplicate static params ' + path)
      const params = many ? match(route.segments, path) : {}
      if (many) await drawn(path, params)
      const { text, why, holes, tags, life } = await shellOf(mod, params, path)
      if (whole && (why || holes.length))
        throw Error(path + " não é toda estática, e ensureStatic = 'navigation' exige isso: " + (why ?? 'uma parte depende da requisição'))
      if (why && instant) console.warn('[tessurix] ' + path + ' não tem parte estática: ' + why + ' fora de <Defer>')
      // The whole page is the same for everyone.
      complete = !many && holes?.length === 0 && !closed(path)
      if (complete) break
      const file = route.id + '-' + shells.length + '.shell'
      await writeFile('.tessurix/' + file, text)
      // Nothing of the page appears before the request. known: the page says that it is right.
      shells.push({ path, file, ...(why && { why, ...(!instant && { known: true }) }), ...(tags.length && { tags }), ...(life && { life }) })
    }
    if (!complete) {
      route.shells = shells
      return
    }
  }
  if (!complete && !made && page.revalidate === undefined && !page.generateStaticParams) return
  if (!route.serverOnly || page.stream || page.identity || page.exists)
    throw Error('Static pages must be public and server-only')
  if (page.revalidate !== undefined && (!Number.isSafeInteger(page.revalidate) || page.revalidate < 1))
    throw Error('Invalid revalidate interval')
  if (many) {
    route.dynamic = true
    route.entries = []
    if (ready) route.auto = true
    const unique = new Set()
    for (const path of ready?.keys() ?? ((await staticParams(mod)) ?? []).map((params) => pathname(route.segments, params))) {
      if (unique.has(path)) throw Error('Duplicate static params ' + path)
      unique.add(path)
      const file = route.id + '-' + route.entries.length + '.html'
      route.entries.push({ file, path })
    }
    mod.entries = route.entries
    for (const { path, file } of route.entries) {
      await drawn(path, match(route.segments, path))
      // The images of the page enter its head.
      const drawnOnce = pictures.length ? undefined : ready?.get(path)
      const tags = drawnOnce?.tags ?? new Set()
      const html = drawnOnce?.html ?? await recordTags(tags, () => oneRender(() => output(mod, publicProps(match(route.segments, path), path))))
      await writeFile('.tessurix/' + file, html)
      const entry = route.entries.find((entry) => entry.path === path)
      if (tags.size) entry.tags = [...tags]
      if (tags.life) entry.life = tags.life
    }
    if (!route.entries.length && !page.revalidate && !page.generateStaticParams) throw Error('Missing static params')
  } else {
    route.static = true
    await drawn(own, {})
    // The images of the page enter its head.
    const ready = found && !pictures.length ? found : undefined
    const tags = ready?.tags ?? new Set()
    // revalidate in a layout counts for the pages that say nothing.
    const time = found ? around(mod) : Infinity
    const html = ready?.html ?? await recordTags(tags, () => oneRender(() => output(mod, publicProps({}, own))))
    await writeFile('.tessurix/' + route.id + '.html', html)
    if (tags.size) route.tags = [...tags]
    if (tags.life || time < Infinity) route.life = Math.min(tags.life ?? Infinity, time)
  }
}

export function cachedPage(body, created, seconds, produce, now = Date.now, waitUntil, failed = (error) => console.error('ISR regeneration failed', error)) {
  let pending,
    retryAt = 0
  const get = () => {
    if (!seconds || now() - created < seconds * 1000) return { body, cache: seconds ? 'HIT' : 'SSG' }
    if (!pending && now() >= retryAt) {
      pending = Promise.resolve()
        .then(produce)
        .then((next) => {
          body = next
          created = now()
        })
        .catch((error) => {
          retryAt = now() + 1000
          failed(error)
        })
        .finally(() => {
          pending = undefined
        })
      waitUntil?.(pending)
    }
    return { body, cache: 'STALE' }
  }
  get.invalidate = async () => {
    if (pending) await pending
    created = -Infinity
    retryAt = 0
  }
  return get
}

const plainText = { 404: ['Página não encontrada', 'This page could not be found.'], 401: ['Login necessário', "You're not authorized to access this page."], 403: ['Acesso negado', 'This page could not be accessed.'] }
/** The page of a project that has no _not-found, _unauthorized or _forbidden. */
const plainPage = (status, text) =>
  '<div role="main" style="display:flex;gap:1.25rem;align-items:center;justify-content:center;min-height:100vh;box-sizing:border-box;padding:1rem;font-family:system-ui,sans-serif"><h1 style="margin:0;font-size:1.5rem;font-weight:500">' +
  status + '</h1><h2 style="margin:0;font-size:.875rem;font-weight:400">' + escape(text) + '</h2></div>'
/** The head of a page that says that something is missing: the one of the layouts, without what is about an address. */
async function boundaryHead(route, props, title) {
  const page = { metadata: { ...(title && { title: { absolute: title } }), robots: 'noindex' } }
  // The address may be what is wrong, as /other in a site with /[locale]. It does not appear in this head.
  const meta = await metadata({ ...route, page, segments: [], entries: undefined, shells: undefined }, props).catch((error) => {
    if (control(error)?.txRedirect) throw error
    // The layout itself may be what called notFound().
    return metadata({ site: route.site, segments: [], icons: route.icons, page }, props)
  })
  return { ...meta, html: meta.html.replace(/<link data-tx-head rel="(canonical|alternate)"[^>]*>|<meta data-tx-head property="og:url"[^>]*>/g, '') }
}
const asks = new Map()
/** Asks `tessurix dev` for a page that is not built yet. */
function openPage(id) {
  if (!asks.size) {
    process.on('message', answered)
    process.once('disconnect', gone)
  }
  return new Promise((ok, fail) => {
    asks.set(id, { ok, fail })
    process.send({ open: id })
  })
}
function answered({ opened, error, routes, assets, chunks }) {
  if (!opened) return
  for (const id of opened) {
    if (error) asks.get(id)?.fail(Object.assign(Error('A compilação falhou'), { txBuild: error }))
    else asks.get(id)?.ok({ made: routes.find((route) => route.id === id), assets, chunks })
    asks.delete(id)
  }
  if (!asks.size) release()
}
function gone() {
  for (const { fail } of asks.values()) fail(Error('O servidor terminou'))
  asks.clear()
  release()
}
function release() {
  process.off('message', answered)
  process.off('disconnect', gone)
}
/** Tags, shortest interval and files of what the build made of a page. */
async function stored(route) {
  if (route.dynamic || route.static || route.shells) {
    // Tags and shortest interval of the cached data that each page used in the build.
    route.used = new Map(
      (route.entries ?? route.shells ?? [{ path: pathname(route.segments, {}), tags: route.tags, life: route.life }]).map(({ path, tags, life }) => [
        path,
        Object.assign(new Set(tags), { life }),
      ]),
    )
    route.files = new Map(
      (route.entries ?? route.shells ?? [{ path: pathname(route.segments, {}), file: route.id + '.html' }]).map(
        (item) => [item.path, item.file],
      ),
    )
    route.digest = createHash('sha256')
      .update(await readFile('.tessurix/' + route.id + '.mjs'))
      .update(await readFile('.tessurix/base.json'))
      .update(await readFile('.tessurix/fonts.json'))
      .digest('hex')
  }
}
export async function loadRoutes(redis, waitUntil) {
  const manifest = JSON.parse(await readFile('.tessurix/routes.json', 'utf8'))
  // First, so the libraries it registers are ready before the code of the pages.
  const early = manifest.find((r) => r.kind === 'instrumentation')
  const instrumentation = early && (await load(early)).page
  await instrumentation?.register?.()
  const texts = manifest.find((r) => r.kind === 'intl')
  const intl = texts && load(texts)
  installIntl(intl && (() => intl))
  const routes = await Promise.all(manifest.map(load))
  await Promise.all(routes.filter(({ later }) => later).map((route) => makesLater(route, routes.find((item) => item.kind === 'config')?.page)))
  const scripts = new Map([['/_tessurix/navigation.js', await readFile('.tessurix/navigation.js')]])
  for (const [name, body] of Object.entries(JSON.parse(await readFile('.tessurix/chunks.json', 'utf8'))))
    scripts.set('/_tessurix/' + name, Buffer.from(body))
  // browserSourceMaps
  for (const [name, body] of Object.entries(JSON.parse(await readFile('.tessurix/maps.json', 'utf8').catch(() => '{}'))))
    scripts.set('/_tessurix/' + name, Buffer.from(body))
  for (const route of routes) {
    if (!route.serverOnly)
      scripts.set('/_tessurix/' + route.asset + '.js', await readFile('.tessurix/' + route.id + '.js'))
    await stored(route)
  }
  if (process.env.TESSURIX_PREVIOUS) {
    const base = process.env.TESSURIX_PREVIOUS + '/.tessurix/'
    const previous = JSON.parse(await readFile(base + 'routes.json', 'utf8'))
    for (const r of previous)
      if (
        Number.isSafeInteger(r.id) &&
        /^[a-f0-9]{24}$/.test(r.asset) &&
        !scripts.has('/_tessurix/' + r.asset + '.js')
      )
        scripts.set('/_tessurix/' + r.asset + '.js', await readFile(base + r.id + '.js'))
    for (const [name, body] of Object.entries(JSON.parse(await readFile(base + 'chunks.json', 'utf8'))))
      if (/^chunk-[A-Z0-9]+\.js$/.test(name) && !scripts.has('/_tessurix/' + name))
        scripts.set('/_tessurix/' + name, Buffer.from(body))
  }
  const written = routes.find((r) => r.kind === 'config')?.page ?? {}
  const config = { ...written, site: siteOf(written) }
  const { i18n } = config.site ?? {}
  setBase(config.basePath)
  setSlash(config.trailingSlash)
  setAssets(config.assetPrefix)
  setCrossOrigin(config.crossOrigin)
  keepAnswers(process.env.TESSURIX_DEV && process.env.TESSURIX_HMR_CACHE, config.serverComponentsHmrCache)
  setLives(config.cacheLife)
  const size = config.cacheMaxMemorySize ?? 64 * 1024 * 1024
  if (!Number.isSafeInteger(size) || size < 0) throw Error('cacheMaxMemorySize needs bytes, or 0 to keep nothing in memory')
  const expire = config.expireTime
  if (expire !== undefined && (!Number.isSafeInteger(expire) || expire < 1)) throw Error('expireTime needs seconds')
  // Redis, when there is one, still keeps the sessions.
  if (config.cacheHandler && process.env.TESSURIX_CACHE_HANDLER !== '0') redis = handlerStore(config.cacheHandler)
  await loadFonts()
  const version = (body) => createHash('sha256').update(body).digest('hex').slice(0, 12)
  versions['/_tessurix/navigation.js'] = version(scripts.get('/_tessurix/navigation.js'))
  const reading = await readFile('.tessurix/reading.js', 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  const style = await readFile('dist/style.css')
  const combined = combinedCss(style)
  if (combined) versions[combinedPath] = version(combined)
  versions['/style.css'] = version(style)
  versions['/_tessurix/fonts.css'] = version(fonts().css)
  const rules = await compileRules(config)
  const outer = await compileRules(config, true)
  const draftSecret = await readFile('.tessurix/draft', 'utf8').catch(() => undefined)
  // With a key of the project, the forms of the previous build still work.
  setActionKeys(process.env.TESSURIX_ACTION_KEY, draftSecret)
  const origins = redirectOrigins(config.redirectOrigins)
  globalThis[Symbol.for('tessurix.activity')] = config.cacheComponents === true
  const bots = config.htmlLimitedBots ?? limitedBots
  if (!(bots instanceof RegExp) || bots.global || bots.sticky) throw Error('htmlLimitedBots needs a regular expression, without g and y')
  const pages = routes.filter((r) => r.kind === 'page')
  for (const r of routes) if (r.kind === 'api') Object.assign(r, { site: config.site, origins })
  const cdn = new Map()
  const closed = (path) => [path, withoutLocale(i18n, path)].some((own) => covers(config.protectedPaths, canonicalPath(own)))
  const placed = (r) => {
    r.site = config.site
    r.open = (path) => !closed(path)
    // The layouts of every page then agree about what stays in the browser.
    r.partial = config.cacheComponents === true
    r.nonce = usesNonce(config)
    r.origins = origins
    if (r.page.cdn !== undefined) {
      const age = r.page.cdn
      if (
        !Number.isSafeInteger(age) ||
        age < 1 ||
        age > 86400 ||
        (!r.static && !r.entries) ||
        r.page.identity ||
        age > (r.page.revalidate ?? Infinity)
      )
        throw Error('Invalid static CDN lifetime')
      for (const { path, life = Infinity } of r.entries ?? [{ path: pathname(r.segments, {}), life: r.life }]) cdn.set(path, Math.min(age, life))
    }
  }
  pages.forEach(placed)
  const assets = resources(config, pages, JSON.parse(await readFile('.tessurix/assets.json', 'utf8')))
  if (combined) assets.set(combinedPath, { type: 'text/css; charset=utf-8', body: combined })
  setManifest(routes.some((r) => r.meta === 'manifest'))
  for (const { meta, segments, file } of routes)
    if (meta) {
      const name = { sitemap: 'sitemap', robots: 'site.robots', manifest: 'site.manifest' }[meta]
      if (segments.length === 1 && (meta === 'sitemap' ? config.sitemap : config.site?.[meta])) throw Error('Use ' + file + ' or ' + name + ' of _routes.server.ts, and not both')
      // The file says all the addresses, so the generated one leaves.
      if (meta === 'sitemap') for (const path of [...assets.keys()]) if (/^\/sitemap(\/\d+)?\.xml$/.test(path)) assets.delete(path)
      assets.delete('/' + segments.join('/'))
    }
  const unknown = routes.find((r) => r.kind === 'missing')
  if (unknown) Object.assign(unknown, { site: config.site, nonce: usesNonce(config) })
  const missing = pages.filter((r) => r.missing).sort((a, b) => b.missing.length - a.missing.length)
  const apis = routes.filter((r) => r.kind === 'api')
  // Pages and handlers share the addresses. The most specific one answers.
  const answers = routes.filter((r) => r.kind === 'page' || r.kind === 'api')
  const outside = apis.some((r) => r.segments[0] !== 'api')
  function api(path) {
    if (!outside && path !== '/api' && !path.startsWith('/api/')) return
    for (const route of answers) {
      const params = match(route.segments, path)
      if (params)
        return route.kind === 'api' ? { page: route.page, params, stored: route.files && !closed(path) ? () => serveStatic(route, params) : undefined } : undefined
    }
  }
  const file = routes.find((r) => r.kind === 'middleware')?.page
  if (file && typeof file.default !== 'function') throw Error('_middleware.server.ts needs a default function')
  const matches = file && pathMatcher(file.matcher)
  const middleware = file && {
    run: file.default,
    /** Without a request: whether some request to this path goes through it. */
    matches: (path, req, query) =>
      !path.startsWith('/_tessurix/') &&
      path !== '/style.css' &&
      (!assets.has(path) || !!api(path)) &&
      [path, withoutLocale(i18n, path)].some((own) => (req ? matches(own, req, query) : matches.covers(own))),
  }
  /** kind of an address among the routes of [locale], or among the others. */
  const languages = localeRouter(i18n, (path, inside) => {
    if (!inside && (assets.has(path) || scripts.has(path) || path === '/style.css')) return 'fixed'
    for (const { segments } of answers)
      if ((segments[0] === ':' + i18n.param) === inside && match(segments, path)) return segments.slice(inside ? 1 : 0).some((part) => part.startsWith(':')) ? 'dynamic' : 'fixed'
  })
  const settings = imageSettings(config.images)
  const drawings = imageCache()
  // Changes when any path or tag is revalidated.
  let generation = 0
  /** Social image of a page, drawn for an anonymous visitor. */
  async function drawing(path, id, kind = 'og') {
    for (const route of answers) {
      const params = match(route.segments, path)
      if (!params) continue
      const { page } = route
      const address = canonicalPath(path)
      if (route.kind !== 'page' || !language(route.site, params) || closed(address)) return
      const picture = picturesOf(route).find((item) => item.kind === kind)
      if (!picture) return
      const props = {
        ...publicProps(params, address),
        redirect() {
          throw Object.assign(Error('not found'), { txNotFound: true })
        },
        notFound() {
          throw Object.assign(Error('not found'), { txNotFound: true })
        },
      }
      try {
        const { body } = await drawings(JSON.stringify([generation, address, id, kind]), page.revalidate ?? 3600, async () => {
          if (page.exists && !(await page.exists(props))) props.notFound()
          const image = (await imageList(picture.source, props)).find((item) => item.id === id)
          if (!image) props.notFound()
          return { body: await draw(route, picture, props, image) }
        })
        return body
      } catch (error) {
        if (control(error).txNotFound || error.txRedirect) return
        throw error
      }
    }
  }
  const admit = renderScheduler()
  const namespace = process.env.TESSURIX_CACHE_NAMESPACE ?? 'local'
  /** Work that no visitor waited for. onRequestError knows, and the old content stays. */
  function lateFailure(message, error, route, path = '') {
    console.error(message, error)
    const name = typeof route === 'string' ? route : '/' + route.segments.join('/')
    Promise.resolve()
      .then(() => instrumentation?.onRequestError?.(error, { id: '', method: 'GET', route: name, path, headers: {}, type: 'render', revalidate: 'stale' }))
      .catch(() => {})
  }
  const release = createHash('sha256')
    .update(JSON.stringify(manifest))
    .update(JSON.stringify(config.site ?? {}))
  for (const r of routes)
    if (r.kind !== 'island' && !r.pending) release.update(await readFile('.tessurix/' + r.id + '.mjs'))
  release
    .update(await readFile('.tessurix/assets.json'))
    .update(await readFile('.tessurix/navigation.js'))
    .update(reading ?? '')
    .update(await readFile('dist/style.css'))
  const id = release.digest('hex').slice(0, 16)
  const data = installCache(dataCache({ redis, namespace, waitUntil, release: () => id, maxBytes: size, failed: (key, error) => lateFailure('cache("' + key + '") refresh failed; retaining the last value', error, 'cache("' + key + '")') }))
  const cache = new Map(),
    pending = new Map()
  let dynamicCount = 0
  const key = (type, value) => tagKey(namespace, type, value)
  const usedKey = (route, path) =>
    'tessurix:used:' + createHash('sha256').update(JSON.stringify([namespace, route.digest, path])).digest('hex')
  function used(route, path) {
    // Only as many paths as the page cache keeps.
    if (!route.used.has(path)) {
      if (route.used.size >= 1024) route.used.delete(route.used.keys().next().value)
      route.used.set(path, new Set())
    }
    return route.used.get(path)
  }
  function labels(route, params) {
    const value = route.page.tags
    const tags = typeof value === 'function' ? value(params) : (value ?? [])
    if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string' || !t || t.length > 256))
      throw Error('Invalid tags')
    return tags
  }
  // Old pages whose new version was being produced when a tag changed again.
  const late = new Map()
  let starts = 0
  // What this process revalidated. The files of the build are then old.
  const moved = new Map()
  const touched = new Set()
  let everything = 0
  const limit = 10000
  // Past the limit, everything made until now counts as old.
  function move(name) {
    if (moved.size >= limit) {
      everything = Date.now()
      moved.clear()
    }
    moved.set(name, Date.now())
  }
  const touch = (tag) => touched.size < limit && touched.add(tag)
  async function invalidate(type, value, window = 0) {
    if (type === 'path') {
      if (typeof value !== 'string' || /[?#\\\s]/.test(value)) throw Error('Expected canonical local path')
      const [first, ...others] = languages?.every(value) ?? [value]
      for (const path of others) await invalidate(type, path, window)
      value = localPath(canonicalPath(first))
    }
    if (typeof value !== 'string' || !value || value.length > 2048)
      throw Error('Invalid revalidation target')
    generation++
    if (value === '/sitemap.xml') sitemap = undefined
    if (type === 'path') move(value)
    else touch(value)
    const until = window && Date.now() + window
    if (redis) await redis.set(pulseKey(namespace), randomUUID(), 'EX', 86400 * 30)
    if (redis) await redis.set(key(until ? 'soft' : type, value), until ? softToken(until) : Date.now() + ':' + randomUUID(), 'EX', 86400 * 30)
    if (type === 'tag') data.invalidate(value, until)
    for (const [path, entry] of [...cache]) {
      if (type === 'path' ? path !== value : !entry.tags.includes(value) && !used(entry.route, path).has(value)) continue
      if (until) {
        // With Redis, the mark of the tag tells every process.
        if (redis) continue
        entry.until = Math.min(entry.until ?? Infinity, until)
        if (pending.has(path + '|')) late.set(path, until)
      } else if (entry.indirect || !entry.ttl) {
        cache.delete(path)
        if (!redis) await initialize(entry.route, path, entry.params, true)
      } else await entry.get.invalidate()
    }
  }
  // Addresses that come from data, added to the pages found in the build.
  let sitemap
  if (config.sitemap) {
    if (typeof config.sitemap !== 'function') throw Error('sitemap must be a function')
    const target = '/sitemap.xml'
    const { paths } = assets
    async function files() {
        const token = redis?.status === 'ready' ? await redis.get(key('path', target)).catch(() => null) : null
        if (!sitemap || sitemap.token !== token || sitemap.until < Date.now()) {
          const next = { token, until: Date.now() + 3600000 }
          next.xml = Promise.resolve()
            .then(() => config.sitemap())
            .then((entries) => sitemapFiles(config.site, paths, entries))
          sitemap = next
          next.xml.catch(() => {
            if (sitemap === next) sitemap = undefined
          })
        }
        return sitemap.xml
    }
    assets.set(target, { type: 'application/xml', body: async () => (await files()).xml })
    // The number of files is only known after reading the data.
    const part = (path) => /^\/sitemap\/([1-9]\d{0,4})\.xml$/.exec(path)?.[1]
    const get = assets.get.bind(assets)
    const has = assets.has.bind(assets)
    assets.has = (path) => has(path) || !!part(path)
    assets.get = (path) =>
      get(path) ??
      (part(path) ? { type: 'application/xml', body: async () => (await files()).parts[part(path) - 1] } : undefined)
  }
  /** The same way to write a pattern of files: without groups and regions, and with : for the values. */
  const patternOf = (path) => path.split('/').filter((part) => part && !/^(\([^.()]+\)|[@]|_slot-)/.test(part)).map((part) => (/^:?\[/.test(part) || part.startsWith(':') ? ':' : part))
  const shapes = answers.map((route) => [route, patternOf('/' + route.segments.join('/'))])
  const markOf = (type, pattern) => type + ':/' + pattern.join('/')
  async function revalidatePath(path, type) {
    if (type === undefined) return invalidate('path', path)
    if (!['page', 'layout'].includes(type)) throw Error("revalidatePath() accepts 'page' or 'layout'")
    if (typeof path !== 'string' || !path.startsWith('/') || path.length > 1024) throw Error('Invalid revalidation target')
    const pattern = patternOf(path)
    const reaches = shapes.filter(([, own]) => (type === 'page' ? own.length === pattern.length : own.length >= pattern.length) && pattern.every((part, i) => own[i] === part)).map(([route]) => route)
    generation++
    // Addresses with values are not all known, so the mark is of the pattern.
    const mark = markOf(type, pattern)
    move(mark)
    if (redis) await redis.set(key('path', mark), Date.now() + ':' + randomUUID(), 'EX', 86400 * 30)
    for (const route of reaches) if (!route.segments.some((part) => part.startsWith(':'))) await invalidate('path', pathname(route.segments, {}))
    if (!redis) for (const [address, entry] of [...cache]) if (reaches.includes(entry.route) && entry.route.segments.some((part) => part.startsWith(':'))) cache.delete(address)
  }
  /** Marks of the patterns that include a page. */
  const marksOf = (pattern) => [markOf('page', pattern), ...pattern.map((_, i) => markOf('layout', pattern.slice(0, i + 1))), markOf('layout', [])]
  const recent = new Map()
  /** When revalidatePath() last named this address, or 0. */
  function since(path) {
    if (!redis && !moved.size) return 0
    const pattern = shapes.find(([route]) => match(route.segments, path))?.[1]
    const names = [canonicalPath(path), ...(pattern ? marksOf(pattern) : [])]
    const here = Math.max(everything, ...names.map((name) => moved.get(name) ?? 0))
    if (redis?.status !== 'ready') return here
    const known = recent.get(path)
    if (known && Date.now() - known.at < 1000) return known.time instanceof Promise ? known.time.then((time) => Math.max(time, here)) : Math.max(known.time, here)
    const found = { at: Date.now() }
    found.time = redis.mget(...names.map((name) => key('path', name))).then(
      (tokens) => (found.time = Math.max(0, ...tokens.map((token) => (token ? Number(String(token).split(':')[0]) || 0 : 0)))),
      () => (found.time = 0),
    )
    if (recent.size >= 1024) recent.delete(recent.keys().next().value)
    recent.set(path, found)
    return found.time.then((time) => Math.max(time, here))
  }
  const revalidateTag = async (tag, profile) => invalidate('tag', tag, staleWindow(profile))
  async function initialize(route, path, params, force = false, epoch = '') {
    const begun = ++starts
    const file = route.files.get(path)
    const seen = used(route, path)
    const produce = async () => {
      const found = new Set()
      const html = await recordTags(found, async () => {
        if (!route.shells) return shared(route, params, path)
        const { text, tags, life } = await withoutVisitor('page', () => shellOf(route, params, path))
        tags.forEach((tag) => found.add(tag))
        if (life) found.life = life
        return text
      }, () => since(path))
      if (found.life) seen.life = found.life
      const extra = [...found].filter((tag) => !seen.has(tag))
      extra.forEach((tag) => seen.add(tag))
      if (extra.length && redis?.status === 'ready')
        // The other processes learn which tags refresh this page.
        await redis.multi().sadd(usedKey(route, path), ...extra).expire(usedKey(route, path), 86400 * 30).exec()
      if (extra.length && cache.has(path)) cache.get(path).indirect = true
      return html
    }
    const old = !redis && (since(path) || (touched.size && (touched.size >= limit || [...labels(route, params), ...seen].some((tag) => touched.has(tag)))))
    const disk = file && !force && !epoch && !old ? '.tessurix/' + file : null
    const body = disk ? fillVersions(await readFile(disk, 'utf8')) : await produce()
    const stamp = disk ? (await stat(disk)).mtimeMs : Date.now()
    // Data with a shorter interval also shortens the one of the page.
    const shortest = Math.min(route.page.revalidate ?? around(route), seen.life ?? Infinity)
    const ttl = shortest < Infinity ? shortest : undefined
    const identity = JSON.stringify([namespace, route.digest, path, epoch, file && !epoch ? body : null])
    const get =
      redis && ttl
        ? sharedPage(redis, identity, body, stamp, ttl, produce, { waitUntil })
        : cachedPage(body, stamp, ttl, produce, Date.now, waitUntil, (error) => lateFailure('ISR regeneration failed', error, route, path))
    const tags = labels(route, params)
    const entry = {
      route,
      params,
      ttl,
      get,
      tags,
      epoch,
      begun,
      indirect: route.dynamic || !!route.shells || tags.length > 0 || seen.size > 0 || !ttl,
    }
    if ((route.dynamic || route.shells) && dynamicCount >= 512) {
      for (const [k, v] of cache)
        if (v.route.dynamic || v.route.shells) {
          cache.delete(k)
          dynamicCount--
          break
        }
    }
    // A version that started before the one in place is older.
    const prev = cache.get(path)
    if ((prev?.begun ?? 0) < begun) {
      const wasDynamic = !!(prev?.route.dynamic || prev?.route.shells)
      const isDynamic = !!(entry.route.dynamic || entry.route.shells)
      cache.set(path, entry)
      if (isDynamic && !wasDynamic) dynamicCount++
      else if (!isDynamic && wasDynamic) dynamicCount--
    }
    return entry
  }
  for (const route of pages)
    if (route.static) {
      const path = pathname(route.segments, {})
      await initialize(route, path, {})
    }
  async function serveStatic(route, params) {
    let path
    try {
      path = pathname(route.segments, params)
    } catch {
      // A value that is never stored, such as one with a slash.
      return
    }
    // The other pages are made when someone visits them. Without revalidate, a handler answers each request.
    if (!route.shells && !route.files.has(path) && (route.visited || (route.kind === 'api' && !route.page.revalidate) || (await unlisted(route, path)))) return
    let entry = cache.get(path)
    let epoch = '',
      hard = '',
      until = entry?.until
    if (redis) {
      const own = labels(route, params)
      const seen = used(route, path)
      if (redis.status === 'ready') {
        try {
          const names = [...new Set([...own, ...seen])]
          const places = [path, ...marksOf(patternOf('/' + route.segments.join('/')))]
          const [[failed, tokens], [, others]] = await redis
            .pipeline()
            .mget(...places.map((place) => key('path', place)), ...names.flatMap((t) => [key('tag', t), key('soft', t)]))
            .smembers(usedKey(route, path))
            .exec()
          if (failed) throw failed
          const extra = (others ?? []).filter((tag) => !names.includes(tag))
          extra.forEach((tag) => seen.add(tag))
          if (extra.length) tokens.push(...(await redis.mget(...extra.flatMap((t) => [key('tag', t), key('soft', t)]))))
          const all = [...names, ...extra]
          const marks = (list) => list.filter(([, token]) => token).sort(([a], [b]) => (a < b ? -1 : 1))
          const fixed = marks([...places.map((place, i) => ['path ' + place, tokens[i]]), ...all.map((tag, i) => [tag, tokens[places.length + 2 * i]])])
          const soft = marks(all.map((tag, i) => [tag, tokens[places.length + 1 + 2 * i]]))
          if (fixed.length) hard = JSON.stringify(fixed)
          epoch = soft.length ? JSON.stringify([hard, soft]) : hard
          // Only marks that let the old page be sent changed.
          if (entry && entry.epoch !== epoch && (entry.hard ?? '') === hard)
            until = Math.min(...soft.filter(([, token]) => !entry.epoch.includes(token)).map(([, token]) => softEnd(token)))
        } catch {
          return { body: await shared(route, params, path), cache: 'BYPASS' }
        }
      } else return { body: await shared(route, params, path), cache: 'BYPASS' }
    }
    if (!entry || entry.epoch !== epoch || entry.until) {
      const id = path + '|' + epoch
      if (!pending.has(id))
        pending.set(
          id,
          initialize(route, path, params, !!entry?.until, epoch)
            .then((next) => {
              next.hard = hard
              if (late.has(path)) next.until = late.get(path)
              return next
            })
            .finally(() => {
              pending.delete(id)
              late.delete(path)
            }),
        )
      const job = pending.get(id)
      if (entry && until < Infinity && Date.now() < until) {
        const refresh = job.catch((error) => lateFailure('Page refresh failed; retaining the last version', error, route, path))
        waitUntil?.(refresh)
        return entry.get()
      }
      entry = await job
    }
    return entry.get()
  }
  // Pages whose shared part keeps changing are drawn on each request.
  const missed = new Map()
  const parsed = new Map()
  let warming = false
  /** cacheComponents: the answer that starts with the shared part, when this address has one. */
  async function partial(route, props, params, asked, context) {
    let path
    try {
      path = pathname(route.segments, params)
    } catch {
      // A value that is never stored, such as one with a slash.
      return
    }
    if (context.fresh || canonicalPath(context.path ?? asked) !== canonicalPath(path) || missed.get(path) >= 3) return
    if (!cache.has(path) && !route.files.has(path)) {
      // This visitor does not wait for it. One at a time, so many new addresses do not take the server.
      if (!warming) {
        warming = true
        const job = serveStatic(route, params)
          .catch((error) => lateFailure('The shared part of ' + path + ' failed', error, route, path))
          .finally(() => {
            warming = false
          })
        waitUntil?.(job)
      }
      return
    }
    const { body, cache: state } = await serveStatic(route, params)
    // Read once, and kept while the text is the same.
    let known = parsed.get(path)
    if (known?.body !== body) {
      const end = body.indexOf('\n')
      known = { body, found: JSON.parse(body.slice(0, end)), html: body.slice(end + 1) }
      if (parsed.size >= 512) parsed.delete(parsed.keys().next().value)
      parsed.set(path, known)
    }
    const { found, html } = known
    if (!found) return
    found.edition ??= digest(html)
    if (context.whole && found.holes.includes('head')) return
    if (context.early === 'shell' && found.holes.length) return route.page.interceptFrom ? undefined : { body: html, cache: 'SHELL', edition: found.edition }
    if (!found.holes.length) return { body: html, cache: state, edition: found.edition }
    return resumed(route, props, { ...publicProps(params, path), locale: props.locale }, found, html, () => {
      if (missed.size >= 1024) missed.delete(missed.keys().next().value)
      missed.set(path, (missed.get(path) ?? 0) + 1)
      route.files.delete(path)
      cache.delete(path)
    }, context.draft ? undefined : context.have)
  }
  async function boundary(route, props, name, status) {
    await prepareIntl(route, props)
    const view = route.boundaries[name]
    const texts = plainText[status]
    if (!view && !texts) return { status, body: 'Erro interno' }
    const plain = { ...route, serverOnly: true }
    const text = !view && texts[/^pt\b/i.test(language(route.site, props.params) ?? 'pt') ? 0 : 1]
    const head = await boundaryHead(route, props, text && status + ': ' + text)
    const [top, tail] = (await documentParts(plain, props, head).catch((error) => {
      if (control(error)?.txRedirect) throw error
      // The layout itself may be what failed or called notFound().
      if (!error?.txNotFound && !error?.txDenied) props.reportFailure?.('render', error)
      return documentParts({ ...plain, wrappers: [], layouts: [] }, props, head)
    })).map(withoutMarks)
    return { status, body: top + (view ? await complete(route.render(await route.settle(await view(props)), at(props, 'b'))) : plainPage(status, text)) + tail }
  }
  /** No page has this address and no _not-found covers it: the layout of the site stays around the text. */
  async function lost(path, query, user, context = {}) {
    const any = pages.find((route) => route.layouts.some((file) => !file.includes('/'))) ?? pages[0]
    if (!any) return
    const keep = (list) => list.filter((_, i) => !any.layouts[i].includes('/'))
    const route = { ...any, segments: [], tree: [], wrappers: keep(any.wrappers), layouts: keep(any.layouts), heads: keep(any.heads ?? []), boundaries: {}, intercepts: [] }
    return boundary(route, { params: {}, path, query: new URLSearchParams(query), user, ...context }, 'not-found', 404)
  }
  /** The document of a page that is sent in parts. */
  async function framed(route, props, regions) {
    await prepareIntl(route, props)
    const job = metadata(route, props)
    job.catch(() => {})
    const frames = await framesOf(route, props)
    return documentParts(route, props, await headFor(props, job, regions), undefined, frames)
  }
  async function streaming(route, props, frame) {
    const regions = frame?.regions ?? []
    const [head, tail] = (frame ?? (await framed(route, props, regions))).map(withoutMarks)
    return {
      progressive: !route.page.interceptFrom,
      async *chunks(progressive = false) {
        const prefix = head + (route.shell ?? '')
        yield progressive ? prefix + tail : prefix
        try {
          if (route.page.stream) {
            let parts = 0
            for await (const block of route.page.default(props)) yield await complete(route.render(await route.settle(block), at(props, 'c' + parts++)))
            yield* arrivals(route, props, new Map(), regions)
          } else {
            const jobs = new Map()
            for (const [name, task] of [
              [
                'main',
                Promise.resolve()
                  .then(() => route.page.default(props))
                  .then((tree) => route.settle(tree, regions)),
              ],
              ...auxiliary(route, props, regions),
            ]) {
              if (jobs.has(name)) throw Error('Duplicate slot')
              jobs.set(
                name,
                task
                  .then((tree) => (tree === undefined ? '' : complete(route.render(tree, at(props, name === 'main' ? 'p' : 's-' + name, undefined, name === 'main' ? 'p' : 'region:' + name)))))
                  .catch((error) => fallbackView(route, props, error))
                  .then((html) => ({ name, html: '<div data-parallel="' + name + '">' + html + '</div>' })),
              )
            }
            const loading = route.boundaries.loading
            if (loading)
              yield '<div data-tx-loading role="status">' + await complete(route.render(await route.settle(await loading(props)), at(props, 'w'))) + '</div>'
            yield* arrivals(route, props, jobs, regions)
          }
        } catch (error) {
          props.reportFailure?.('stream', error)
          yield '<p role="alert">Falha ao carregar conteúdo.</p>'
        }
        if (!progressive) yield tail
      },
    }
  }
  const fixedLabels = new Map()
  for (const r of [...apis, ...pages])
    if (!r.segments.some((x) => x.startsWith(':')))
      fixedLabels.set('/' + r.segments.join('/'), '/' + r.segments.join('/'))
  const editions = new Map()
  /** Development: builds the page and puts it in the place of the empty one. */
  const open = (route) =>
    (route.opening ??= (async () => {
      const { made, assets: files, chunks } = await openPage(route.id)
      const next = await load(made)
      // The answers of a handler read the site from this object.
      if (route.kind === 'api') Object.assign(next, { site: route.site, origins: route.origins })
      await stored(next)
      for (const [path, { hash, type }] of Object.entries(files)) assets.set(path, { type, file: '.tessurix/' + hash + '.asset', hash })
      for (const [name, body] of Object.entries(chunks)) scripts.set('/_tessurix/' + name, Buffer.from(body))
      Object.assign(route, next)
      if (route.kind === 'page') placed(route)
      if (route.static) await initialize(route, pathname(route.segments, {}), {})
      delete route.pending
    })().finally(() => {
      route.opening = undefined
    }))
  /** The pages that this address needs and that are not built yet. */
  function closedFor(path) {
    if (path.startsWith('/_') || !routes.some((r) => r.pending)) return []
    const route = answers.find((r) => match(r.segments, path))
    const file = assets.has(path) || scripts.has(path) || path === '/style.css'
    if (file && route?.kind !== 'api')
      // It has the addresses of all the pages.
      return /^\/sitemap(\/\d+)?\.xml$/.test(path) ? pages.filter((r) => r.pending) : []
    if (route) return route.pending ? [route] : []
    // The page that says that nothing was found, and the one that lends its layout to it.
    const near = missing.filter((r) => match(r.missing, '/' + path.split('/').slice(1, r.missing.length + 1).join('/')))
    return [near[0], !near.length && !unknown && (pages.find((r) => r.layouts.some((file) => !file.includes('/'))) ?? pages[0])].filter((r) => r?.pending)
  }
  return {
    closedFor,
    async open(path) {
      const list = closedFor(path)
      if (!list.length) return
      await Promise.all(list.map(open))
      if (!/^\/sitemap(\/\d+)?\.xml$/.test(path) || !assets.has(path)) return
      const all = resources(config, pages, JSON.parse(await readFile('.tessurix/assets.json', 'utf8')))
      assets.paths.clear()
      for (const known of all.paths) assets.paths.add(known)
      // With sitemap in the configuration, the text is made from these addresses in each reading.
      if (config.sitemap) sitemap = undefined
      else for (const [name, file] of all) if (/^\/sitemap(\/\d+)?\.xml$/.test(name)) assets.set(name, file)
    },
    /** Development: the file of the page that answers this address. */
    fileOf: (path) => answers.find((r) => match(r.segments, path))?.file,
    release: id,
    languages,
    lost,
    /** cacheComponents: the version of a page that is the same for everyone. */
    editionOf({ body, cache: state }) {
      if (!config.cacheComponents || !['SSG', 'HIT', 'STALE'].includes(state)) return
      let found = editions.get(body)
      if (!found) {
        if (editions.size >= 512) editions.delete(editions.keys().next().value)
        editions.set(body, (found = digest(body)))
      }
      return found
    },
    rules,
    outside: outer,
    draftSecret,
    waitUntil,
    /** How an address is answered, to choose between the application and a rewrite. */
    known(path) {
      if (assets.has(path) || scripts.has(path) || path === '/style.css') return 'fixed'
      for (const r of answers)
        if (match(r.segments, path)) return r.segments.some((part) => part.startsWith(':')) ? 'dynamic' : 'fixed'
    },
    label(path) {
      if (path.startsWith('/_actions/')) return 'action'
      if (assets.has(path) || scripts.has(path) || path === '/style.css') return 'asset'
      if (fixedLabels.has(path)) return fixedLabels.get(path)
      for (const r of answers)
        if (match(r.segments, path)) return '/' + r.segments.join('/')
      return 'other'
    },
    scripts,
    assets,
    reading: reading && !config.assetPrefix && !config.crossOrigin && { code: reading, tag: boot() + '</script>' },
    criticalCss: new Map(pages.filter((r) => r.page.criticalCss !== undefined).map((r) => [r.id, r.page.criticalCss])),
    cdn,
    config,
    origins,
    /** Robots that only read the head of the document. */
    whole: (agent) => bots.test(agent ?? ''),
    senders: senders([...(config.allowedOrigins ?? []), ...new Set(Object.values(i18n?.homes ?? {}).map(([origin]) => origin))]),
    expire,
    logging: development(config.logging),
    revalidatePath,
    revalidateTag,
    since,
    api,
    middleware,
    instrumentation,
    drawing,
    image: settings.allow.length ? remoteImages(settings, process.env.TESSURIX_IMAGES_DIR) : undefined,
    /** The part that shows an address inside another page. Without an answer, the browser opens the whole page. */
    region: (options) => oneRender(() => showRegion(options)),
    /** The page that receives a form, with the action chosen by the form. */
    form(path, name) {
      for (const route of pages) {
        const params = match(route.segments, path)
        if (!params) continue
        const { actions } = route.page
        const action = actions && Object.hasOwn(actions, name) ? actions[name] : openedAction(name, canonicalPath(path))
        return { path, name, params, action }
      }
    },
    renderForm: (form, query, user, ssoEnabled, context, response, status) =>
      oneRender(() => resolvePage(form.path, query, user, ssoEnabled, response, context, status)),
    async resolve(...args) {
      try {
        return await oneRender(() => resolvePage(...args))
      } catch (error) {
        if (control(error)?.txRedirect) return { redirect: destination(error.txRedirect, origins), permanent: error.txPermanent }
        throw error
      }
    },
  }
  async function showRegion({ path, from, name, query, user, ssoEnabled, context }) {
    if (!user && closed(from)) return
    const route = pages.find((item) => match(item.segments, from))
    const i = route?.intercepts?.findIndex((item) => item.name === name && match(item.segments, path)) ?? -1
    if (i < 0) return
    const { segments, tree, page, View } = route.intercepts[i]
    const params = match(segments, path)
    const props = { params, path, query: new URLSearchParams(query), user, ssoEnabled, ...context }
    locate(at(props, 'i'), canonicalPath(path))
    try {
      const { title, locale } = await metadata({ site: route.site, page, segments }, props)
      const view = await route.settle(await View(props))
      if (hasContexts()) await framesOf(route, props)
      const inside = view == null || view === false ? '' : await complete(route.render(view, at(props, 'i' + i, undefined, 'region:' + name)))
      return `<!doctype html><html lang="${escape(locale ?? 'pt-BR')}"><title>${escape(title ?? '')}</title><body><div class="contents" data-intercepted="${name}" data-params="${escape(JSON.stringify(params))}" data-segments="${escape(JSON.stringify(selected(tree, { ...match(route.segments, from), ...params })))}">${inside}</div>`
    } catch (error) {
      if (!control(error)?.txRedirect && !error?.txNotFound && !error?.txDenied) throw error
    }
  }
  async function resolvePage(path, query, user, ssoEnabled, response, context = {}, status = 200) {
    // A page that answers a form shows its result, so it never comes from the cache.
    const live = !!context.action || !!context.draft
    const { early } = context
    if (early && live) return
    const fixed = live ? undefined : cache.get(path)
    if (fixed?.route.static && !fixed.indirect && !redis && !early) return { status: 200, ...(await fixed.get()) }
    for (const route of pages) {
      const params = match(route.segments, path)
      if (!params) continue
      const locale = language(route.site, params)
      if (!locale) return { status: 404, body: 'Locale unavailable' }
      if (early && prefetchOf(route) === 'force-disabled') return
      // The shared part is all that the project allows before the click.
      if (early && ['prefetch', 'navigation'].includes(staticLevel(route))) context = { ...context, early: 'shell' }
      const props = { locale, params, path, query: new URLSearchParams(query), user, ssoEnabled, ...context }
      locate(at(props, 'p'), canonicalPath(path))
      try {
        if (route.files && !route.shells && !live) {
          const result = await serveStatic(route, params).catch((error) => {
            // The build found that the pages of the list are the same for everyone, and this one is not.
            if (!route.auto || !error?.txVisitor) throw error
            route.visited = true
          })
          if (result) return { status: 200, ...result }
          if (closes(route) && (!route.visited || (await unlisted(route, canonicalPath(path))))) return await boundary(route, props, 'not-found', 404)
        }
        if (route.only && !route.only.includes(canonicalPath(path))) return await boundary(route, props, 'not-found', 404)
        if (route.later && !route.files && (await unlisted(route, canonicalPath(path)))) return await boundary(route, props, 'not-found', 404)
        if (route.shells && closes(route) && !route.shells.some((item) => item.path === canonicalPath(path)))
          return await boundary(route, props, 'not-found', 404)
        if (route.shells && !live) {
          const result = await partial(route, props, params, path, context)
          if (result) return { status: 200, ...result }
        }
        if (context.early === 'shell') return
        await prepareIntl(route, props)
        if (route.page.exists && !(await route.page.exists(props)))
          return boundary(route, props, 'not-found', 404)
        const parallel = route.serverOnly && Object.keys(route.boundaries).some((k) => k.startsWith('slot:'))
        let frame
        const waited = []
        if (parallel && !route.page.stream && route.shell === undefined && !route.placed) {
          // The layouts decide whether the regions are inside them. It is learned once for each page.
          frame = Object.assign(await framed(route, props, waited), { regions: waited })
          route.placed = frame.some((part) => part.includes('<!--tx-region:'))
        }
        if (!route.placed && (route.shell !== undefined || route.page.stream || parallel || (route.serverOnly && route.boundaries.loading)))
          return { status, ...(await streaming(route, props, frame)) }
        await admit()
        if (response?.destroyed) return
        const regions = frame?.regions ?? []
        const body = await output(route, props, regions, frame)
        return { status, ...(regions.length || regions.head ? deferred(route, props, body, regions) : { body }) }
      } catch (error) {
        if (control(error)?.txRedirect) throw error
        if (error?.txNotFound) return boundary(route, props, 'not-found', 404)
        if (error?.txDenied) return boundary(route, props, denied[error.txDenied], error.txDenied)
        context.reportFailure?.('render', error)
        if (!route.boundaries.error) throw error
        return boundary(route, props, 'error', 500)
      }
    }
    if (!path.startsWith('/api/') && !path.startsWith('/_')) {
      if (unknown) {
        const props = { params: {}, path, query: new URLSearchParams(query), user, ssoEnabled, ...context }
        await prepareIntl(unknown, props)
        locate(at(props, 'p'), canonicalPath(path))
        const [head, tail] = await documentParts(unknown, props, await metadata(unknown, props))
        return { status: 404, body: head + await complete(unknown.render(await unknown.settle(await unknown.page.default(props)), at(props, 'p'))) + tail }
      }
      for (const route of missing) {
        const prefix =
          '/' +
          path
            .split('/')
            .slice(1, route.missing.length + 1)
            .join('/')
        const params = match(route.missing, prefix)
        if (params)
          return boundary(
            route,
            { params, path, query: new URLSearchParams(query), user, ssoEnabled, ...context },
            'not-found',
            404,
          )
      }
    }
  }
}
