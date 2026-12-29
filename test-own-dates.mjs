// The math and the words of dates, in place of date-fns and Day.js, and the conversion to them.
import assert from 'node:assert/strict'
import { access, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { ownPackages, sharedPackages } from './tools/next-own.mjs'
import { installedApp, launchBrowser } from './tools/installed-app.mjs'

// The values below came from date-fns 4.4 and Day.js 1.11. Each time zone has its own process.
const checks = {
  date: `
  const d = await import('./dist/date.js')
  const { ptBR, de, ru, ja, faIR } = await import('./dist/date-locale.js')
  const day = new Date(2026, 0, 31, 9, 5, 7, 45)
  equal([
    d.format(day, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR }), d.format(day, 'PPPp', { locale: ptBR }), d.format(day, "yyyy-MM-dd'T'HH:mm:ss.SSS"), d.format(day, 'do MMM yy, h:mm aaa'),
    d.format(day, 'PP', { locale: de }), d.format(day, 'd MMMM', { locale: ru }), d.format(day, 'PPPP', { locale: ja }), d.format(day, 'II RRRR w'),
  ], ['sábado, 31 de janeiro de 2026', '31 de janeiro de 2026 às 09:05', '2026-01-31T09:05:07.045', '31st Jan 26, 9:05 am', '31. Jan. 2026', '31 января', '2026年1月31日土曜日', '05 2026 5'])
  // The last day of the month stays the last one, and the day that the clock changes has its hours.
  equal([d.addMonths(day, 1), d.subMonths(day, 2), d.addYears(new Date(2024, 1, 29), 1), d.addDays(new Date(2018, 10, 3, 12), 1)].map((at) => d.format(at, 'yyyy-MM-dd HH')), ['2026-02-28 09', '2025-11-30 09', '2025-02-28 00', '2018-11-04 12'])
  equal([d.differenceInDays(new Date(2018, 10, 5), new Date(2018, 10, 3)), d.differenceInCalendarDays(new Date(2026, 1, 1), day), d.differenceInMonths(new Date(2026, 1, 28), day), d.differenceInBusinessDays(new Date(2026, 1, 9), day)], [2, 1, 1, 5])
  equal([d.startOfWeek(day, { locale: ptBR }), d.startOfWeek(day, { weekStartsOn: 1 }), d.endOfMonth(day), d.startOfQuarter(day), d.startOfISOWeekYear(day)].map((at) => d.format(at, 'yyyy-MM-dd HH:mm')), ['2026-01-25 00:00', '2026-01-26 00:00', '2026-01-31 23:59', '2026-01-01 00:00', '2025-12-29 00:00'])
  equal(d.eachWeekOfInterval({ start: day, end: new Date(2026, 1, 14, 10) }).map((at) => d.format(at, 'dd/MM')), ['25/01', '01/02', '08/02'])
  equal([d.formatDistance(d.subDays(day, 3), day, { addSuffix: true, locale: ptBR }), d.formatDistanceStrict(day, d.addHours(day, 30), { unit: 'hour' }), d.formatRelative(d.subDays(day, 1), day, { locale: ptBR }), d.formatDuration({ years: 1, days: 2 }, { locale: ptBR })], ['há 3 dias', '30 hours', 'ontem às 09:05', '1 ano 2 dias'])
  equal([d.parse('31/01/2026 09:05', 'dd/MM/yyyy HH:mm', day), d.parse('31 de janeiro de 2026', 'PPP', day, { locale: ptBR }), d.parseISO('2026-W05-6'), d.parseISO('2026-01-31')].map((at) => d.format(at, 'yyyy-MM-dd HH:mm')), ['2026-01-31 09:05', '2026-01-31 00:00', '2026-01-31 00:00', '2026-01-31 00:00'])
  equal([d.isValid(d.parse('31/02/2026', 'dd/MM/yyyy', day)), d.isMatch('2026', 'yyyy'), +d.parseISO('2026-01-31T09:00:00-03:00'), d.isWithinInterval(day, { start: d.subDays(day, 1), end: day })], [false, true, Date.UTC(2026, 0, 31, 12), true])
  throws(() => d.format(new Date(Number.NaN), 'yyyy'), RangeError)
  throws(() => d.format(day, 'n'), RangeError)
  equal(typeof faIR.localize.month(0), 'string')`,
  dayjs: `
  const names = { plugin: await readdir('dist/dayjs/plugin'), locale: await readdir('dist/dayjs/locale') }
  const { default: dayjs } = await import('./dist/dayjs/index.js')
  equal([dayjs('2026-01-31').add(1, 'month').format('YYYY-MM-DD'), dayjs('2026-01-31').endOf('year').format(), dayjs('2026-02-30').isValid(), dayjs('x').format(), dayjs('2026-01-31').diff('2025-12-01', 'month', true) > 1.9, dayjs(null).isValid()], ['2026-02-28', dayjs(new Date(2026, 11, 31, 23, 59, 59)).format(), true, 'Invalid Date', true, false])
  const plugin = {}
  for (const file of names.plugin) plugin[file.slice(0, -3)] = (await import('./dist/dayjs/plugin/' + file)).default
  // The one that changes the date itself is for the end.
  for (const [name, one] of Object.entries(plugin)) if (name !== 'badMutable' && name !== 'devHelper') dayjs.extend(one)
  for (const file of names.locale) (await import('./dist/dayjs/locale/' + file)).default
  equal([names.plugin.length, Object.keys(dayjs.Ls).length, dayjs.locale()], [37, 143, 'en'])
  const at = dayjs('2026-01-31T09:05:07')
  const now = at.subtract(3, 'day')
  equal([at.locale('pt-br').format('LLLL'), now.locale('pt-br').from(at), at.locale('ru').format('D MMMM'), at.locale('ru').format('MMMM'), at.add(5, 'minute').locale('ru').from(at), now.locale('pl').from(at), at.add(7, 'day').locale('fi').from(at), at.locale('ar').format('D/M'), at.locale('fr').format('Do')],
    ['sábado, 31 de janeiro de 2026 às 09:05', 'há 3 dias', '31 января', 'январь', 'через 5 минут', '3 dni temu', 'seitsemän päivän päästä', '٣١/١', '31'])
  equal([at.week(), at.isoWeek(), at.quarter(), at.dayOfYear(), at.isoWeekday(), at.weekday(), at.isLeapYear(), at.isBetween('2026-01-31', '2026-02-01', 'day', '[)'), at.format('Q Do WW X')], [5, 5, 1, 31, 6, 6, false, true, '1 31st 05 ' + at.unix()])
  equal([dayjs('31/01/2026 09:05', 'DD/MM/YYYY HH:mm', true).isSame(at, 'minute'), dayjs('31/02/2026', 'DD/MM/YYYY', true).isValid(), dayjs('31 janeiro 2026', 'D MMMM YYYY', 'pt-br').format('L')], [true, false, '31/01/2026'])
  equal([dayjs.utc('2026-07-01T12:00:00').tz('America/New_York').format('HH:mm Z z'), dayjs.tz('2026-07-01 12:00', 'Asia/Kolkata').toISOString(), dayjs('2026-07-01T12:00:00Z').utcOffset(-3).format()], ['08:00 -04:00 EDT', '2026-07-01T06:30:00.000Z', '2026-07-01T09:00:00-03:00'])
  // The clock moves between two readings, and 90 minutes stay 2 hours.
  const clock = Date
  let read = clock.now()
  globalThis.Date = class extends clock { constructor(...given) { given.length ? super(...given) : super(read++) } }
  equal(dayjs.duration(90, 'm').locale('pt-br').humanize(true), 'em 2 horas')
  globalThis.Date = clock
  equal([dayjs.duration({ hours: 26, minutes: 5 }).format('HH:mm'), dayjs.duration(90, 'm').locale('pt-br').humanize(true), dayjs.duration('P1DT2H').asHours(), dayjs({ year: 2026, month: 1 }).format('YYYY-MM-DD'), dayjs([2026, 1, 3]).format('YYYY-MM-DD'), dayjs.max(at, now) === at], ['26:05', 'em 2 horas', 26, '2026-02-01', '2026-02-03', true])
  // In the original, the time zone of the date changes the number of its week.
  equal(dayjs('2024-05-26T21:10:00Z').tz('Asia/Tokyo').isoWeek(), 22)
  dayjs.extend(plugin.badMutable)
  const same = dayjs('2026-01-31')
  same.add(1, 'day')
  equal(same.format('YYYY-MM-DD'), '2026-02-01')`,
}
for (const TZ of ['UTC', 'America/Sao_Paulo', 'Asia/Kolkata', 'Australia/Lord_Howe'])
  for (const [name, code] of Object.entries(checks)) {
    const said = spawnSync(process.execPath, ['--input-type=module', '-e', `import { deepEqual as equal, throws } from 'node:assert/strict'\nimport { readdir } from 'node:fs/promises'\n${code}`], { env: { ...process.env, TZ }, encoding: 'utf8' })
    assert.equal(said.status, 0, `${name} in ${TZ}\n${said.stderr}`)
  }

{
  const files = new Map([
    ['a.tsx', "import { format, type Locale } from 'date-fns'\nimport { ptBR } from 'date-fns/locale'\nimport { faIR } from 'date-fns/locale/fa-IR'\nimport { addDays } from 'date-fns/addDays'"],
    ['b.ts', "import dayjs, { type Dayjs } from 'dayjs'\nimport utc from 'dayjs/plugin/utc.js'\nimport 'dayjs/locale/pt-br'\nconst fr = () => import('dayjs/locale/fr')\ndeclare module 'dayjs' { interface Dayjs { x(): 1 } }"],
    ['c.ts', "import * as dayjs from 'dayjs'"],
  ])
  assert.deepEqual([...ownPackages(files)].sort(), ['date-fns', 'dayjs'])
  assert.deepEqual([...files.values()], [
    "import { format } from '@tessurix/runtime/date'\nimport type { Locale } from '@tessurix/runtime/date'\nimport { ptBR } from '@tessurix/runtime/date-locale'\nimport { faIR } from '@tessurix/runtime/date-locale'\nimport { addDays } from '@tessurix/runtime/date'",
    "import dayjs from '@tessurix/runtime/dayjs'\nimport type { Dayjs } from '@tessurix/runtime/dayjs'\nimport utc from '@tessurix/runtime/dayjs/plugin/utc'\nimport '@tessurix/runtime/dayjs/locale/pt-br'\nconst fr = () => import('@tessurix/runtime/dayjs/locale/fr')\ndeclare module '@tessurix/runtime/dayjs' { interface Dayjs { x(): 1 } }",
    "import dayjs from '@tessurix/runtime/dayjs'",
  ])
  // A language that is not here, or that comes from a variable, keeps the package.
  for (const text of ["import { kn } from 'date-fns/locale'", "import { add } from 'date-fns/fp'", "import dayjs from 'dayjs'\nimport(`dayjs/locale/$" + '{name}.js`)']) {
    const left = new Map([['a.ts', text]])
    assert.deepEqual([[...ownPackages(left)], left.get('a.ts')], [[], text])
  }
  assert.deepEqual([...sharedPackages('.', { 'date-fns': '^2.30.0', dayjs: '^1.11.0' })], ['date-fns'])
}

const { app, root, cli, build, serve, remove } = await installedApp('datas-proprias', { '@tessurix/react': '', react: '^19', 'react-dom': '^19', '@types/react': '^19', '@types/react-dom': '^19' })
const project = {
  'tsconfig.json': JSON.stringify({ compilerOptions: { jsx: 'preserve', paths: { '@/*': ['./*'] } } }),
  'package.json': JSON.stringify({ name: 'agenda', scripts: { dev: 'next dev', build: 'next build' }, dependencies: { next: '16.5.3', react: '^19', 'react-dom': '^19', 'date-fns': '^4', dayjs: '^1' } }),
  'app/layout.tsx': 'export const metadata = { title: "Agenda" }\nexport default function Root({ children }: { children: React.ReactNode }) { return <html lang="pt-BR"><body>{children}</body></html> }',
  'app/page.tsx': `import { addDays, format, parseISO, type Locale } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Prazo } from "@/components/prazo"
const lingua: Locale = ptBR
export default function Home() { return <main><h1>{format(addDays(parseISO("2026-01-31"), 1), "PPPP", { locale: lingua })}</h1><Prazo dia="2026-02-10T12:00:00Z" /></main> }`,
  'lib/dia.ts': `import dayjs, { type Dayjs } from "dayjs"
import relativeTime from "dayjs/plugin/relativeTime"
import timezone from "dayjs/plugin/timezone"
import utc from "dayjs/plugin/utc"
import "dayjs/locale/pt-br"
dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.extend(relativeTime)
dayjs.locale("pt-br")
export const emTokyo = (dia: string): Dayjs => dayjs(dia).tz("Asia/Tokyo")
export const falta = (dia: string) => dayjs(dia).from("2026-02-01T12:00:00Z")`,
  'components/prazo.tsx': `"use client"
import { useState } from "react"
import { emTokyo, falta } from "@/lib/dia"
export function Prazo({ dia }: { dia: string }) {
  const [mais, soma] = useState(0)
  return <p><button onClick={() => soma(mais + 1)}>Adiar</button><output>{emTokyo(dia).add(mais, "day").format("DD [de] MMMM, HH:mm")} | {falta(dia)}</output></p>
}`,
}
const old = join(root, 'antigo')
for (const [path, text] of Object.entries(project)) {
  await mkdir(dirname(join(old, path)), { recursive: true })
  await writeFile(join(old, path), text)
}
for (const path of await readdir(join(app, 'src'))) if (path !== 'tessurix.d.ts') await rm(join(app, 'src', path), { recursive: true })
const said = spawnSync(process.execPath, [cli, 'migrate-next', old, '--write', app, '--force'], { cwd: app, encoding: 'utf8' })
assert.equal(said.status, 0, said.stdout + said.stderr)
const { dependencies } = JSON.parse(await readFile(join(app, 'package.json'), 'utf8'))
assert.deepEqual([dependencies['date-fns'], dependencies.dayjs], [undefined, undefined])
const made = build()
assert.equal(made.status, 0, made.stdout + made.stderr)
const browser = await launchBrowser()
try {
  await serve('start', async (address) => {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()))
    await page.goto(address)
    assert.equal(await page.textContent('h1'), 'domingo, 1 de fevereiro de 2026')
    assert.equal(await page.textContent('output'), '10 de fevereiro, 21:00 | em 9 dias')
    await page.getByRole('button', { name: 'Adiar' }).click()
    await page.waitForFunction(() => document.querySelector('output').textContent === '11 de fevereiro, 21:00 | em 9 dias')
    assert.deepEqual(errors, [])
  })
} finally {
  await browser.close()
  await remove()
}
await assert.rejects(access(app))
console.log('The dates, their languages and their plugins passed')
