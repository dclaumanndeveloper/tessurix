import { h, uiComponent,mount,type Child } from '../runtime.js'
export type CalendarProps = {
  label: string
  value: string
  modifiers?:Record<string,(iso:string)=>boolean>
 modifierClasses?:Record<string,string>
 renderDay?:(day:{iso:string;day:number;selected:boolean;disabled:boolean;modifiers:string[]})=>Child
 name?: string
  locale?: string
  min?: string
  max?: string
  disabledDates?: string[]
  mode?: 'single' | 'range' | 'multiple'
  endValue?: string
  selected?: string[]
  numberOfMonths?: number
  weekStartsOn?: number
  onSelect?: (iso: string) => void
  onSelectionChange?: (dates: string[]) => void
  onMonthChange?: (month: string) => void
}
const iso = (d: Date) => d.toISOString().slice(0, 10)
function parse(s: string) {
  const d = new Date(s + 'T00:00:00Z')
  if (!/^\d{4}-\d\d-\d\d$/.test(s) || !Number.isFinite(d.getTime()) || iso(d) !== s)
    throw Error('Expected YYYY-MM-DD')
  return d
}
function shift(date: Date, n: number) {
  const d = new Date(date)
  d.setUTCDate(d.getUTCDate() + n)
  return d
}
function move(date: Date, n: number) {
  const start = shift(date, 1 - date.getUTCDate())
  start.setUTCMonth(start.getUTCMonth() + n)
  const candidate = shift(start, date.getUTCDate() - 1)
  if (candidate.getUTCMonth() === start.getUTCMonth()) return candidate
  start.setUTCMonth(start.getUTCMonth() + 1)
  return shift(start, -1)
}
function renderCalendar({
  label,modifiers={},modifierClasses={},renderDay,
  value,
  name,
  locale = 'pt-BR',
  min,
  max,
  disabledDates = [],
  mode = 'single',
  endValue,
  selected,
  numberOfMonths = 1,
  weekStartsOn = 0,
  onSelect,
  onSelectionChange,
  onMonthChange,
}: CalendarProps) {
  if (
    !Number.isInteger(numberOfMonths) ||
    numberOfMonths < 1 ||
    numberOfMonths > 12 ||
    !Number.isInteger(weekStartsOn) ||
    weekStartsOn < 0 ||
    weekStartsOn > 6
  )
    throw Error('Invalid calendar layout')
  const initial = selected ?? (endValue ? [value, endValue] : [value])
  for (const s of [...initial, ...disabledDates, min, max]) if (s) parse(s)
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options })
  const full = format({ dateStyle: 'full' }),
    month = format({ month: 'long', year: 'numeric' }),
    weekday = format({ weekday: 'narrow' })
 const blocked=(s:string)=>!!(disabledDates.includes(s)||(min&&s<min)||(max&&s>max))
 function grid(start:Date,active:Date,dates:string[]){
 return <div class="tx-months">{Array.from({length:numberOfMonths},(_,m)=>{
 const first=move(start,m)
 const buttons:Child[]=[]
 for(let d=first;d.getUTCMonth()===first.getUTCMonth();d=shift(d,1)){
 const s=iso(d),day=d.getUTCDate(),between=mode==='range'&&dates.length===2&&s>dates[0]!&&s<dates[1]!
 const selected=dates.includes(s)||between,disabled=blocked(s)
 const flags=Object.keys(modifiers).filter(k=>modifiers[k]!(s))
 buttons.push(<button type="button" data-date={s} class={['tx-day',...flags.map(k=>modifierClasses[k])].filter(Boolean).join(' ')}
 data-modifiers={flags.join(' ')} tabindex={s===iso(active)?0:-1} aria-label={full.format(d)} aria-pressed={selected}
 aria-disabled={disabled||undefined} data-between={between?'':undefined}>{renderDay?renderDay({iso:s,day,selected,disabled,modifiers:flags}):day}</button>)
 }
 return <div><strong>{month.format(first)}</strong><div class="tx-week">
 {Array.from({length:7},(_,i)=><span aria-hidden="true">{weekday.format(new Date(Date.UTC(2023,0,1+(weekStartsOn+i)%7)))}</span>)}
 {Array.from({length:(first.getUTCDay()-weekStartsOn+7)%7},()=><span/>)}
 {buttons}</div></div>
 })}</div>
 }
 function setup(root: HTMLElement) {
 let release=()=>{}
    let active = parse(value),
      start = shift(active, 1 - active.getUTCDate())
    let dates = [...new Set(initial)].sort()
    const months = root.querySelector<HTMLElement>('[data-months]')!
    const fields = root.querySelector<HTMLElement>('[data-values]')!
    const status = root.querySelector('output')!
    function draw(focus = false) {
      const before = iso(start)
      if (active < start) start = shift(active, 1 - active.getUTCDate())
      if (active >= move(start, numberOfMonths))
        start = move(shift(active, 1 - active.getUTCDate()), 1 - numberOfMonths)
      if (before !== iso(start)) onMonthChange?.(iso(start))
      release=mount(months,()=>grid(start,active,dates))
      fields.replaceChildren(
        ...dates.map((s, i) => {
          const input = document.createElement('input')
          input.type = 'hidden'
          input.value = s
          if (name) input.name = mode === 'range' && i ? name + 'End' : name
          return input
        }),
      )
      status.textContent =
        month.format(start) +
        (dates.length ? ' · ' + dates.map((s) => full.format(parse(s))).join(' — ') : '')
      if (focus) months.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
    }
    function click(event: MouseEvent) {
      const button = (event.target as HTMLElement).closest('button')
      if (!button || button.getAttribute('aria-disabled') === 'true') return
      if (button.dataset.move) {
        const n = Number(button.dataset.move)
        active = move(active, n)
        start = move(start, n)
        draw()
        onMonthChange?.(iso(start))
        return
      }
      const s = button.dataset.date
      if (!s) return
      active = parse(s)
      if (mode === 'range') {
        const range = dates.length === 1 ? [dates[0]!, s].sort() : [s]
        if (range.length === 2 && disabledDates.some((d) => d > range[0]! && d < range[1]!)) {
          status.textContent = 'Intervalo com data indisponível'
          return
        }
        dates = range
      } else if (mode === 'multiple')
        dates = dates.includes(s) ? dates.filter((d) => d !== s) : [...dates, s].sort()
      else dates = [s]
      draw(true)
      onSelect?.(s)
      onSelectionChange?.([...dates])
    }
    function key(e: KeyboardEvent) {
      const offset = (active.getUTCDay() - weekStartsOn + 7) % 7
      const dir = getComputedStyle(root).direction === 'rtl' ? -1 : 1
      const delta: Record<string, number> = {
        ArrowLeft: -dir,
        ArrowRight: dir,
        ArrowUp: -7,
        ArrowDown: 7,
        Home: -offset,
        End: 6 - offset,
      }
      if (e.key === 'PageUp' || e.key === 'PageDown')
        active = move(active, (e.shiftKey ? 12 : 1) * (e.key === 'PageUp' ? -1 : 1))
      else if (Object.hasOwn(delta, e.key)) active = shift(active, delta[e.key]!)
      else return
      e.preventDefault()
      draw(true)
    }
    root.addEventListener('click', click)
    months.addEventListener('keydown', key)
    return () => {
      release()
      root.removeEventListener('click', click)
      months.removeEventListener('keydown', key)
    }
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: calendar widget container, not a form fieldset
    <div role="group" aria-label={label} class="tx-stack" ref={setup}>
      <div class="tx-row justify-between">
        <button type="button" class="tx-btn ghost" data-move="-1" aria-label="Mês anterior">
          ‹
        </button>
        <button type="button" class="tx-btn ghost" data-move="1" aria-label="Mês seguinte">
          ›
        </button>
      </div>
      <div data-months="">{grid(shift(parse(value),1-parse(value).getUTCDate()),parse(value),initial)}</div>
      <output class="text-sm">{value}</output>
      <div data-values="">
        {initial.map((s, i) => (
          <input type="hidden" name={mode === 'range' && i && name ? name + 'End' : name} value={s} />
        ))}
      </div>
    </div>
  )
}
export const Calendar = uiComponent('calendar', renderCalendar)
