import { uiComponent } from '../runtime.js'
import { h, type Child } from '../runtime.js'
type Option =
  | string
  | {
      label: string
      value: string
      disabled?: boolean
      group?: string
      keywords?: string[]
      shortcut?: string
    }
export type ComboboxProps = {
  renderOption?: (label: string, value: string) => Child
  id: string
  label: string
  options: Option[]
  onSelect: (value: string) => void
  name?: string
  placeholder?: string
  disabled?: boolean
  multiple?: boolean
  selected?: string[]
  onValuesChange?: (values: string[]) => void
  emptyMessage?: string
  resetOnSelect?: boolean
}
function renderCombobox({
  renderOption,
  id,
  label,
  options,
  onSelect,
  name,
  placeholder,
  disabled,
  multiple = false,
  selected = [],
  resetOnSelect = false,
  onValuesChange,
  emptyMessage = 'Nenhum resultado',
}: ComboboxProps) {
  const entries = options.map((opt) =>
    typeof opt === 'string' ? ({ label: opt, value: opt } as Exclude<Option, string>) : opt,
  )
  const chosen = new Set(selected)
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
  const title = (v: string) => entries.find((o) => o.value === v)?.label ?? v
  function setup(el: HTMLElement) {
    const input = el.querySelector<HTMLInputElement>('input[role=combobox]')!
    const list = el.querySelector<HTMLElement>('[role=listbox]')!
    const status = el.querySelector('output')!
    const chips = el.querySelector<HTMLElement>('[data-chips]')!
    const nodes = Array.from(list.querySelectorAll<HTMLElement>('[role=option]'))
    let current: HTMLElement | undefined
    let available: HTMLElement[] = []
    function renderSelection() {
      chips.replaceChildren()
      chosen.forEach((value) => {
        if (name) {
          const hidden = document.createElement('input')
          hidden.type = 'hidden'
          hidden.name = name
          hidden.value = value
          chips.append(hidden)
        }
        if (!multiple) return
        const remove = document.createElement('button')
        remove.type = 'button'
        remove.className = 'tx-btn outline'
        remove.disabled = !!disabled
        remove.textContent = title(value) + ' ×'
        remove.setAttribute('aria-label', 'Remover ' + title(value))
        remove.onclick = () => {
          chosen.delete(value)
          renderSelection()
          input.focus()
          onValuesChange?.([...chosen])
        }
        chips.append(remove)
      })
      nodes.forEach((node, i) =>
        node.setAttribute('aria-selected', String(chosen.has(entries[i]!.value))),
      )
    }
    function activate(node?: HTMLElement) {
      current?.removeAttribute('data-highlighted')
      current = node
      if (!node) {
        input.removeAttribute('aria-activedescendant')
        return
      }
      input.setAttribute('aria-activedescendant', node.id)
      node.dataset.highlighted = 'true'
    }
    function close() {
      list.hidden = true
      input.setAttribute('aria-expanded', 'false')
      activate()
      status.textContent = ''
    }
    function filter(query = '') {
      const search = normalize(query)
      available = nodes.filter((node, i) => {
        const o = entries[i]!
        node.hidden = !normalize([o.label, o.value, ...(o.keywords ?? [])].join(' ')).includes(search)
        return !node.hidden && !o.disabled
      })
      list.querySelectorAll<HTMLElement>('[data-group-title]').forEach((group) => {
        group.hidden = !nodes.some((n, i) => !n.hidden && entries[i]!.group === group.dataset.groupTitle)
      })
      list.hidden = false
      input.setAttribute('aria-expanded', 'true')
      activate(available[0])
      status.textContent = available.length ? available.length + ' opções' : emptyMessage
    }
    function pick(node: HTMLElement) {
      if (!available.includes(node)) return
      const item = entries[Number(node.dataset.index)]!
      if (!multiple) chosen.clear()
      if (chosen.has(item.value)) chosen.delete(item.value)
      else chosen.add(item.value)
      input.value = resetOnSelect || multiple ? '' : item.label
      renderSelection()
      if (multiple) filter()
      else close()
      onSelect(item.value)
      onValuesChange?.([...chosen])
    }
    const open = () => {
      if (list.hidden) filter()
    }
    const change = () => {
      if (!multiple && chosen.size) {
        chosen.clear()
        renderSelection()
        onValuesChange?.([])
      }
      filter(input.value)
    }
    function key(e: KeyboardEvent) {
      if (e.isComposing) return
      if (e.key === 'Escape') {
        if (!list.hidden) e.preventDefault()
        close()
        return
      }
      if (e.key === 'Enter' && !list.hidden) {
        e.preventDefault()
        if (current) pick(current)
        return
      }
      if (e.key === 'Backspace' && multiple && !input.value) {
        const last = [...chosen].at(-1)
        if (last !== undefined) {
          chosen.delete(last)
          renderSelection()
          onValuesChange?.([...chosen])
        }
        return
      }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
      if (list.hidden && ['Home', 'End'].includes(e.key)) return
      e.preventDefault()
      if (list.hidden) {
        open()
        return
      }
      if (!available.length) return
      const index = current ? available.indexOf(current) : 0
      activate(
        available[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? available.length - 1
              : (index + (e.key === 'ArrowUp' ? -1 : 1) + available.length) % available.length
        ],
      )
      current?.scrollIntoView({ block: 'nearest' })
    }
    function click(event: MouseEvent) {
      const option = (event.target as HTMLElement).closest<HTMLElement>('[role=option]')
      if (option) pick(option)
    }
    const controller = new AbortController(),
      opts = { signal: controller.signal }
    input.addEventListener('input', change, opts)
    input.addEventListener('click', open, opts)
    input.addEventListener('focus', open, opts)
    input.addEventListener('blur', close, opts)
    input.addEventListener('keydown', key, opts)
    list.addEventListener('click', click, opts)
    renderSelection()
    return () => {
      controller.abort()
      chips.replaceChildren()
    }
  }
  return (
    <div class="tx-field" ref={setup}>
      <label for={id}>{label}</label>
      <div class="tx-row" data-chips="true" />
      <input
        type="text"
        id={id}
        role="combobox"
        class="tx-input"
        aria-expanded="false"
        aria-controls={id + '-list'}
        aria-autocomplete="list"
        placeholder={placeholder}
        autocomplete="off"
        disabled={disabled}
        value={!multiple && selected[0] ? title(selected[0]) : ''}
      />
      <div
        id={id + '-list'}
        role="listbox"
        aria-label={label}
        aria-multiselectable={multiple || undefined}
        class="tx-options"
        hidden
        onPointerDown={(e) => e.preventDefault()}
      >
        {entries.map((o, i) => [
          o.group && entries[i - 1]?.group !== o.group && (
            <div role="presentation" data-group-title={o.group}>
              {o.group}
            </div>
          ),
          // biome-ignore lint/a11y/useFocusableInteractive: managed via aria-activedescendant on combobox input
          <div
            data-index={i}
            id={id + '-' + i}
            role="option"
            aria-selected={chosen.has(o.value)}
            aria-disabled={o.disabled}
          >
            {renderOption ? renderOption(o.label, o.value) : o.label}
            {o.shortcut && <kbd>{o.shortcut}</kbd>}
          </div>,
        ])}
      </div>
      <output class="text-sm text-subtle" />
    </div>
  )
}

export const Combobox = uiComponent('combobox', renderCombobox)
