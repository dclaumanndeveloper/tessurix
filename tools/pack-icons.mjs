// The files of @tessurix/icons, made from src/icons/lucide.json and src/icons/radix.json. The build of a site takes only the icons that it uses.
import { readFile } from 'node:fs/promises'

const each = 64
/** put(path, text) writes a file of the package. Gives the fields of its package.json. */
export async function packIcons(put, runtime) {
  const { version, icons } = JSON.parse(await readFile('src/icons/lucide.json', 'utf8'))
  const list = Object.entries(icons).map(([name, icon]) => ({ ...icon, name, main: icon.names[0], drawing: JSON.stringify([[name, ...icon.classes].join(' '), ...icon.node]) }))
  const own = (text) => text.replaceAll('../runtime.js', '@tessurix/runtime')
  const radix = JSON.parse(await readFile('src/icons/radix.json', 'utf8'))
  const ofRadix = Object.entries(radix.icons)
  for (const slug of ['draw', 'icon', 'react', 'react-dynamic', 'radix', 'radix-react']) {
    await put('src/' + slug + '.ts', own(await readFile('src/icons/' + slug + '.ts', 'utf8')))
    await put('dist/' + slug + '.js', own(await readFile('dist/icons/' + slug + '.js', 'utf8')))
  }
  await put('LICENSE-lucide.txt', await readFile('src/icons/LICENSE-lucide.txt'))
  await put('LICENSE-radix.txt', await readFile('src/icons/LICENSE-radix.txt'))
  await put('README.md', `# @tessurix/icons

The ${list.length} drawings of [Lucide](https://lucide.dev/icons) ${version} as components of Tessurix and of React, with the names of \`lucide-react\`. A page takes only the icons that it uses. The ${ofRadix.length} of [Radix](https://www.radix-ui.com/icons) are here too, with the names of \`@radix-ui/react-icons\`.

\`\`\`tsx
import { House } from '@tessurix/icons'
import { House } from '@tessurix/icons/react'
import { DynamicIcon } from '@tessurix/icons/react/dynamic'
import { HomeIcon } from '@tessurix/icons/radix'
import { HomeIcon } from '@tessurix/icons/react/radix'
\`\`\`

[Guia](https://github.com/dclaumanndeveloper/tessurix/blob/main/ICONES.md) · Code: Apache-2.0 · Drawings: ISC and MIT, see LICENSE-lucide.txt and LICENSE-radix.txt
`)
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

  // An icon chosen by its name in the browser: the page asks for the part that has it.
  const groups = []
  for (let n = 0; n < list.length; n += each) groups.push(list.slice(n, n + each))
  for (const [at, group] of groups.entries()) await put(`dist/parts/${at}.js`, `${origin}export default {\n${group.map(({ name, drawing }) => `${JSON.stringify(name)}:${drawing}`).join(',\n')}\n}\n`)
  const names = groups.map((group) => group.flatMap(({ name, files = [] }) => [name, ...files.map((file) => file + '=' + name)]).join(' '))
  await put('dist/dynamic.js', `import { dynamicIcons } from './react-dynamic.js'
export const { DynamicIcon, iconNames, dynamicIconImports } = /* @__PURE__ */ dynamicIcons(${JSON.stringify(names, null, 1)}, [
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
    description: `Tessurix · icons · ${list.length} drawings of lucide ${version} and ${ofRadix.length} of Radix, for Tessurix and React`,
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
    },
  }
}
