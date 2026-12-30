// The files of @tessurix/icons, made from the drawings of src/icons/*.json. The build of a site takes only the icons that it uses.
import { readdir, readFile } from 'node:fs/promises'

const each = 64
const groupsOf = (list) => Array.from({ length: Math.ceil(list.length / each) }, (_, at) => list.slice(at * each, at * each + each))
const names = (list) => list.join(', ')

/** Heroicons, Tabler and Phosphor. Each address has a version for Tessurix and one for React, with the same drawings. Gives { exports } and how many drawings each set has. */
async function packSets(put) {
  const read = async (set) => JSON.parse(await readFile(`src/icons/${set}.json`, 'utf8'))
  const [heroicons, tabler, phosphor] = await Promise.all(['heroicons', 'tabler', 'phosphor'].map(read))
  const exports = {}
  const address = (place, file) => {
    exports['./' + place] = { types: `./types/${file}.d.ts`, default: `./dist/${file}.js` }
  }
  /** icons: [name, drawing, other names]. sides: [address, module, type, what makes an icon, more code, more types] */
  async function pack(slug, set, version, icons, sides) {
    const origin = `// Drawings of ${set} ${version}, under the MIT license. See LICENSE-${set}.txt.\n`
    await put(`dist/${slug}-drawings.js`, origin + icons.map(([name, drawing]) => `export const ${name}=${JSON.stringify(drawing)}\n`).join(''))
    const others = icons.filter(([, , more]) => more?.length).map(([name, , more]) => `  ${names(more.map((other) => name + ' as ' + other))},\n`).join('')
    for (const { place, from, type, make, setup = '', values = '', types = '' } of sides) {
      const file = slug + (place.startsWith('react/') ? '-react' : '') + (place.endsWith('/ssr') ? '-ssr' : '') + '-icons'
      await put(`dist/${file}.js`, `${origin}import * as drawings from './${slug}-drawings.js'\n${setup}${icons.map(([name]) => `export const ${name} = /* @__PURE__ */ ${make(name)}\n`).join('')}`)
      await put(`types/${file}.d.ts`, `import type { ${type} } from '../src/${from}.js'\n${icons.map(([name]) => `export declare const ${name}: ${type}\n`).join('')}`)
      if (!values && !types) address(place, file)
      else {
        const index = file.replace(/icons$/, 'index')
        const all = `export * from './${file}.js'\n${others && `export {\n${others}} from './${file}.js'\n`}${values}`
        await put(`dist/${index}.js`, all)
        await put(`types/${index}.d.ts`, `${all.replaceAll(`'./${from}.js'`, `'../src/${from}.js'`)}${types && `export type { ${types} } from '../src/${from}.js'\n`}`)
        address(place, index)
      }
    }
  }
  let count = 0
  for (const [set, icons] of Object.entries(heroicons)) {
    if (typeof icons === 'string') continue
    const classic = !/\d/.test(set)
    const size = classic ? (set === 'solid' ? 20 : 24) : Number(set.slice(0, 2))
    const line = set.endsWith('outline') ? (classic ? 2 : 1.5) : 0
    const list = Object.entries(icons)
    if (!classic) count += list.length
    await pack('heroicons-' + set.replace('/', '-'), 'heroicons', classic ? heroicons.classic : heroicons.version, list, [['heroicons/', 'heroicons'], ['react/heroicons/', 'heroicons-react']].map(([place, from]) => ({
      place: place + set, from, type: 'Heroicon', types: from === 'heroicons' ? 'Heroicon, HeroiconProps' : 'Heroicon',
      setup: `import { heroicons } from './${from}.js'\nconst icon = /* @__PURE__ */ heroicons(${[size, line, ...(classic ? [true] : [])]})\n`, make: (name) => `icon(drawings.${name})`,
    })))
  }

  const ofTabler = Object.entries(tabler.icons).map(([name, [kebab, filled, parts, more]]) => [name, [kebab, filled, parts], more])
  // In the order of the original list, which is the one of its files.
  const fileOf = ([name, filled]) => (filled ? '1' + name.replace(/-filled$/, '') : '0' + name) + '.svg'
  const drawings = ofTabler.map(([, drawing]) => drawing).sort((a, b) => (fileOf(a) < fileOf(b) ? -1 : 1))
  const groups = groupsOf(drawings)
  for (const [at, group] of groups.entries()) await put(`dist/tabler-parts/${at}.js`, `export default {\n${group.map((drawing) => JSON.stringify(drawing[0]) + ':' + JSON.stringify(drawing)).join(',\n')}\n}\n`)
  await put('dist/tabler-names.js', `export const groups = ${JSON.stringify(groups.map((group) => group.map(([name]) => name).join(' ')), null, 1)}\n`)
  await put('dist/tabler-list.js', `import { groups } from './tabler-names.js'\nexport default /* @__PURE__ */ groups.join(' ').split(' ')\n`)
  await put('types/tabler-list.d.ts', '/** The names of all the icons, such as home and home-filled. */\ndeclare const iconsList: string[]\nexport default iconsList\n')
  await put('dist/tabler-load.js', `export const load = [\n${groups.map((_, at) => `  () => import('./tabler-parts/${at}.js'),\n`).join('')}]\n`)
  const sides = [['', 'tabler', ''], ['react/', 'tabler-react', '-react']]
  await pack('tabler', 'tabler', tabler.version, ofTabler, sides.map(([place, from, end]) => ({
    place: place + 'tabler', from, type: 'TablerIcon', types: 'Icon, IconNode, IconProps, TablerIcon', setup: `import { icon } from './${from}.js'\n`, make: (name) => `icon(drawings.${name})`,
    values: `export { createReactComponent } from './${from}.js'\nexport * as icons from './tabler${end}-icons.js'\nexport * as iconsList from './tabler-list.js'\n`,
  })))
  for (const [place, from, end] of sides) {
    await put(`dist/tabler${end}-dynamic.js`, `import { lazyIcons } from './lazy.js'\nimport { icon } from './${from}.js'\nimport { load } from './tabler-load.js'\nimport { groups } from './tabler-names.js'\nexport default /* @__PURE__ */ lazyIcons(groups, load, icon)\n`)
    await put(`types/tabler${end}-dynamic.d.ts`, `import type { TablerIcon } from '../src/${from}.js'\n/** Brings an icon by its name: dynamicImports['home']() gives a module with the component in default. */\ndeclare const dynamicImports: Record<string, () => Promise<{ default: TablerIcon }>>\nexport default dynamicImports\n`)
    address(place + 'tabler/dynamic-imports', `tabler${end}-dynamic`)
    address(place + 'tabler/icons-list', 'tabler-list')
  }

  const ofPhosphor = Object.entries(phosphor.icons).map(([name, icon]) => [name, icon.slice(0, 6), [name + 'Icon', ...(icon[6] ?? [])]])
  const common = 'Icon, IconProps, IconWeight'
  await pack('phosphor', 'phosphor', phosphor.version, ofPhosphor, [
    { place: 'phosphor', from: 'phosphor', type: 'Icon', types: common, setup: "import { icon } from './phosphor.js'\n", make: (name) => `icon(drawings.${name})`, values: "export { withIcons } from './phosphor.js'\n" },
    { place: 'react/phosphor', from: 'phosphor-react', type: 'Icon', types: common, setup: "import { icon } from './phosphor-react.js'\n", make: (name) => `icon(drawings.${name}, '${name}')`, values: "export { IconBase, IconContext } from './phosphor-react.js'\nexport * as SSR from './phosphor-react-ssr-index.js'\n" },
    { place: 'react/phosphor/ssr', from: 'phosphor-react', type: 'Icon', types: common, setup: "import { ssrIcon } from './phosphor-react.js'\n", make: (name) => `ssrIcon(drawings.${name}, '${name}')`, values: "export { SSRBase } from './phosphor-react.js'\n" },
  ])
  return { exports, heroicons: count, tabler: ofTabler.length, phosphor: ofPhosphor.length }
}
/** put(path, text) writes a file of the package. Gives the fields of its package.json. */
export async function packIcons(put, runtime) {
  const { version, icons } = JSON.parse(await readFile('src/icons/lucide.json', 'utf8'))
  const list = Object.entries(icons).map(([name, icon]) => ({ ...icon, name, main: icon.names[0], drawing: JSON.stringify([[name, ...icon.classes].join(' '), ...icon.node]) }))
  const own = (text) => text.replaceAll('../runtime.js', '@tessurix/runtime')
  const radix = JSON.parse(await readFile('src/icons/radix.json', 'utf8'))
  const ofRadix = Object.entries(radix.icons)
  for (const file of await readdir('src/icons')) {
    if (file.startsWith('LICENSE')) await put(file, await readFile('src/icons/' + file))
    if (!file.endsWith('.ts')) continue
    const slug = file.slice(0, -3)
    await put('src/' + slug + '.ts', own(await readFile('src/icons/' + slug + '.ts', 'utf8')))
    await put('dist/' + slug + '.js', own(await readFile('dist/icons/' + slug + '.js', 'utf8')))
  }
  const origin = `// Drawings of lucide ${version}, under the ISC and MIT licenses. See LICENSE-lucide.txt.\n`
  await put('dist/drawings.js', origin + list.map(({ main, drawing }) => `export const ${main}=${drawing}\n`).join(''))

  // The other names, such as Home, HomeIcon and LucideHome, are the same component.
  const others = list.map(({ names, main }) => `  ${names.flatMap((name) => [name, name + 'Icon', 'Lucide' + name]).filter((name) => name !== main).map((name) => main + ' as ' + name).join(', ')},\n`).join('')
  const parts = { icon: ['Icon, createLucideIcon, withIcons', 'IconNode, LucideIcon, LucideIconData, LucideIconNode, LucideProps'], react: ['Icon, LucideProvider, createLucideIcon, useLucideContext', 'IconNode, LucideIcon, LucideIconData, LucideIconNode, LucideProps, LucideProviderProps, SVGAttributes'] }
  for (const [from, [values, types]] of Object.entries(parts)) {
    const place = from === 'icon' ? '' : from + '-'
    await put('dist/' + place + 'icons.js', `${origin}import * as drawings from './drawings.js'\nimport { icon } from './${from}.js'\n${list.map(({ main }) => `export const ${main} = /* @__PURE__ */ icon(drawings.${main})\n`).join('')}`)
    await put('types/' + place + 'icons.d.ts', `import type { LucideIcon } from '../src/${from}.js'\n${list.map(({ main }) => `export declare const ${main}: LucideIcon\n`).join('')}`)
    const index = `export * from './${place}icons.js'\nexport * as icons from './${place}icons.js'\nexport {\n${others}} from './${place}icons.js'\n`
    await put('dist/' + place + 'index.js', index + `export { ${values} } from './${from}.js'\n`)
    await put('types/' + place + 'index.d.ts', index + `export { ${values} } from '../src/${from}.js'\nexport type { ${types} } from '../src/${from}.js'\n`)
  }

  // The ones of Radix are fewer, and each has only one name.
  for (const from of ['radix', 'radix-react']) {
    await put('dist/' + from + '-icons.js', `// Drawings of @radix-ui/react-icons ${radix.version}, under the MIT license. See LICENSE-radix.txt.\nimport { icon } from './${from}.js'\n${ofRadix.map(([name, parts]) => `export const ${name} = /* @__PURE__ */ icon(${JSON.stringify(parts).slice(1, -1)})\n`).join('')}`)
    await put('types/' + from + '-icons.d.ts', `import type { RadixIcon } from '../src/${from}.js'\nexport type { IconProps } from '../src/${from}.js'\n${ofRadix.map(([name]) => `export declare const ${name}: RadixIcon\n`).join('')}`)
  }

  const sets = await packSets(put)
  await put('README.md', `# @tessurix/icons

The drawings of five sets as components of Tessurix and of React, with the names of the original packages. A page takes only the icons that it uses.

| Set | Drawings | Tessurix | React |
|---|---|---|---|
| [Lucide](https://lucide.dev/icons) | ${list.length} | \`@tessurix/icons\` | \`@tessurix/icons/react\` |
| [Radix](https://www.radix-ui.com/icons) | ${ofRadix.length} | \`@tessurix/icons/radix\` | \`@tessurix/icons/react/radix\` |
| [Heroicons](https://heroicons.com) | ${sets.heroicons} | \`@tessurix/icons/heroicons/24/outline\` | \`@tessurix/icons/react/heroicons/24/outline\` |
| [Tabler](https://tabler.io/icons) | ${sets.tabler} | \`@tessurix/icons/tabler\` | \`@tessurix/icons/react/tabler\` |
| [Phosphor](https://phosphoricons.com) | ${sets.phosphor}, in 6 weights | \`@tessurix/icons/phosphor\` | \`@tessurix/icons/react/phosphor\` |

\`\`\`tsx
import { House } from '@tessurix/icons'
\`\`\`

[Guia](https://github.com/dclaumanndeveloper/tessurix/blob/main/ICONES.md) · Code: Apache-2.0 · Drawings: ISC and MIT, see the LICENSE files
`)

  // An icon chosen by its name in the browser: the page asks for the part that has it.
  const groups = groupsOf(list)
  for (const [at, group] of groups.entries()) await put(`dist/parts/${at}.js`, `${origin}export default {\n${group.map(({ name, drawing }) => `${JSON.stringify(name)}:${drawing}`).join(',\n')}\n}\n`)
  const places = groups.map((group) => group.flatMap(({ name, files = [] }) => [name, ...files.map((file) => file + '=' + name)]).join(' '))
  await put('dist/dynamic.js', `import { dynamicIcons } from './react-dynamic.js'
export const { DynamicIcon, iconNames, dynamicIconImports } = /* @__PURE__ */ dynamicIcons(${JSON.stringify(places, null, 1)}, [
${groups.map((_, at) => `  () => import('./parts/${at}.js'),\n`).join('')}])
export default dynamicIconImports
`)
  await put('types/dynamic.d.ts', `import type { ForwardRefExoticComponent, RefAttributes } from 'react'
import type { LucideIcon } from '../src/react.js'
import type { DynamicIconProps as Props } from '../src/react-dynamic.js'
export type IconName = ${list.flatMap(({ name, files = [] }) => [name, ...files]).map((name) => JSON.stringify(name)).join(' | ')}
export interface DynamicIconProps extends Omit<Props, 'name'> { name: IconName }
export declare const DynamicIcon: ForwardRefExoticComponent<DynamicIconProps & RefAttributes<SVGSVGElement>>
export declare const iconNames: IconName[]
export declare const dynamicIconImports: Record<IconName, () => Promise<{ default: LucideIcon }>>
export default dynamicIconImports
`)
  return {
    description: `Tessurix · icons · ${list.length} drawings of Lucide and the ones of Radix, Heroicons, Tabler and Phosphor, for Tessurix and React`,
    license: 'Apache-2.0 AND ISC AND MIT',
    sideEffects: false,
    peerDependencies: { '@tessurix/runtime': runtime, react: '^19.0.0' },
    peerDependenciesMeta: { react: { optional: true } },
    exports: {
      '.': { types: './types/index.d.ts', default: './dist/index.js' },
      './react': { types: './types/react-index.d.ts', default: './dist/react-index.js' },
      './radix': { types: './types/radix-icons.d.ts', default: './dist/radix-icons.js' },
      './react/radix': { types: './types/radix-react-icons.d.ts', default: './dist/radix-react-icons.js' },
      './react/dynamic': { types: './types/dynamic.d.ts', default: './dist/dynamic.js' },
      ...sets.exports,
    },
  }
}
