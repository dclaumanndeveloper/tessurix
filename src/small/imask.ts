// Masks for text fields: patterns, numbers, dates, lists and masks that change with what is written, with the names of the imask package.

// biome-ignore lint/suspicious/noExplicitAny: a mask takes values of any type, as in the package
type Any = any
// biome-ignore lint/complexity/noBannedTypes: the package also takes String objects
type Text = string | String
type Overwrite = boolean | 'shift' | undefined
type Eager = boolean | 'remove' | 'append' | undefined
type Autofix = boolean | 'pad' | undefined

export const DIRECTION = { NONE: 'NONE', LEFT: 'LEFT', FORCE_LEFT: 'FORCE_LEFT', RIGHT: 'RIGHT', FORCE_RIGHT: 'FORCE_RIGHT' } as const
export type Direction = (typeof DIRECTION)[keyof typeof DIRECTION]
export type Selection = { start: number; end: number }

export function forceDirection(direction: Direction): Direction {
  return direction === 'LEFT' ? 'FORCE_LEFT' : direction === 'RIGHT' ? 'FORCE_RIGHT' : direction
}

const isString = (value: unknown): value is string => typeof value === 'string' || value instanceof String
const isObject = (value: Any): value is Record<string, Any> => typeof value === 'object' && value != null && value.constructor?.name === 'Object'
const escapeRegExp = (text: string) => text.replace(/([.*+?^=!:${}()|[\]/\\])/g, '\\$1')

/** Whether `whole` has everything that is in `part`. */
function includes(whole: Any, part: Any): boolean {
  if (part === whole) return true
  const list = Array.isArray(part)
  if (list !== Array.isArray(whole)) return false
  if (list) return part.length === whole.length && part.every((item, index) => includes(item, whole[index]))
  if (part && whole && typeof part === 'object' && typeof whole === 'object') {
    if (part instanceof Date || whole instanceof Date) return part instanceof Date && whole instanceof Date && part.getTime() === whole.getTime()
    if (part instanceof RegExp || whole instanceof RegExp) return part instanceof RegExp && whole instanceof RegExp && String(part) === String(whole)
    const keys = Object.keys(part)
    return keys.every((key) => Object.hasOwn(whole, key)) && keys.every((key) => includes(whole[key], part[key]))
  }
  return typeof part === 'function' && typeof whole === 'function' && String(part) === String(whole)
}

export type ChangeDetailsOptions = Pick<ChangeDetails, 'inserted' | 'tailShift' | 'rawInserted' | 'skip'>
/** What one change did to the value. */
export class ChangeDetails {
  inserted = ''
  rawInserted = ''
  /** How far what comes after the change moved. */
  tailShift = 0
  /** The character may be left out and the next one tried. */
  skip = false

  static normalize(prep: string | [string, ChangeDetails]): [string, ChangeDetails] {
    return Array.isArray(prep) ? prep : [prep, new ChangeDetails()]
  }
  constructor(details?: Partial<ChangeDetailsOptions>) {
    if (details) Object.assign(this, details)
  }
  aggregate(details: ChangeDetails): this {
    this.inserted += details.inserted
    this.rawInserted += details.rawInserted
    this.tailShift += details.tailShift
    this.skip = this.skip || details.skip
    return this
  }
  get offset(): number {
    return this.tailShift + this.inserted.length
  }
  get consumed(): boolean {
    return Boolean(this.rawInserted) || this.skip
  }
  equals(details: ChangeDetails): boolean {
    return this.inserted === details.inserted && this.tailShift === details.tailShift && this.rawInserted === details.rawInserted && this.skip === details.skip
  }
}

export interface AppendTail {
  append(str: string, flags?: AppendFlags<Any>): ChangeDetails
  _appendPlaceholder(): ChangeDetails
}
/** What comes after the place of a change: it is taken out and written again. */
export interface TailDetails {
  from: number
  stop?: number | undefined
  state: Any
  toString(): string
  extend(value: string | TailDetails): void
  appendTo(masked: AppendTail): ChangeDetails
  unshift(beforePos?: number): string
  shift(): string
}

class TextTail implements TailDetails {
  value: string
  from: number
  declare stop?: number | undefined
  constructor(value = '', from = 0) {
    this.value = value
    this.from = from
    this.stop = undefined
  }
  toString() {
    return this.value
  }
  extend(tail: string | TailDetails) {
    this.value += String(tail)
  }
  appendTo(masked: AppendTail) {
    return masked.append(this.value, { tail: true }).aggregate(masked._appendPlaceholder())
  }
  get state() {
    return { value: this.value, from: this.from, stop: this.stop }
  }
  set state(state) {
    Object.assign(this, state)
  }
  unshift(beforePos?: number) {
    if (!this.value || (beforePos != null && this.from >= beforePos)) return ''
    const char = this.value[0] as string
    this.value = this.value.slice(1)
    return char
  }
  shift() {
    const char = this.value.at(-1) ?? ''
    this.value = this.value.slice(0, -1)
    return char
  }
}
const tailOf = (tail: Text | TailDetails): TailDetails => (isString(tail) ? new TextTail(String(tail)) : (tail as TailDetails))

export type ChunksTailState = Pick<ChunksTailDetails, 'from' | 'stop' | 'blockIndex'> & { chunks: TailDetails['state'][] }
/** The tail of a pattern: one piece for each block that has text. */
export class ChunksTailDetails implements TailDetails {
  chunks: TailDetails[]
  from: number
  declare stop?: number | undefined
  declare blockIndex?: number | undefined
  constructor(chunks: TailDetails[] = [], from = 0) {
    this.chunks = chunks
    this.from = from
  }
  toString(): string {
    return this.chunks.map(String).join('')
  }
  extend(value: Text | TailDetails): void {
    if (!String(value)) return
    const piece = tailOf(value)
    if (piece instanceof TextTail) {
      const last = this.chunks.at(-1)
      if (last && (last.stop === piece.stop || piece.stop == null) && piece.from === last.from + last.toString().length) last.extend(piece.toString())
      else this.chunks.push(piece)
    } else if (piece instanceof ChunksTailDetails) {
      // Pieces with no stop move up to this list, at their own place
      if (piece.stop == null)
        while (piece.chunks[0] && piece.chunks[0].stop == null) {
          const first = piece.chunks.shift() as TailDetails
          first.from += piece.from
          this.extend(first)
        }
      if (piece.toString()) {
        piece.stop = piece.blockIndex
        this.chunks.push(piece)
      }
    }
  }
  appendTo(masked: AppendTail | MaskedPattern<Any>): ChangeDetails {
    if (!(masked instanceof MaskedPattern)) return new TextTail(this.toString()).appendTo(masked)
    const details = new ChangeDetails()
    for (const piece of this.chunks) {
      const last = masked._mapPosToBlock(masked.displayValue.length)
      const { stop } = piece, nested = piece instanceof ChunksTailDetails
      let block: PatternBlock | undefined
      if (stop != null && (!last || last.index <= stop)) {
        if (nested || masked._stops.includes(stop)) details.aggregate(masked._appendPlaceholder(stop))
        if (nested) block = masked._blocks[stop]
      }
      if (block) {
        const put = block.appendTail(piece)
        details.aggregate(put)
        const rest = piece.toString().slice(put.rawInserted.length)
        if (rest) details.aggregate(masked.append(rest, { tail: true }))
      } else details.aggregate(masked.append(piece.toString(), { tail: true }))
    }
    return details
  }
  get state(): ChunksTailState {
    return { chunks: this.chunks.map((piece) => piece.state), from: this.from, stop: this.stop, blockIndex: this.blockIndex }
  }
  set state(state: ChunksTailState) {
    const { chunks, ...props } = state
    Object.assign(this, props)
    this.chunks = chunks.map((saved) => {
      const piece: TailDetails = 'chunks' in saved ? new ChunksTailDetails() : new TextTail()
      piece.state = saved
      return piece
    })
  }
  unshift(beforePos?: number): string {
    if (!this.chunks.length || (beforePos != null && this.from >= beforePos)) return ''
    const before = beforePos != null ? beforePos - this.from : beforePos
    for (let index = 0; index < this.chunks.length; ) {
      const piece = this.chunks[index] as TailDetails, char = piece.unshift(before)
      if (!piece.toString()) this.chunks.splice(index, 1)
      else if (char) index++
      else break
      if (char) return char
    }
    return ''
  }
  shift(): string {
    for (let index = this.chunks.length - 1; index >= 0; ) {
      const piece = this.chunks[index] as TailDetails, char = piece.shift()
      if (!piece.toString()) this.chunks.splice(index, 1)
      else if (char) index--
      else break
      if (char) return char
      // An empty last piece was taken out: the one before it is the last now
      index = Math.min(index, this.chunks.length - 1)
    }
    return ''
  }
}

export type MaskedState = { _value: string; _rawInputValue: string }
export type AppendFlags<State = MaskedState> = { input?: boolean; tail?: boolean; raw?: boolean; _beforeTailState?: State | undefined }
export type ExtractFlags = { raw?: boolean }
export type MaskedOptions<M extends Masked = Masked, Props extends keyof M = never> = Partial<Pick<M, 'mask' | 'parent' | 'prepare' | 'prepareChar' | 'validate' | 'commit' | 'format' | 'parse' | 'overwrite' | 'eager' | 'skipInvalid' | 'autofix' | Props>>

/** What all masks have in common. */
export abstract class Masked<Value = Any> {
  static DEFAULTS: Pick<MaskedOptions, 'skipInvalid'> = { skipInvalid: true }
  static EMPTY_VALUES: Any[] = [undefined, null, '']

  declare mask: unknown
  declare parent?: Masked
  /** Changes the text before the mask reads it. */
  declare prepare?: (chars: string, masked: Masked, flags: AppendFlags) => string | [string, ChangeDetails]
  /** Changes each character before the mask reads it. */
  declare prepareChar?: (chars: string, masked: Masked, flags: AppendFlags) => string | [string, ChangeDetails]
  declare validate?: (value: string, masked: Masked, flags: AppendFlags) => boolean
  /** Runs when the person leaves the field. */
  declare commit?: (value: string, masked: Masked) => void
  declare format?: (value: Value, masked: Masked) => string
  declare parse?: (str: string, masked: Masked) => Value
  abstract overwrite?: Overwrite
  abstract eager?: Eager
  abstract skipInvalid?: boolean | undefined
  abstract autofix?: Autofix
  declare _initialized: boolean
  declare _value: string
  declare _refreshing?: boolean
  declare _isolated?: boolean

  constructor(opts: MaskedOptions) {
    this._value = ''
    this._update({ ...Masked.DEFAULTS, ...opts })
    this._initialized = true
  }
  updateOptions(opts: Partial<MaskedOptions>): void {
    if (this.optionsIsChanged(opts)) this.withValueRefresh(() => this._update(opts))
  }
  _update(opts: Partial<MaskedOptions>): void {
    Object.assign(this, opts)
  }
  get state(): MaskedState {
    return { _value: this.value, _rawInputValue: this.rawInputValue }
  }
  set state(state: MaskedState) {
    this._value = state._value
  }
  reset(): void {
    this._value = ''
  }
  get value(): string {
    return this._value
  }
  set value(value: string) {
    this.resolve(value, { input: true })
  }
  resolve(value: string, flags: AppendFlags = { input: true }): void {
    this.reset()
    this.append(value, flags, '')
    this.doCommit()
  }
  /** The value with none of the characters that the mask adds. */
  get unmaskedValue(): string {
    return this.value
  }
  set unmaskedValue(value: string) {
    this.resolve(value, {})
  }
  get typedValue(): Value {
    return this.parse ? this.parse(this.value, this) : (this.unmaskedValue as Value)
  }
  set typedValue(value: Value) {
    if (this.format) this.value = this.format(value, this)
    else this.unmaskedValue = String(value)
  }
  /** What the person wrote, with the fixed characters that they typed. */
  get rawInputValue(): string {
    return this.extractInput(0, this.displayValue.length, { raw: true })
  }
  set rawInputValue(value: string) {
    this.resolve(value, { raw: true })
  }
  get displayValue(): string {
    return this.value
  }
  get isComplete(): boolean {
    return true
  }
  get isFilled(): boolean {
    return this.isComplete
  }
  /** The nearest place where the cursor may stay. */
  nearestInputPos(cursorPos: number, _direction?: Direction): number {
    return cursorPos
  }
  totalInputPositions(fromPos = 0, toPos = this.displayValue.length): number {
    return Math.min(this.displayValue.length, toPos - fromPos)
  }
  extractInput(fromPos = 0, toPos = this.displayValue.length, _flags?: ExtractFlags): string {
    return this.displayValue.slice(fromPos, toPos)
  }
  extractTail(fromPos = 0, toPos = this.displayValue.length): TailDetails {
    return new TextTail(this.extractInput(fromPos, toPos), fromPos)
  }
  appendTail(tail: Text | TailDetails): ChangeDetails {
    return tailOf(tail).appendTo(this)
  }
  _appendCharRaw(ch: string, _flags?: AppendFlags): ChangeDetails {
    if (!ch) return new ChangeDetails()
    this._value += ch
    return new ChangeDetails({ inserted: ch, rawInserted: ch })
  }
  _appendChar(char: string, flags: AppendFlags = {}, checkTail?: TailDetails): ChangeDetails {
    const start = this.state
    let [ch, details] = this.doPrepareChar(char, flags)
    if (ch) {
      details = details.aggregate(this._appendCharRaw(ch, flags))
      if (!details.rawInserted && this.autofix === 'pad') {
        // The character may fit after the empty places are filled
        const unfixed = this.state
        this.state = start
        const padded = this.pad(flags), own = this._appendCharRaw(ch, flags)
        padded.aggregate(own)
        if (own.rawInserted || padded.equals(details)) details = padded
        else this.state = unfixed
      }
    }
    if (details.inserted) {
      let savedTail: Any
      let fits = this.doValidate(flags) !== false
      if (fits && checkTail != null) {
        const beforeTail = this.state
        if (this.overwrite === true) {
          savedTail = checkTail.state
          for (let i = 0; i < details.rawInserted.length; i++) checkTail.unshift(this.displayValue.length - details.tailShift)
        }
        let put = this.appendTail(checkTail)
        fits = put.rawInserted.length === checkTail.toString().length
        if (!(fits && put.inserted) && this.overwrite === 'shift') {
          this.state = beforeTail
          savedTail = checkTail.state
          for (let i = 0; i < details.rawInserted.length; i++) checkTail.shift()
          put = this.appendTail(checkTail)
          fits = put.rawInserted.length === checkTail.toString().length
        }
        if (fits && put.inserted) this.state = beforeTail
      }
      if (!fits) {
        details = new ChangeDetails()
        this.state = start
        if (checkTail && savedTail) checkTail.state = savedTail
      }
    }
    return details
  }
  _appendPlaceholder(): ChangeDetails {
    return new ChangeDetails()
  }
  _appendEager(): ChangeDetails {
    return new ChangeDetails()
  }
  append(str: string, flags?: AppendFlags, tail?: Text | TailDetails): ChangeDetails {
    if (!isString(str)) throw new Error('value should be string')
    const checkTail = tail == null ? undefined : tailOf(tail)
    if (flags?.tail) flags._beforeTailState = this.state
    const [text, details] = this.doPrepare(str, flags)
    for (let i = 0; i < text.length; i++) {
      const ch = text[i] as string, one = this._appendChar(ch, flags, checkTail)
      if (!one.rawInserted && !this.doSkipInvalid(ch, flags, checkTail)) break
      details.aggregate(one)
    }
    if ((this.eager === true || this.eager === 'append') && flags?.input && text) details.aggregate(this._appendEager())
    if (checkTail != null) details.tailShift += this.appendTail(checkTail).tailShift
    return details
  }
  remove(fromPos = 0, toPos = this.displayValue.length): ChangeDetails {
    this._value = this.displayValue.slice(0, fromPos) + this.displayValue.slice(toPos)
    return new ChangeDetails()
  }
  /** Runs a change of the options and writes the value again under them. */
  withValueRefresh<T>(fn: () => T): T {
    if (this._refreshing || !this._initialized) return fn()
    this._refreshing = true
    const raw = this.rawInputValue, { value } = this
    const result = fn()
    this.rawInputValue = raw
    // The characters that were lost at the end
    if (this.value && this.value !== value && value.startsWith(this.value)) {
      this.append(value.slice(this.displayValue.length), {}, '')
      this.doCommit()
    }
    delete this._refreshing
    return result
  }
  runIsolated<T>(fn: (masked: this) => T): T {
    if (this._isolated || !this._initialized) return fn(this)
    this._isolated = true
    const { state } = this, result = fn(this)
    this.state = state
    delete this._isolated
    return result
  }
  doSkipInvalid(_ch: string, _flags?: AppendFlags, _checkTail?: TailDetails): boolean {
    return Boolean(this.skipInvalid)
  }
  doPrepare(str: string, flags: AppendFlags = {}): [string, ChangeDetails] {
    return ChangeDetails.normalize(this.prepare ? this.prepare(str, this, flags) : str)
  }
  doPrepareChar(str: string, flags: AppendFlags = {}): [string, ChangeDetails] {
    return ChangeDetails.normalize(this.prepareChar ? this.prepareChar(str, this, flags) : str)
  }
  doValidate(flags: AppendFlags): boolean {
    return (!this.validate || this.validate(this.value, this, flags)) && (!this.parent || this.parent.doValidate(flags))
  }
  doCommit(): void {
    this.commit?.(this.value, this)
  }
  splice(start: number, deleteCount: number, inserted = '', removeDirection: Direction = 'NONE', flags: AppendFlags = { input: true }): ChangeDetails {
    const end = start + deleteCount, tail = this.extractTail(end)
    const eager = this.eager === true || this.eager === 'remove'
    let direction = removeDirection
    let oldRaw: string | undefined
    if (eager) {
      direction = forceDirection(direction)
      oldRaw = this.extractInput(0, end, { raw: true })
    }
    let from = start
    const details = new ChangeDetails()
    if (direction !== 'NONE') {
      from = this.nearestInputPos(start, deleteCount > 1 && start !== 0 && !eager ? 'NONE' : direction)
      details.tailShift = from - start
    }
    details.aggregate(this.remove(from))
    if (eager && direction !== 'NONE' && oldRaw === this.rawInputValue) {
      if (direction === 'FORCE_LEFT') {
        // Only fixed characters went: go on to the first one that the person wrote
        for (let size = this.displayValue.length; size && oldRaw === this.rawInputValue; size = this.displayValue.length) details.aggregate(new ChangeDetails({ tailShift: -1 })).aggregate(this.remove(size - 1))
      } else if (direction === 'FORCE_RIGHT') tail.unshift()
    }
    return details.aggregate(this.append(inserted, flags, tail))
  }
  maskEquals(mask: Any): boolean {
    return this.mask === mask
  }
  optionsIsChanged(opts: Partial<MaskedOptions>): boolean {
    return !includes(this, opts)
  }
  typedValueEquals(value: Any): boolean {
    const typed = this.typedValue
    return value === typed || (Masked.EMPTY_VALUES.includes(value) && Masked.EMPTY_VALUES.includes(typed)) || (this.format ? this.format(value, this) === this.format(this.typedValue, this) : false)
  }
  pad(_flags?: AppendFlags): ChangeDetails {
    return new ChangeDetails()
  }
}

export type MaskedRegExpOptions = MaskedOptions<MaskedRegExp>
export class MaskedRegExp extends Masked<string> {
  declare mask: RegExp
  declare overwrite?: Overwrite
  declare eager?: Eager
  declare skipInvalid?: boolean | undefined
  declare autofix?: Autofix
  override updateOptions(opts: Partial<MaskedRegExpOptions>): void {
    super.updateOptions(opts)
  }
  override _update(opts: Partial<MaskedRegExpOptions>): void {
    const { mask } = opts
    if (mask) opts.validate = (value) => value.search(mask) >= 0
    super._update(opts)
  }
}

export type MaskedFunctionOptions = MaskedOptions<MaskedFunction>
export class MaskedFunction<Value = Any> extends Masked<Value> {
  declare mask: (value: string, masked: Masked) => boolean
  declare overwrite?: Overwrite
  declare eager?: Eager
  declare skipInvalid?: boolean | undefined
  declare autofix?: Autofix
  override updateOptions(opts: Partial<MaskedFunctionOptions>): void {
    super.updateOptions(opts)
  }
  override _update(opts: Partial<MaskedFunctionOptions>): void {
    super._update({ ...opts, validate: opts.mask } as Any)
  }
}

export type MaskedNumberOptions = MaskedOptions<MaskedNumber, 'radix' | 'thousandsSeparator' | 'mapToRadix' | 'scale' | 'min' | 'max' | 'normalizeZeros' | 'padFractionalZeros'>
export class MaskedNumber extends Masked<number> {
  static UNMASKED_RADIX = '.'
  static override EMPTY_VALUES: (null | undefined | string | number)[] = [...Masked.EMPTY_VALUES, 0]
  static override DEFAULTS = {
    ...Masked.DEFAULTS,
    mask: Number,
    radix: ',',
    thousandsSeparator: '',
    mapToRadix: ['.'],
    min: Number.MIN_SAFE_INTEGER,
    max: Number.MAX_SAFE_INTEGER,
    scale: 2,
    normalizeZeros: true,
    padFractionalZeros: false,
    parse: Number,
    format: (n: number) => n.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }),
  }

  declare mask: NumberConstructor
  /** One character. */
  declare radix: string
  /** One character. */
  declare thousandsSeparator: string
  declare mapToRadix: string[]
  declare min: number
  declare max: number
  /** Digits after the radix. */
  declare scale: number
  declare normalizeZeros: boolean
  declare padFractionalZeros: boolean
  declare overwrite?: Overwrite
  declare eager?: Eager
  declare skipInvalid?: boolean | undefined
  declare autofix?: Autofix
  declare format: (value: number, masked: Masked) => string
  declare parse: (str: string, masked: Masked) => number
  declare _numberRegExp: RegExp
  declare _thousandsSeparatorRegExp: RegExp
  declare _mapToRadixRegExp: RegExp

  constructor(opts?: MaskedNumberOptions) {
    super({ ...MaskedNumber.DEFAULTS, ...opts } as Any)
  }
  override updateOptions(opts: Partial<MaskedNumberOptions>): void {
    super.updateOptions(opts)
  }
  override _update(opts: Partial<MaskedNumberOptions>): void {
    super._update(opts)
    this._updateRegExps()
  }
  _updateRegExps(): void {
    this._numberRegExp = new RegExp(`^${this.allowNegative ? '[+|\\-]?' : ''}\\d*${this.scale ? `(${escapeRegExp(this.radix)}\\d{0,${this.scale}})?` : ''}$`)
    this._mapToRadixRegExp = new RegExp(`[${this.mapToRadix.map(escapeRegExp).join('')}]`, 'g')
    this._thousandsSeparatorRegExp = new RegExp(escapeRegExp(this.thousandsSeparator), 'g')
  }
  _removeThousandsSeparators(value: string): string {
    return value.replace(this._thousandsSeparatorRegExp, '')
  }
  _insertThousandsSeparators(value: string): string {
    const parts = value.split(this.radix)
    parts[0] = (parts[0] as string).replace(/\B(?=(\d{3})+(?!\d))/g, this.thousandsSeparator)
    return parts.join(this.radix)
  }
  override doPrepareChar(ch: string, flags: AppendFlags = {}): [string, ChangeDetails] {
    // The other radix characters count when the person types and in the unmasked value, not in a value or a raw value that was set
    const mapped = this.scale && this.mapToRadix.length && Boolean(flags.input) === Boolean(flags.raw)
    const [prepared, details] = super.doPrepareChar(this._removeThousandsSeparators(mapped ? ch.replace(this._mapToRadixRegExp, this.radix) : ch), flags)
    if (ch && !prepared) details.skip = true
    if (prepared && !this.allowPositive && !this.value && prepared !== '-') details.aggregate(this._appendChar('-'))
    return [prepared, details]
  }
  _separatorsCount(to: number, extendOnSeparators = false): number {
    let count = 0
    let end = to
    for (let pos = 0; pos < end; pos++)
      if (this._value.startsWith(this.thousandsSeparator, pos)) {
        count++
        if (extendOnSeparators) end += this.thousandsSeparator.length
      }
    return count
  }
  _separatorsCountFromSlice(slice = this._value): number {
    return this._separatorsCount(this._removeThousandsSeparators(slice).length, true)
  }
  override extractInput(fromPos = 0, toPos = this.displayValue.length, flags?: ExtractFlags): string {
    const [from, to] = this._adjustRangeWithSeparators(fromPos, toPos)
    return this._removeThousandsSeparators(super.extractInput(from, to, flags))
  }
  override _appendCharRaw(ch: string, flags: AppendFlags = {}): ChangeDetails {
    const before = flags.tail && flags._beforeTailState
    const oldCount = this._separatorsCountFromSlice(before ? before._value : this._value)
    this._value = this._removeThousandsSeparators(this.value)
    const old = this._value
    this._value += ch
    const { number } = this
    let accepted = !Number.isNaN(number)
    let skip = false
    if (accepted) {
      let fixed: number | undefined
      if (this.min != null && this.min < 0 && number < this.min) fixed = this.min
      if (this.max != null && this.max > 0 && number > this.max) fixed = this.max
      if (fixed != null) {
        if (this.autofix) {
          this._value = this.format(fixed, this).replace(MaskedNumber.UNMASKED_RADIX, this.radix)
          skip = old === this._value && !flags.tail
        } else accepted = false
      }
      accepted &&= this._numberRegExp.test(this._value)
    }
    let details: ChangeDetails
    if (accepted) details = new ChangeDetails({ inserted: this._value.slice(old.length), rawInserted: skip ? '' : ch, skip })
    else {
      this._value = old
      details = new ChangeDetails()
    }
    this._value = this._insertThousandsSeparators(this._value)
    details.tailShift += (this._separatorsCountFromSlice(before ? before._value : this._value) - oldCount) * this.thousandsSeparator.length
    return details
  }
  _findSeparatorAround(pos: number): number {
    if (this.thousandsSeparator) {
      const found = this.value.indexOf(this.thousandsSeparator, pos - this.thousandsSeparator.length + 1)
      if (found <= pos) return found
    }
    return -1
  }
  _adjustRangeWithSeparators(from: number, to: number): [number, number] {
    const atFrom = this._findSeparatorAround(from), atTo = this._findSeparatorAround(to)
    return [atFrom >= 0 ? atFrom : from, atTo >= 0 ? atTo + this.thousandsSeparator.length : to]
  }
  override remove(fromPos = 0, toPos = this.displayValue.length): ChangeDetails {
    const [from, to] = this._adjustRangeWithSeparators(fromPos, toPos)
    const head = this.value.slice(0, from), rest = this.value.slice(to), oldCount = this._separatorsCount(head.length)
    this._value = this._insertThousandsSeparators(this._removeThousandsSeparators(head + rest))
    return new ChangeDetails({ tailShift: (this._separatorsCountFromSlice(head) - oldCount) * this.thousandsSeparator.length })
  }
  override nearestInputPos(cursorPos: number, direction?: Direction): number {
    const size = this.thousandsSeparator?.length
    if (!size) return cursorPos
    if (direction === 'NONE' || direction === 'LEFT' || direction === 'FORCE_LEFT') {
      const left = this._findSeparatorAround(cursorPos - 1), end = left + size
      if (left >= 0 && (cursorPos < end || this.value.length <= end || direction === 'FORCE_LEFT')) return left
    } else if (direction === 'RIGHT' || direction === 'FORCE_RIGHT') {
      const right = this._findSeparatorAround(cursorPos)
      if (right >= 0) return right + size
    }
    return cursorPos
  }
  override doCommit(): void {
    if (this.value) {
      const { number } = this
      let valid = number
      if (this.min != null) valid = Math.max(valid, this.min)
      if (this.max != null) valid = Math.min(valid, this.max)
      if (valid !== number) this.unmaskedValue = this.format(valid, this)
      let text = this.value
      if (this.normalizeZeros) text = this._normalizeZeros(text)
      if (this.padFractionalZeros && this.scale > 0) text = this._padFractionalZeros(text)
      this._value = text
    }
    super.doCommit()
  }
  _normalizeZeros(value: string): string {
    const [whole = '', ...more] = this._removeThousandsSeparators(value).split(this.radix)
    let start = whole.replace(/^(\D*)(0*)(\d*)/, (_, sign, _zeros, digits) => sign + digits)
    if (value.length && !/\d$/.test(start)) start += '0'
    const decimals = more[0]?.replace(/0*$/, '')
    return this._insertThousandsSeparators(decimals ? [start, decimals, ...more.slice(1)].join(this.radix) : start)
  }
  _padFractionalZeros(value: string): string {
    if (!value) return value
    const parts = value.split(this.radix)
    parts[1] = (parts[1] ?? '').padEnd(this.scale, '0')
    return parts.join(this.radix)
  }
  override doSkipInvalid(ch: string, flags: AppendFlags = {}, checkTail?: TailDetails): boolean {
    const decimal = this.scale === 0 && ch !== this.thousandsSeparator && (ch === this.radix || ch === MaskedNumber.UNMASKED_RADIX || this.mapToRadix.includes(ch))
    return super.doSkipInvalid(ch, flags, checkTail) && !decimal
  }
  override get unmaskedValue(): string {
    return this._removeThousandsSeparators(this._normalizeZeros(this.value)).replace(this.radix, MaskedNumber.UNMASKED_RADIX)
  }
  override set unmaskedValue(value: string) {
    super.unmaskedValue = value
  }
  override get typedValue(): number {
    return this.parse(this.unmaskedValue, this)
  }
  override set typedValue(n: number) {
    this.rawInputValue = this.format(n, this).replace(MaskedNumber.UNMASKED_RADIX, this.radix)
  }
  get number(): number {
    return this.typedValue
  }
  set number(number: number) {
    this.typedValue = number
  }
  get allowNegative(): boolean {
    return (this.min != null && this.min < 0) || (this.max != null && this.max < 0)
  }
  get allowPositive(): boolean {
    return (this.min != null && this.min > 0) || (this.max != null && this.max > 0)
  }
  override typedValueEquals(value: Any): boolean {
    // An empty field is not a zero
    return (super.typedValueEquals(value) || (MaskedNumber.EMPTY_VALUES.includes(value) && MaskedNumber.EMPTY_VALUES.includes(this.typedValue))) && !(value === 0 && this.value === '')
  }
}

/** One piece of a pattern. */
export interface PatternBlock<State = MaskedState> {
  readonly value: string
  readonly unmaskedValue: string
  readonly displayValue: string
  readonly isComplete: boolean
  readonly lazy?: boolean
  readonly eager?: Eager
  readonly isFilled: boolean
  readonly isOptional?: boolean
  readonly isFixed?: boolean
  state: Any
  reset(): void
  remove(fromPos?: number, toPos?: number): ChangeDetails
  extractInput(fromPos?: number, toPos?: number, flags?: ExtractFlags): string
  extractTail(fromPos?: number, toPos?: number): TailDetails
  append(str: string, flags?: AppendFlags<State>, tail?: TailDetails): ChangeDetails
  appendTail(tail: string | TailDetails): ChangeDetails
  _appendChar(str: string, flags: AppendFlags<State>): ChangeDetails
  _appendPlaceholder(toBlockIndex?: number): ChangeDetails
  _appendEager(): ChangeDetails
  doCommit(): void
  nearestInputPos(cursorPos: number, direction: Direction): number
  totalInputPositions(fromPos?: number, toPos?: number): number
  pad(flags?: AppendFlags): ChangeDetails
}

export type PatternInputDefinitionOptions<Opts extends FactoryOpts> = Omit<Opts, 'parent' | 'isOptional' | 'lazy' | 'eager' | 'placeholderChar' | 'displayChar'> & Partial<Pick<PatternInputDefinition, 'parent' | 'isOptional' | 'lazy' | 'eager' | 'placeholderChar' | 'displayChar'>>
export type PatternInputDefinitionState<Opts extends FactoryArg> = MaskedState & { masked: FactoryReturnMasked<Opts>['state']; isFilled: boolean }
/** A place of a pattern where the person writes one character. */
export class PatternInputDefinition<Opts extends FactoryOpts = Any> implements PatternBlock<PatternInputDefinitionState<Opts>> {
  static DEFAULT_DEFINITIONS: Record<string, RegExp> = { '0': /\d/, a: /\p{L}/u, '*': /./ }

  declare readonly masked: FactoryReturnMasked<Opts>
  declare parent: Masked
  declare isOptional: boolean
  declare isFilled: boolean
  declare lazy: boolean
  declare eager: Eager
  declare placeholderChar: string
  declare displayChar: string

  constructor(opts: PatternInputDefinitionOptions<Opts>) {
    const { parent, isOptional, placeholderChar, displayChar, lazy, eager, ...own } = opts as Any
    this.masked = createMask(own) as Any
    Object.assign(this, { parent, isOptional, placeholderChar, displayChar, lazy, eager })
  }
  get #own(): Masked {
    return this.masked as Any
  }
  reset(): void {
    this.isFilled = false
    this.#own.reset()
  }
  remove(fromPos = 0, toPos = this.value.length): ChangeDetails {
    if (fromPos !== 0 || toPos < 1) return new ChangeDetails()
    this.isFilled = false
    return this.#own.remove(fromPos, toPos)
  }
  get value(): string {
    return this.#own.value || (this.isFilled && !this.isOptional ? this.placeholderChar : '')
  }
  get unmaskedValue(): string {
    return this.#own.unmaskedValue
  }
  get rawInputValue(): string {
    return this.#own.rawInputValue
  }
  get displayValue(): string {
    return (this.#own.value && this.displayChar) || this.value
  }
  get isComplete(): boolean {
    return Boolean(this.#own.value) || this.isOptional
  }
  _appendChar(ch: string, flags: AppendFlags<Any> = {}): ChangeDetails {
    if (this.isFilled) return new ChangeDetails()
    const { state } = this.#own
    let details = this.#own._appendChar(ch, this.currentMaskFlags(flags))
    if (details.inserted && this.doValidate(flags) === false) {
      details = new ChangeDetails()
      this.#own.state = state
    }
    if (!details.inserted && !this.isOptional && !this.lazy && !flags.input) details.inserted = this.placeholderChar
    details.skip = !details.inserted && !this.isOptional
    this.isFilled = Boolean(details.inserted)
    return details
  }
  append(str: string, flags?: AppendFlags<Any>, tail?: TailDetails): ChangeDetails {
    return this.#own.append(str, this.currentMaskFlags(flags), tail)
  }
  _appendPlaceholder(): ChangeDetails {
    if (this.isFilled || this.isOptional) return new ChangeDetails()
    this.isFilled = true
    return new ChangeDetails({ inserted: this.placeholderChar })
  }
  _appendEager(): ChangeDetails {
    return new ChangeDetails()
  }
  extractTail(fromPos?: number, toPos?: number): TailDetails {
    return this.#own.extractTail(fromPos, toPos)
  }
  appendTail(tail: string | TailDetails): ChangeDetails {
    return this.#own.appendTail(tail)
  }
  extractInput(fromPos = 0, toPos = this.value.length, flags?: ExtractFlags): string {
    return this.#own.extractInput(fromPos, toPos, flags)
  }
  nearestInputPos(cursorPos: number, direction: Direction = 'NONE'): number {
    const end = this.value.length
    if (direction !== 'NONE' && !this.isComplete) return direction === 'LEFT' || direction === 'FORCE_LEFT' ? 0 : end
    return Math.min(Math.max(cursorPos, 0), end)
  }
  totalInputPositions(fromPos = 0, toPos = this.value.length): number {
    return this.value.slice(fromPos, toPos).length
  }
  doValidate(flags: AppendFlags<Any>): boolean {
    return this.#own.doValidate(this.currentMaskFlags(flags)) && (!this.parent || this.parent.doValidate(this.currentMaskFlags(flags)))
  }
  doCommit(): void {
    this.#own.doCommit()
  }
  get state(): PatternInputDefinitionState<Opts> {
    return { _value: this.value, _rawInputValue: this.rawInputValue, masked: this.#own.state as Any, isFilled: this.isFilled }
  }
  set state(state: PatternInputDefinitionState<Opts>) {
    this.#own.state = state.masked as Any
    this.isFilled = state.isFilled
  }
  currentMaskFlags(flags?: AppendFlags<Any>): AppendFlags {
    return { ...flags, _beforeTailState: flags?._beforeTailState?.masked || flags?._beforeTailState }
  }
  pad(_flags?: AppendFlags): ChangeDetails {
    return new ChangeDetails()
  }
}

export type PatternFixedDefinitionOptions = Pick<PatternFixedDefinition, 'char' | 'isUnmasking' | 'eager'>
/** A character of a pattern that the mask writes. */
export class PatternFixedDefinition implements PatternBlock {
  _value = ''
  isFixed = true
  declare char: string
  declare isUnmasking?: boolean
  declare eager: Eager
  declare _isRawInput?: boolean

  constructor(opts: PatternFixedDefinitionOptions) {
    Object.assign(this, opts)
  }
  get value(): string {
    return this._value
  }
  get unmaskedValue(): string {
    return this.isUnmasking ? this._value : ''
  }
  get rawInputValue(): string {
    return this._isRawInput ? this._value : ''
  }
  get displayValue(): string {
    return this._value
  }
  reset(): void {
    this._isRawInput = false
    this._value = ''
  }
  remove(fromPos = 0, toPos = this._value.length): ChangeDetails {
    this._value = this._value.slice(0, fromPos) + this._value.slice(toPos)
    if (!this._value) this._isRawInput = false
    return new ChangeDetails()
  }
  nearestInputPos(_cursorPos: number, direction: Direction = 'NONE'): number {
    return direction === 'LEFT' || direction === 'FORCE_LEFT' ? 0 : this._value.length
  }
  totalInputPositions(fromPos = 0, toPos = this._value.length): number {
    return this._isRawInput ? toPos - fromPos : 0
  }
  extractInput(fromPos = 0, toPos = this._value.length, flags: ExtractFlags = {}): string {
    return (flags.raw && this._isRawInput && this._value.slice(fromPos, toPos)) || ''
  }
  get isComplete(): boolean {
    return true
  }
  get isFilled(): boolean {
    return Boolean(this._value)
  }
  _appendChar(ch: string, flags: AppendFlags = {}): ChangeDetails {
    if (this.isFilled) return new ChangeDetails()
    const eager = this.eager === true || this.eager === 'append'
    const taken = this.char === ch && (this.isUnmasking || flags.input || flags.raw) && (!flags.raw || !eager) && !flags.tail
    this._value = this.char
    this._isRawInput = Boolean(taken && (flags.raw || flags.input))
    return new ChangeDetails({ inserted: this.char, rawInserted: taken ? this.char : '' })
  }
  _appendEager(): ChangeDetails {
    return this._appendChar(this.char, { tail: true })
  }
  _appendPlaceholder(): ChangeDetails {
    if (this.isFilled) return new ChangeDetails()
    this._value = this.char
    return new ChangeDetails({ inserted: this.char })
  }
  extractTail(): TailDetails {
    return new TextTail('')
  }
  appendTail(tail: Text | TailDetails): ChangeDetails {
    return tailOf(tail).appendTo(this)
  }
  append(str: string, flags?: AppendFlags, tail?: TailDetails): ChangeDetails {
    const details = this._appendChar(str[0] as string, flags)
    if (tail != null) details.tailShift += this.appendTail(tail).tailShift
    return details
  }
  doCommit(): void {}
  get state(): MaskedState {
    return { _value: this._value, _rawInputValue: this.rawInputValue }
  }
  set state(state: MaskedState) {
    this._value = state._value
    this._isRawInput = Boolean(state._rawInputValue)
  }
  pad(_flags?: AppendFlags): ChangeDetails {
    return this._appendPlaceholder()
  }
}

/** Walks over the blocks of a pattern to find where the cursor may stay. */
class PatternCursor {
  masked: MaskedPattern<Any>
  index: number
  offset: number
  ok = false
  log: [number, number, boolean][] = []

  constructor(masked: MaskedPattern<Any>, pos: number) {
    this.masked = masked
    const at = masked._mapPosToBlock(pos)
    this.index = at ? at.index : pos < 0 ? 0 : masked._blocks.length
    this.offset = at ? at.offset : 0
  }
  get block() {
    return this.masked._blocks[this.index]
  }
  get pos() {
    return this.masked._blockStartPos(this.index) + this.offset
  }
  back() {
    const last = this.log.pop()
    if (last) [this.index, this.offset, this.ok] = last
  }
  /** Goes block by block until one of them takes the cursor. */
  walk(step: 1 | -1, stops: (block: PatternBlock) => boolean) {
    this.log.push([this.index, this.offset, this.ok])
    const { _blocks: blocks } = this.masked
    if (!this.block) {
      const first = this.index < 0
      this.index = first ? 0 : blocks.length - 1
      this.offset = first ? 0 : (blocks.at(-1) as PatternBlock).displayValue.length
    }
    for (let block = this.block; block; block = this.block) {
      if (stops(block)) {
        this.ok = true
        return true
      }
      this.index += step
      this.offset = step < 0 ? this.block?.displayValue.length || 0 : 0
    }
    this.ok = false
    return false
  }
  filled(step: 1 | -1) {
    return this.walk(step, (block) => {
      if (block.isFixed || !block.value) return false
      this.offset = block.nearestInputPos(this.offset, step < 0 ? 'FORCE_LEFT' : 'FORCE_RIGHT')
      return this.offset !== (step < 0 ? 0 : block.value.length)
    })
  }
  input(step: 1 | -1, required = false) {
    return this.walk(step, (block) => {
      if (block.isFixed || (required && block.isOptional && !block.value)) return false
      this.offset = block.nearestInputPos(this.offset, step < 0 ? 'LEFT' : 'NONE')
      return true
    })
  }
}

function join(blocks: PatternBlock[], key: 'value' | 'unmaskedValue' | 'displayValue'): string {
  let text = ''
  for (const block of blocks) text += block[key]
  return text
}
/** Writes in the block that speaks for the pattern and puts back what comes after it. */
function writeIn(pattern: MaskedPattern<Any>, block: Masked, key: 'value' | 'unmaskedValue' | 'typedValue', value: Any): void {
  const tail = pattern.extractTail(pattern._blockStartPos(pattern._blocks.indexOf(block as Any)) + block.displayValue.length)
  block[key] = value
  pattern.appendTail(tail)
  pattern.doCommit()
}

export type MaskedPatternOptions<Value = string, M extends MaskedPattern<Value> = MaskedPattern<Value>, Props extends keyof M = never> = MaskedOptions<M, 'definitions' | 'blocks' | 'placeholderChar' | 'displayChar' | 'lazy' | Props>
export type Definitions = { [k: string]: FactoryArg }
export type MaskedPatternState = MaskedState & { _blocks: MaskedState[] }
export type BlockPosData = { index: number; offset: number }
export type BlockExtraOptions = { expose?: boolean; repeat?: number | [number, number] }
/** A mask written as a text: `0`, `a` and `*` are places, the rest is fixed. */
export class MaskedPattern<Value = string> extends Masked<Value> {
  static override DEFAULTS: { lazy: boolean; placeholderChar: string; skipInvalid?: boolean | undefined } = { ...Masked.DEFAULTS, lazy: true, placeholderChar: '_' }
  static STOP_CHAR = '`'
  static ESCAPE_CHAR = '\\'
  static InputDefinition = PatternInputDefinition
  static FixedDefinition = PatternFixedDefinition

  declare mask: string
  declare blocks: { [key: string]: ExtendFactoryArgOptions<BlockExtraOptions> }
  declare definitions: Definitions
  /** Shown in an empty place. */
  declare placeholderChar: string
  /** Shown in a filled place. */
  declare displayChar: string
  /** Shows the pattern only as far as the person wrote. */
  declare lazy: boolean
  declare overwrite?: Overwrite
  declare eager?: Eager
  declare skipInvalid?: boolean | undefined
  declare autofix?: Autofix
  declare _blocks: PatternBlock[]
  declare _maskedBlocks: { [key: string]: number[] }
  declare _stops: number[]
  declare exposeBlock?: Masked | undefined

  constructor(opts: MaskedPatternOptions<Value>) {
    super({ ...MaskedPattern.DEFAULTS, ...opts, definitions: { ...PatternInputDefinition.DEFAULT_DEFINITIONS, ...opts?.definitions } } as Any)
  }
  override updateOptions(opts: Partial<MaskedPatternOptions<Value>>): void {
    super.updateOptions(opts)
  }
  override _update(opts: Partial<MaskedPatternOptions<Value>>): void {
    opts.definitions = { ...this.definitions, ...opts.definitions }
    super._update(opts)
    this._rebuildMask()
  }
  _rebuildMask(): void {
    const { definitions, mask: pattern, lazy, eager, placeholderChar = MaskedPattern.DEFAULTS.placeholderChar, displayChar, overwrite, autofix } = this
    this._blocks = []
    this.exposeBlock = undefined
    this._stops = []
    this._maskedBlocks = {}
    if (!pattern || !definitions) return
    // The longest name wins
    const names = Object.keys(this.blocks ?? {}).sort((a, b) => b.length - a.length)
    let unmasking = false
    let optional = false
    for (let i = 0; i < pattern.length; i++) {
      const name = names.find((key) => pattern.startsWith(key, i))
      if (name) {
        const { expose, repeat, ...own } = normalizeOpts(this.blocks[name] as Any) as Any
        const opts = { lazy, eager, placeholderChar, displayChar, overwrite, autofix, ...own, repeat, parent: this }
        const block: Any = repeat != null ? new RepeatBlock(opts) : createMask(opts)
        this._blocks.push(block)
        if (expose) this.exposeBlock = block
        this._maskedBlocks[name] ??= []
        this._maskedBlocks[name].push(this._blocks.length - 1)
        i += name.length - 1
        continue
      }
      let char = pattern[i] as string
      let place = char in definitions
      if (char === MaskedPattern.STOP_CHAR) {
        this._stops.push(this._blocks.length)
        continue
      }
      if (char === '{' || char === '}') {
        unmasking = !unmasking
        continue
      }
      if (char === '[' || char === ']') {
        optional = !optional
        continue
      }
      if (char === MaskedPattern.ESCAPE_CHAR) {
        char = pattern[++i] as string
        if (!char) break
        place = false
      }
      this._blocks.push(place ? new PatternInputDefinition({ isOptional: optional, lazy, eager, placeholderChar, displayChar, ...(normalizeOpts(definitions[char] as Any) as Any), parent: this }) : new PatternFixedDefinition({ char, eager, isUnmasking: unmasking }))
    }
  }
  override get state(): MaskedPatternState {
    return { ...super.state, _blocks: this._blocks.map((block) => block.state) }
  }
  override set state(state: MaskedPatternState) {
    if (!state) {
      this.reset()
      return
    }
    const { _blocks: saved, ...own } = state
    this._blocks.forEach((block, index) => {
      block.state = saved[index]
    })
    super.state = own
  }
  override reset(): void {
    super.reset()
    for (const block of this._blocks) block.reset()
  }
  override get isComplete(): boolean {
    return this.exposeBlock ? this.exposeBlock.isComplete : this._blocks.every((block) => block.isComplete)
  }
  override get isFilled(): boolean {
    return this._blocks.every((block) => block.isFilled)
  }
  get isFixed(): boolean {
    return this._blocks.every((block) => block.isFixed)
  }
  get isOptional(): boolean {
    return this._blocks.every((block) => block.isOptional)
  }
  override doCommit(): void {
    for (const block of this._blocks) block.doCommit()
    super.doCommit()
  }
  override get unmaskedValue(): string {
    return this.exposeBlock ? this.exposeBlock.unmaskedValue : join(this._blocks, 'unmaskedValue')
  }
  override set unmaskedValue(value: string) {
    if (this.exposeBlock) writeIn(this, this.exposeBlock, 'unmaskedValue', value)
    else super.unmaskedValue = value
  }
  override get value(): string {
    return this.exposeBlock ? this.exposeBlock.value : join(this._blocks, 'value')
  }
  override set value(value: string) {
    if (this.exposeBlock) writeIn(this, this.exposeBlock, 'value', value)
    else super.value = value
  }
  override get typedValue(): Value {
    return this.exposeBlock ? this.exposeBlock.typedValue : super.typedValue
  }
  override set typedValue(value: Value) {
    if (this.exposeBlock) writeIn(this, this.exposeBlock, 'typedValue', value)
    else super.typedValue = value
  }
  override get displayValue(): string {
    return join(this._blocks, 'displayValue')
  }
  override appendTail(tail: Text | TailDetails): ChangeDetails {
    return super.appendTail(tail).aggregate(this._appendPlaceholder())
  }
  override _appendEager(): ChangeDetails {
    const details = new ChangeDetails(), at = this._mapPosToBlock(this.displayValue.length)
    if (!at) return details
    for (let index = at.index + (this._blocks[at.index]?.isFilled ? 1 : 0); index < this._blocks.length; index++) {
      const one = (this._blocks[index] as PatternBlock)._appendEager()
      if (!one.inserted) break
      details.aggregate(one)
    }
    return details
  }
  override _appendCharRaw(ch: string, flags: AppendFlags<Any> = {}): ChangeDetails {
    const at = this._mapPosToBlock(this.displayValue.length), details = new ChangeDetails()
    if (!at) return details
    for (let { index } = at, block = this._blocks[index]; block; block = this._blocks[++index]) {
      const one = block._appendChar(ch, { ...flags, _beforeTailState: flags._beforeTailState?._blocks?.[index] })
      details.aggregate(one)
      if (one.consumed) break
    }
    return details
  }
  override extractTail(fromPos = 0, toPos = this.displayValue.length): TailDetails {
    const tail = new ChunksTailDetails()
    if (fromPos === toPos) return tail
    this._forEachBlocksInRange(fromPos, toPos, (block, index, from, to) => {
      const piece = block.extractTail(from, to)
      piece.stop = this._findStopBefore(index)
      piece.from = this._blockStartPos(index)
      if (piece instanceof ChunksTailDetails) piece.blockIndex = index
      tail.extend(piece)
    })
    return tail
  }
  override extractInput(fromPos = 0, toPos = this.displayValue.length, flags: ExtractFlags = {}): string {
    let input = ''
    if (fromPos !== toPos)
      this._forEachBlocksInRange(fromPos, toPos, (block, _, from, to) => {
        input += block.extractInput(from, to, flags)
      })
    return input
  }
  _findStopBefore(blockIndex: number): number | undefined {
    let before: number | undefined
    for (const stop of this._stops) {
      if (stop > blockIndex) break
      before = stop
    }
    return before
  }
  override _appendPlaceholder(toBlockIndex?: number): ChangeDetails {
    const details = new ChangeDetails()
    if (this.lazy && toBlockIndex == null) return details
    const at = this._mapPosToBlock(this.displayValue.length)
    if (!at) return details
    for (const block of this._blocks.slice(at.index, toBlockIndex ?? this._blocks.length)) if (!block.lazy || toBlockIndex != null) details.aggregate(block._appendPlaceholder((block as Any)._blocks?.length))
    return details
  }
  _mapPosToBlock(pos: number): BlockPosData | undefined {
    let start = 0
    for (let index = 0; index < this._blocks.length; index++) {
      const end = start + (this._blocks[index] as PatternBlock).displayValue.length
      if (pos <= end) return { index, offset: pos - start }
      start = end
    }
    return undefined
  }
  _blockStartPos(blockIndex: number): number {
    let start = 0
    // A negative index counts from the end, as in a slice
    const end = blockIndex < 0 ? this._blocks.length + blockIndex : Math.min(blockIndex, this._blocks.length)
    for (let index = 0; index < end; index++) start += (this._blocks[index] as PatternBlock).displayValue.length
    return start
  }
  _forEachBlocksInRange(fromPos: number, toPos: number | undefined, fn: (block: PatternBlock, blockIndex: number, fromPos: number, toPos: number) => void): void {
    const first = this._mapPosToBlock(fromPos)
    if (!first) return
    const last = this._mapPosToBlock(toPos ?? this.displayValue.length), { _blocks: blocks } = this
    const start = blocks[first.index] as PatternBlock
    fn(start, first.index, first.offset, last?.index === first.index ? last.offset : start.displayValue.length)
    if (!last || last.index === first.index) return
    for (let index = first.index + 1; index < last.index; index++) fn(blocks[index] as PatternBlock, index, 0, (blocks[index] as PatternBlock).displayValue.length)
    fn(blocks[last.index] as PatternBlock, last.index, 0, last.offset)
  }
  override remove(fromPos = 0, toPos = this.displayValue.length): ChangeDetails {
    const details = super.remove(fromPos, toPos)
    this._forEachBlocksInRange(fromPos, toPos, (block, _, from, to) => {
      details.aggregate(block.remove(from, to))
    })
    return details
  }
  override nearestInputPos(cursorPos: number, direction: Direction = 'NONE'): number {
    if (!this._blocks.length) return 0
    const cursor = new PatternCursor(this, cursorPos), end = this.displayValue.length
    if (direction === 'NONE') {
      // Only leaves the fixed characters, to the right when it can
      if (cursor.input(1)) return cursor.pos
      cursor.back()
      return cursor.input(-1) ? cursor.pos : end
    }
    if (direction === 'LEFT' || direction === 'FORCE_LEFT') {
      if (direction === 'LEFT') {
        cursor.filled(1)
        if (cursor.ok && cursor.pos === cursorPos) return cursorPos
        cursor.back()
      }
      cursor.input(-1)
      cursor.input(-1, true)
      cursor.filled(-1)
      if (direction === 'LEFT') {
        cursor.input(1)
        cursor.input(1, true)
        for (let i = 0; i < 2; i++) {
          if (cursor.ok && cursor.pos <= cursorPos) return cursor.pos
          cursor.back()
        }
      }
      if (cursor.ok) return cursor.pos
      if (direction === 'FORCE_LEFT') return 0
      for (let i = 0; i < 2; i++) {
        cursor.back()
        if (cursor.ok) return cursor.pos
      }
      return 0
    }
    if (direction === 'RIGHT' || direction === 'FORCE_RIGHT') {
      cursor.input(1)
      cursor.input(1, true)
      if (cursor.filled(1)) return cursor.pos
      if (direction === 'FORCE_RIGHT') return end
      for (let i = 0; i < 2; i++) {
        cursor.back()
        if (cursor.ok) return cursor.pos
      }
      return this.nearestInputPos(cursorPos, 'LEFT')
    }
    return cursorPos
  }
  override totalInputPositions(fromPos = 0, toPos = this.displayValue.length): number {
    let total = 0
    this._forEachBlocksInRange(fromPos, toPos, (block, _, from, to) => {
      total += block.totalInputPositions(from, to)
    })
    return total
  }
  maskedBlock(name: string): PatternBlock | undefined {
    return this.maskedBlocks(name)[0]
  }
  maskedBlocks(name: string): PatternBlock[] {
    return (this._maskedBlocks[name] ?? []).map((index) => this._blocks[index] as PatternBlock)
  }
  override pad(flags?: AppendFlags): ChangeDetails {
    const details = new ChangeDetails()
    this._forEachBlocksInRange(0, this.displayValue.length, (block) => {
      details.aggregate(block.pad(flags))
    })
    return details
  }
}

export type RepeatBlockExtraOptions = Pick<BlockExtraOptions, 'repeat'>
export type RepeatBlockOptions = ExtendFactoryArgOptions<RepeatBlockExtraOptions>
/** A block that comes more than once. */
export class RepeatBlock<M extends FactoryArg> extends MaskedPattern {
  declare _blockOpts: M & { repeat?: number }
  declare repeat: Required<RepeatBlockExtraOptions>['repeat']
  get repeatFrom(): number {
    return (Array.isArray(this.repeat) ? this.repeat[0] : this.repeat === Number.POSITIVE_INFINITY ? 0 : this.repeat) ?? 0
  }
  get repeatTo(): number {
    return (Array.isArray(this.repeat) ? this.repeat[1] : this.repeat) ?? Number.POSITIVE_INFINITY
  }
  constructor(opts: RepeatBlockOptions) {
    super(opts as Any)
  }
  override updateOptions(opts: UpdateOpts<RepeatBlockOptions>): void {
    super.updateOptions(opts as Any)
  }
  override _update(opts: UpdateOpts<M> & RepeatBlockExtraOptions): void {
    const { repeat, ...own } = normalizeOpts(opts as Any) as Any
    this._blockOpts = { ...(this._blockOpts as AnyOpts), ...own }
    const block = createMask(this._blockOpts as Any) as Any
    this.repeat = repeat ?? block.repeat ?? this.repeat ?? Number.POSITIVE_INFINITY
    const { eager, overwrite, skipInvalid, lazy, placeholderChar, displayChar } = block
    super._update({ mask: 'm'.repeat(Math.max((this.repeatTo === Number.POSITIVE_INFINITY && this._blocks?.length) || 0, this.repeatFrom)), blocks: { m: block }, eager, overwrite, skipInvalid, lazy, placeholderChar, displayChar } as Any)
  }
  _allocateBlock(index: number): PatternBlock | undefined {
    if (index < this._blocks.length) return this._blocks[index]
    if (this.repeatTo !== Number.POSITIVE_INFINITY && this._blocks.length >= this.repeatTo) return undefined
    this._blocks.push(createMask(this._blockOpts as Any) as Any)
    this.mask += 'm'
    return this._blocks.at(-1)
  }
  override _appendCharRaw(ch: string, flags: AppendFlags<Any> = {}): ChangeDetails {
    const details = new ChangeDetails()
    let added: PatternBlock | false | undefined
    for (let index = this._mapPosToBlock(this.displayValue.length)?.index ?? Math.max(this._blocks.length - 1, 0); ; index++) {
      let block: PatternBlock | false | undefined = this._blocks[index]
      if (!block) {
        // One block more is made, and only one
        added = !added && this._allocateBlock(index)
        block = added
      }
      if (!block) break
      const one = block._appendChar(ch, { ...flags, _beforeTailState: flags._beforeTailState?._blocks?.[index] })
      if (one.skip && added) {
        this._blocks.pop()
        this.mask = this.mask.slice(1)
        break
      }
      details.aggregate(one)
      if (one.consumed) break
    }
    return details
  }
  _trimEmptyTail(fromPos = 0, toPos?: number): void {
    const first = Math.max(this._mapPosToBlock(fromPos)?.index || 0, this.repeatFrom, 0)
    const last = (toPos != null ? this._mapPosToBlock(toPos)?.index : undefined) ?? this._blocks.length - 1
    let count = 0
    for (let index = last; first <= index && !this._blocks[index]?.unmaskedValue; index--) count++
    if (count) {
      this._blocks.splice(last - count + 1, count)
      this.mask = this.mask.slice(count)
    }
  }
  override reset(): void {
    super.reset()
    this._trimEmptyTail()
  }
  override remove(fromPos = 0, toPos = this.displayValue.length): ChangeDetails {
    const details = super.remove(fromPos, toPos)
    this._trimEmptyTail(fromPos, toPos)
    return details
  }
  override totalInputPositions(fromPos = 0, toPos?: number): number {
    return toPos == null && this.repeatTo === Number.POSITIVE_INFINITY ? Number.POSITIVE_INFINITY : super.totalInputPositions(fromPos, toPos)
  }
  override get state(): MaskedPatternState {
    return super.state
  }
  override set state(state: MaskedPatternState) {
    const size = state._blocks.length
    // The blocks that went away since then are made again
    while (this._blocks.length < size && this._allocateBlock(this._blocks.length));
    this._blocks.length = Math.min(this._blocks.length, size)
    this.mask = this.mask.slice(0, this._blocks.length)
    super.state = state
  }
}

export type MaskedEnumOptions = Omit<MaskedPatternOptions, 'mask'> & Pick<MaskedEnum, 'enum'> & Partial<Pick<MaskedEnum, 'matchValue'>>
const matching = (masked: MaskedEnum, input: string, from: number) => masked.enum.filter((option) => masked.matchValue(option, input, from))
/** Takes only the texts of a list. */
export class MaskedEnum extends MaskedPattern {
  static override DEFAULTS: typeof MaskedPattern.DEFAULTS & Pick<MaskedEnum, 'matchValue'> = { ...MaskedPattern.DEFAULTS, matchValue: (option, input, from) => option.indexOf(input, from) === from }

  declare enum: string[]
  declare matchValue: (enumStr: string, inputStr: string, matchFrom: number) => boolean

  constructor(opts?: MaskedEnumOptions) {
    super({ ...MaskedEnum.DEFAULTS, ...opts } as Any)
  }
  override updateOptions(opts: Partial<MaskedEnumOptions>): void {
    super.updateOptions(opts)
  }
  override _update(opts: Partial<MaskedEnumOptions>): void {
    const { enum: options, ...own } = opts as Any
    if (options) {
      const sizes = options.map((option: string) => option.length), least = Math.min(...sizes), more = Math.max(...sizes) - least
      own.mask = '*'.repeat(least)
      if (more) own.mask += `[${'*'.repeat(more)}]`
      this.enum = options
    }
    super._update(own)
  }
  override _appendCharRaw(ch: string, flags: AppendFlags<Any> = {}): ChangeDetails {
    const matches = matching(this, this.unmaskedValue + ch, Math.min(this.nearestInputPos(0, 'FORCE_RIGHT'), this.value.length)), [first] = matches
    if (first == null) return new ChangeDetails({ skip: !this.isComplete })
    const only = matches.length === 1
    if (only)
      // The letters written so far become the ones of the option
      this._forEachBlocksInRange(0, this.value.length, (block, index) => {
        const char = first[index] as string
        if (index >= this.value.length || char === block.value) return
        block.reset()
        block._appendChar(char, flags)
      })
    const details = super._appendCharRaw(first[this.value.length] as string, flags)
    if (only) for (const char of first.slice(this.unmaskedValue.length).split('')) details.aggregate(super._appendCharRaw(char))
    return details
  }
  override extractTail(fromPos = 0, _toPos?: number): TailDetails {
    return new TextTail('', fromPos)
  }
  override remove(fromPos = 0, toPos = this.displayValue.length): ChangeDetails {
    if (fromPos === toPos) return new ChangeDetails()
    const from = Math.min(super.nearestInputPos(0, 'FORCE_RIGHT'), this.value.length)
    let pos = fromPos
    while (pos >= 0 && matching(this, this.value.slice(from, pos), from).length <= 1) pos--
    const details = super.remove(pos, toPos)
    details.tailShift += pos - fromPos
    return details
  }
  override get isComplete(): boolean {
    return this.enum.includes(this.value)
  }
}

export type MaskedRangeOptions = Omit<MaskedPatternOptions & Pick<MaskedRange, 'from' | 'to'> & Partial<Pick<MaskedRange, 'maxLength'>>, 'mask'>
const digitsOf = (masked: MaskedRange, bound: number) => String(bound).padStart(masked.maxLength, '0')
/** Takes the whole numbers from one to another. */
export class MaskedRange extends MaskedPattern {
  /** Digits, when they are more than the ones of `to`: zeros fill the start. */
  declare maxLength: number
  declare from: number
  declare to: number
  get _matchFrom(): number {
    return this.maxLength - String(this.from).length
  }
  constructor(opts?: MaskedRangeOptions) {
    super(opts as Any)
  }
  override updateOptions(opts: Partial<MaskedRangeOptions>): void {
    super.updateOptions(opts)
  }
  override _update(opts: Partial<MaskedRangeOptions>): void {
    const { to = this.to || 0, from = this.from || 0, maxLength = this.maxLength || 0, autofix = this.autofix, ...own } = opts as Any
    this.to = to
    this.from = from
    this.maxLength = Math.max(String(to).length, maxLength)
    this.autofix = autofix
    const low = digitsOf(this, from), high = digitsOf(this, to)
    let same = 0
    while (same < high.length && high[same] === low[same]) same++
    own.mask = high.slice(0, same).replace(/0/g, '\\0') + '0'.repeat(this.maxLength - same)
    super._update(own)
  }
  override get isComplete(): boolean {
    return super.isComplete && Boolean(this.value)
  }
  boundaries(str: string): [string, string] {
    const [, blank = '', digits = ''] = str.match(/^(\D*)(\d*)(\D*)/) || []
    const bound = (fill: string) => (digits && fill.repeat(blank.length) + digits).padEnd(this.maxLength, fill)
    return [bound('0'), bound('9')]
  }
  override doPrepareChar(ch: string, flags: AppendFlags = {}): [string, ChangeDetails] {
    const [char, details] = super.doPrepareChar(ch.replace(/\D/g, ''), flags)
    if (!char) details.skip = !this.isComplete
    return [char, details]
  }
  override _appendCharRaw(ch: string, flags: AppendFlags<Any> = {}): ChangeDetails {
    const size = this.value.length
    if (this.autofix && size + 1 <= this.maxLength) {
      const [least, most] = this.boundaries(this.value + ch), low = digitsOf(this, this.from)[size] as string
      if (Number(most) < this.from) return super._appendCharRaw(low, flags)
      if (Number(least) > this.to) {
        if (!flags.tail && this.autofix === 'pad' && size + 1 < this.maxLength) return super._appendCharRaw(low, flags).aggregate(this._appendCharRaw(ch, flags))
        return super._appendCharRaw(digitsOf(this, this.to)[size] as string, flags)
      }
    }
    return super._appendCharRaw(ch, flags)
  }
  override doValidate(flags: AppendFlags): boolean {
    const text = this.value
    if (!/[^0]/.test(text) && text.length <= this._matchFrom) return true
    const [least, most] = this.boundaries(text)
    return this.from <= Number(most) && Number(least) <= this.to && super.doValidate(flags)
  }
  override pad(flags?: AppendFlags): ChangeDetails {
    const details = new ChangeDetails(), { value } = this, missing = this.maxLength - value.length
    if (!missing) return details
    this.reset()
    for (let i = 0; i < missing; i++) details.aggregate(super._appendCharRaw('0', flags))
    for (const char of value.split('')) this._appendCharRaw(char)
    return details
  }
}

export type DateMaskType = DateConstructor
type DateValue = Date | null
declare const defaultPattern: 'd{.}`m{.}`Y'
type RequiredDateOptions = { pattern?: never | typeof defaultPattern; format?: MaskedDate['format']; parse?: MaskedDate['parse'] } | { pattern: MaskedDate['pattern']; format: MaskedDate['format']; parse: MaskedDate['parse'] }
export type MaskedDateOptions = Omit<MaskedPatternOptions<DateValue>, 'mask'> & Partial<Pick<MaskedDate, 'pattern' | 'min' | 'max' | 'autofix'>> & { mask?: string | DateMaskType } & RequiredDateOptions
export class MaskedDate extends MaskedPattern<DateValue> {
  static GET_DEFAULT_BLOCKS: () => { [k: string]: MaskedRangeOptions } = () =>
    ({
      d: { mask: MaskedRange, from: 1, to: 31, maxLength: 2 },
      m: { mask: MaskedRange, from: 1, to: 12, maxLength: 2 },
      Y: { mask: MaskedRange, from: 1900, to: 9999 },
    }) as Any
  static override DEFAULTS = {
    ...MaskedPattern.DEFAULTS,
    mask: Date,
    pattern: 'd{.}`m{.}`Y' as const,
    format: (date: DateValue, _masked: Masked): string => {
      if (!date) return ''
      const two = (part: number) => String(part).padStart(2, '0')
      return [two(date.getDate()), two(date.getMonth() + 1), date.getFullYear()].join('.')
    },
    parse: (str: string, _masked: Masked): DateValue => {
      const [day, month, year] = str.split('.').map(Number) as [number, number, number]
      return new Date(year, month - 1, day)
    },
  }
  static extractPatternOptions(opts: Partial<MaskedDateOptions>): Partial<Omit<MaskedDateOptions, 'mask' | 'pattern'> & { mask: MaskedPatternOptions['mask'] }> {
    const { mask, pattern, ...own } = opts as Any
    return { ...own, mask: isString(mask) ? mask : pattern }
  }

  declare pattern: string
  declare min?: Date
  declare max?: Date
  declare format: (value: DateValue, masked: Masked) => string
  declare parse: (str: string, masked: Masked) => DateValue

  constructor(opts?: MaskedDateOptions) {
    super(MaskedDate.extractPatternOptions({ ...MaskedDate.DEFAULTS, ...opts } as Any) as Any)
  }
  override updateOptions(opts: Partial<MaskedDateOptions> & RequiredDateOptions): void {
    super.updateOptions(opts as Any)
  }
  override _update(opts: Partial<MaskedDateOptions>): void {
    const { mask, pattern, blocks, ...own } = { ...MaskedDate.DEFAULTS, ...opts } as Any
    const parts = { ...MaskedDate.GET_DEFAULT_BLOCKS() } as Record<'d' | 'm' | 'Y', { from: number; to: number }>, { d, m, Y } = parts, { min, max } = opts
    if (min) Y.from = min.getFullYear()
    if (max) Y.to = max.getFullYear()
    if (min && max && Y.from === Y.to) {
      m.from = min.getMonth() + 1
      m.to = max.getMonth() + 1
      if (m.from === m.to) {
        d.from = min.getDate()
        d.to = max.getDate()
      }
    }
    super._update({ ...own, mask: isString(mask) ? mask : pattern, blocks: { ...parts, ...this.blocks, ...blocks } })
  }
  override doValidate(flags: AppendFlags): boolean {
    const { date } = this
    return super.doValidate(flags) && (!this.isComplete || (this.isDateExist(this.value) && date != null && (this.min == null || this.min <= date) && (this.max == null || date <= this.max)))
  }
  isDateExist(str: string): boolean {
    return this.format(this.parse(str, this), this).includes(str)
  }
  get date(): DateValue {
    return this.typedValue
  }
  set date(date: DateValue) {
    this.typedValue = date
  }
  override get typedValue(): DateValue {
    return this.isComplete ? super.typedValue : null
  }
  override set typedValue(value: DateValue) {
    super.typedValue = value
  }
  override maskEquals(mask: Any): boolean {
    return mask === Date || super.maskEquals(mask)
  }
  override optionsIsChanged(opts: Partial<MaskedDateOptions>): boolean {
    return super.optionsIsChanged(MaskedDate.extractPatternOptions(opts) as Any)
  }
}

function choose(masked: MaskedDynamic<Any>, mask: Masked, key: 'value' | 'unmaskedValue' | 'typedValue', value: Any): void {
  mask[key] = value
  masked.currentMask = mask
  masked._applyDispatch()
}

type MaskedDynamicNoRefState = MaskedState & { compiledMasks: MaskedState[] }
export type MaskedDynamicState = MaskedDynamicNoRefState | (MaskedDynamicNoRefState & { currentMaskRef: Masked; currentMask: MaskedState })
export type DynamicMaskType = ExtendFactoryArgOptions<{ expose?: boolean }>[] | ArrayConstructor
export type MaskedDynamicOptions = MaskedOptions<MaskedDynamic, 'dispatch'>
type HandleState = MaskedDynamicState | MaskedState
/** Picks one of many masks as the person writes. */
export class MaskedDynamic<Value = Any> extends Masked<Value> {
  static override DEFAULTS: typeof Masked.DEFAULTS & Pick<MaskedDynamic, 'dispatch'> = {
    ...Masked.DEFAULTS,
    dispatch: (appended, masked, flags, tail) => {
      const { compiledMasks, currentMask } = masked
      if (!compiledMasks.length) return undefined
      const input = masked.rawInputValue
      const end = (mask: Masked) => mask.nearestInputPos(mask.displayValue.length, 'FORCE_LEFT')
      const tried = compiledMasks.map((mask) => {
        const current = currentMask === mask, start = current ? mask.displayValue.length : end(mask)
        if (mask.rawInputValue !== input) {
          mask.reset()
          mask.append(input, { raw: true })
        } else if (!current) mask.remove(start)
        mask.append(appended, masked.currentMaskFlags(flags))
        mask.appendTail(tail)
        return { mask, weight: mask.rawInputValue.length, places: mask.totalInputPositions(0, Math.max(start, end(mask))) }
      })
      // The mask that took most of the text, then the one with most places
      return tried.sort((a, b) => b.weight - a.weight || b.places - a.places)[0]?.mask
    },
  }

  declare mask: DynamicMaskType
  declare currentMask?: Masked | undefined
  /** The mask that speaks for all of them. */
  declare exposeMask?: Masked | undefined
  declare compiledMasks: Masked[]
  declare dispatch: (appended: string, masked: MaskedDynamic, flags: AppendFlags<HandleState>, tail: Text | TailDetails) => Masked | undefined
  declare _overwrite?: this['overwrite']
  declare _eager?: this['eager']
  declare _skipInvalid?: this['skipInvalid']
  declare _autofix?: this['autofix']

  constructor(opts?: MaskedDynamicOptions) {
    super({ ...MaskedDynamic.DEFAULTS, ...opts } as Any)
    this.currentMask = undefined
  }
  override updateOptions(opts: Partial<MaskedDynamicOptions>): void {
    super.updateOptions(opts)
  }
  override _update(opts: Partial<MaskedDynamicOptions>): void {
    super._update(opts)
    if (!('mask' in opts)) return
    this.exposeMask = undefined
    this.compiledMasks = Array.isArray(opts.mask)
      ? opts.mask.map((one) => {
          const { expose, ...own } = normalizeOpts(one as Any) as Any
          const masked = createMask({ overwrite: this._overwrite, eager: this._eager, skipInvalid: this._skipInvalid, ...own }) as Any
          if (expose) this.exposeMask = masked
          return masked
        })
      : []
  }
  override _appendCharRaw(ch: string, flags: AppendFlags<Any> = {}): ChangeDetails {
    const details = this._applyDispatch(ch, flags)
    if (this.currentMask) details.aggregate(this.currentMask._appendChar(ch, this.currentMaskFlags(flags)))
    return details
  }
  _applyDispatch(appended = '', flags: AppendFlags<Any> = {}, tail: Text | TailDetails = ''): ChangeDetails {
    const before = flags.tail ? flags._beforeTailState : undefined
    const oldValue = before != null ? before._value : this.value, input = this.rawInputValue, start = before != null ? before._rawInputValue : input
    const old = this.currentMask, oldState = old?.state, details = new ChangeDetails()
    this.currentMask = this.doDispatch(appended, { ...flags }, tail)
    const { currentMask: current } = this
    if (current && current !== old) {
      // Another mask: it gets what was written so far
      current.reset()
      if (start) {
        current.append(start, { raw: true })
        details.tailShift = current.value.length - oldValue.length
      }
      const rest = input.slice(start.length)
      if (rest) details.tailShift += current.append(rest, { raw: true, tail: true }).tailShift
    } else if (current && oldState) current.state = oldState
    return details
  }
  override _appendPlaceholder(): ChangeDetails {
    const details = this._applyDispatch()
    if (this.currentMask) details.aggregate(this.currentMask._appendPlaceholder())
    return details
  }
  override _appendEager(): ChangeDetails {
    const details = this._applyDispatch()
    if (this.currentMask) details.aggregate(this.currentMask._appendEager())
    return details
  }
  override appendTail(tail: Text | TailDetails): ChangeDetails {
    const details = new ChangeDetails()
    if (tail) details.aggregate(this._applyDispatch('', {}, tail))
    return details.aggregate(this.currentMask ? this.currentMask.appendTail(tail) : super.appendTail(tail))
  }
  currentMaskFlags(flags: AppendFlags<Any>): AppendFlags {
    const before = flags._beforeTailState
    return { ...flags, _beforeTailState: (before?.currentMaskRef === this.currentMask && before?.currentMask) || before }
  }
  doDispatch(appended: string, flags: AppendFlags<Any> = {}, tail: Text | TailDetails = ''): Masked | undefined {
    return this.dispatch(appended, this, flags, tail)
  }
  override doValidate(flags: AppendFlags<Any>): boolean {
    return super.doValidate(flags) && (!this.currentMask || this.currentMask.doValidate(this.currentMaskFlags(flags)))
  }
  override doPrepare(str: string, flags: AppendFlags<Any> = {}): [string, ChangeDetails] {
    const [text, details] = super.doPrepare(str, flags)
    if (!this.currentMask) return [text, details]
    const [own, more] = super.doPrepare(text, this.currentMaskFlags(flags))
    return [own, details.aggregate(more)]
  }
  override doPrepareChar(str: string, flags: AppendFlags<Any> = {}): [string, ChangeDetails] {
    const [text, details] = super.doPrepareChar(str, flags)
    if (!this.currentMask) return [text, details]
    const [own, more] = super.doPrepareChar(text, this.currentMaskFlags(flags))
    return [own, details.aggregate(more)]
  }
  override reset(): void {
    this.currentMask?.reset()
    for (const mask of this.compiledMasks) mask.reset()
  }
  override get value(): string {
    return (this.exposeMask ?? this.currentMask)?.value ?? ''
  }
  override set value(value: string) {
    if (this.exposeMask) choose(this, this.exposeMask, 'value', value)
    else super.value = value
  }
  override get unmaskedValue(): string {
    return (this.exposeMask ?? this.currentMask)?.unmaskedValue ?? ''
  }
  override set unmaskedValue(value: string) {
    if (this.exposeMask) choose(this, this.exposeMask, 'unmaskedValue', value)
    else super.unmaskedValue = value
  }
  override get typedValue(): Value {
    const mask = this.exposeMask ?? this.currentMask
    return mask ? mask.typedValue : ('' as Value)
  }
  override set typedValue(value: Value) {
    if (this.exposeMask) choose(this, this.exposeMask, 'typedValue', value)
    else {
      let text = String(value)
      if (this.currentMask) {
        this.currentMask.typedValue = value
        text = this.currentMask.unmaskedValue
      }
      this.unmaskedValue = text
    }
  }
  override get displayValue(): string {
    return this.currentMask ? this.currentMask.displayValue : ''
  }
  override get isComplete(): boolean {
    return Boolean(this.currentMask?.isComplete)
  }
  override get isFilled(): boolean {
    return Boolean(this.currentMask?.isFilled)
  }
  override remove(fromPos?: number, toPos?: number): ChangeDetails {
    const details = new ChangeDetails()
    return this.currentMask ? details.aggregate(this.currentMask.remove(fromPos, toPos)).aggregate(this._applyDispatch()) : details
  }
  override get state(): MaskedDynamicState {
    return { ...super.state, compiledMasks: this.compiledMasks.map((mask) => mask.state), currentMaskRef: this.currentMask, currentMask: this.currentMask?.state } as Any
  }
  override set state(state: HandleState) {
    const { compiledMasks, currentMaskRef, currentMask, ...own } = state as Any
    if (compiledMasks)
      this.compiledMasks.forEach((mask, index) => {
        mask.state = compiledMasks[index]
      })
    if (currentMaskRef != null) {
      this.currentMask = currentMaskRef
      currentMaskRef.state = currentMask
    }
    super.state = own
  }
  override extractInput(fromPos?: number, toPos?: number, flags?: ExtractFlags): string {
    return this.currentMask ? this.currentMask.extractInput(fromPos, toPos, flags) : ''
  }
  override extractTail(fromPos?: number, toPos?: number): TailDetails {
    return this.currentMask ? this.currentMask.extractTail(fromPos, toPos) : super.extractTail(fromPos, toPos)
  }
  override doCommit(): void {
    this.currentMask?.doCommit()
    super.doCommit()
  }
  override nearestInputPos(cursorPos: number, direction?: Direction): number {
    return this.currentMask ? this.currentMask.nearestInputPos(cursorPos, direction) : super.nearestInputPos(cursorPos, direction)
  }
  get overwrite(): Overwrite {
    return this.currentMask ? this.currentMask.overwrite : this._overwrite
  }
  set overwrite(overwrite: Overwrite) {
    this._overwrite = overwrite
  }
  get eager(): Eager {
    return this.currentMask ? this.currentMask.eager : this._eager
  }
  set eager(eager: Eager) {
    this._eager = eager
  }
  get skipInvalid(): boolean | undefined {
    return this.currentMask ? this.currentMask.skipInvalid : this._skipInvalid
  }
  set skipInvalid(skipInvalid: boolean | undefined) {
    this._skipInvalid = skipInvalid
  }
  get autofix(): Autofix {
    return this.currentMask ? this.currentMask.autofix : this._autofix
  }
  set autofix(autofix: Autofix) {
    this._autofix = autofix
  }
  override maskEquals(mask: Any): boolean {
    if (!Array.isArray(mask)) return super.maskEquals(mask)
    return this.compiledMasks.every((compiled, index) => {
      if (!mask[index]) return false
      const { mask: old, ...own } = mask[index]
      return includes(compiled, own) && compiled.maskEquals(old)
    })
  }
  override typedValueEquals(value: Any): boolean {
    return Boolean(this.currentMask?.typedValueEquals(value))
  }
}

type MaskedDateFactoryOptions = Omit<MaskedDateOptions, 'mask'> & { mask: DateConstructor }
export type FactoryStaticOpts = MaskedDateFactoryOptions | MaskedNumberOptions | MaskedPatternOptions | MaskedDynamicOptions | MaskedRegExpOptions | MaskedFunctionOptions
export type AllFactoryStaticOpts = MaskedDateFactoryOptions & MaskedNumberOptions & MaskedPatternOptions & MaskedDynamicOptions & MaskedRegExpOptions & MaskedFunctionOptions & MaskedEnumOptions & MaskedRangeOptions
export type FactoryStaticReturnMasked<Opts extends FactoryStaticOpts> = Opts extends MaskedDateFactoryOptions
  ? MaskedDate
  : Opts extends MaskedNumberOptions
    ? MaskedNumber
    : Opts extends MaskedPatternOptions
      ? MaskedPattern
      : Opts extends MaskedDynamicOptions
        ? MaskedDynamic
        : Opts extends MaskedRegExpOptions
          ? MaskedRegExp
          : Opts extends MaskedFunctionOptions
            ? MaskedFunction
            : never
type FactoryStaticMaskReturnMasked<Mask extends FactoryStaticOpts['mask']> = Mask extends MaskedDateFactoryOptions['mask']
  ? MaskedDate
  : Mask extends MaskedNumberOptions['mask']
    ? MaskedNumber
    : Mask extends MaskedPatternOptions['mask']
      ? MaskedPattern
      : Mask extends MaskedDynamicOptions['mask']
        ? MaskedDynamic
        : Mask extends MaskedRegExpOptions['mask']
          ? MaskedRegExp
          : Mask extends MaskedFunctionOptions['mask']
            ? MaskedFunction
            : never
type With<Mask, Opts> = { mask: Mask } & Omit<Opts, 'mask'>
export type FactoryInstanceOpts =
  | With<MaskedDate, MaskedDateFactoryOptions>
  | With<MaskedNumber, MaskedNumberOptions>
  | With<MaskedEnum, MaskedEnumOptions>
  | With<MaskedRange, MaskedRangeOptions>
  | With<MaskedRegExp, MaskedRegExpOptions>
  | With<MaskedFunction, MaskedFunctionOptions>
  | With<MaskedPattern, MaskedPatternOptions>
  | With<MaskedDynamic, MaskedDynamicOptions>
  | With<Masked, MaskedOptions>
export type FactoryInstanceReturnMasked<Opts extends FactoryInstanceOpts> = Opts extends { mask: infer M } ? M : never
export type FactoryConstructorOpts =
  | With<typeof MaskedDate, MaskedDateFactoryOptions>
  | With<typeof MaskedNumber, MaskedNumberOptions>
  | With<typeof MaskedEnum, MaskedEnumOptions>
  | With<typeof MaskedRange, MaskedRangeOptions>
  | With<typeof MaskedRegExp, MaskedRegExpOptions>
  | With<typeof MaskedFunction, MaskedFunctionOptions>
  | With<typeof MaskedPattern, MaskedPatternOptions>
  | With<typeof MaskedDynamic, MaskedDynamicOptions>
  | With<typeof Masked, MaskedOptions>
export type FactoryConstructorReturnMasked<Opts extends FactoryConstructorOpts> = Opts extends { mask: typeof MaskedDate }
  ? MaskedDate
  : Opts extends { mask: typeof MaskedNumber }
    ? MaskedNumber
    : Opts extends { mask: typeof MaskedEnum }
      ? MaskedEnum
      : Opts extends { mask: typeof MaskedRange }
        ? MaskedRange
        : Opts extends { mask: typeof MaskedRegExp }
          ? MaskedRegExp
          : Opts extends { mask: typeof MaskedFunction }
            ? MaskedFunction
            : Opts extends { mask: typeof MaskedPattern }
              ? MaskedPattern
              : Opts extends { mask: typeof MaskedDynamic }
                ? MaskedDynamic
                : Masked
export type FactoryOpts = FactoryConstructorOpts | FactoryInstanceOpts | FactoryStaticOpts
export type FactoryArg = Masked | FactoryOpts | FactoryStaticOpts['mask']
export type ExtendFactoryArgOptions<Opts extends { [key: string]: Any }> = Masked | (FactoryOpts & Opts) | FactoryStaticOpts['mask']
type UpdateStaticOpts<Opts extends FactoryStaticOpts> = Opts extends MaskedEnumOptions
  ? MaskedEnumOptions
  : Opts extends MaskedRangeOptions
    ? MaskedRangeOptions
    : Opts extends MaskedDynamicOptions
      ? MaskedDynamicOptions
      : Opts extends MaskedPatternOptions
        ? MaskedPatternOptions
        : Opts extends MaskedDateOptions
          ? MaskedDateOptions
          : Opts extends MaskedNumberOptions
            ? MaskedNumberOptions
            : Opts extends MaskedRegExpOptions
              ? MaskedRegExpOptions
              : Opts extends MaskedFunctionOptions
                ? MaskedFunctionOptions
                : never
type AnyOpts = Record<string, Any>
type UpdateInstanceOpts<M extends Masked> = M extends MaskedRegExp
  ? MaskedRegExpOptions
  : M extends MaskedFunction
    ? MaskedFunctionOptions
    : M extends MaskedDate
      ? MaskedDateOptions
      : M extends MaskedNumber
        ? MaskedNumberOptions
        : M extends MaskedDynamic
          ? MaskedDynamicOptions
          : M extends MaskedRange
            ? MaskedRangeOptions
            : M extends MaskedEnum
              ? MaskedEnumOptions
              : M extends MaskedPattern
                ? MaskedPatternOptions
                : AnyOpts
type UpdateConstructorOpts<Opts extends FactoryConstructorOpts> = Opts extends { mask: typeof MaskedDate }
  ? MaskedDateOptions
  : Opts extends { mask: typeof MaskedNumber }
    ? MaskedNumberOptions
    : Opts extends { mask: typeof MaskedEnum }
      ? MaskedEnumOptions
      : Opts extends { mask: typeof MaskedRange }
        ? MaskedRangeOptions
        : Opts extends { mask: typeof MaskedRegExp }
          ? MaskedRegExpOptions
          : Opts extends { mask: typeof MaskedFunction }
            ? MaskedFunctionOptions
            : Opts extends { mask: typeof MaskedPattern }
              ? MaskedPatternOptions
              : Opts extends { mask: typeof MaskedDynamic }
                ? MaskedDynamicOptions
                : AnyOpts
type UpdateStaticMaskOpts<M extends FactoryStaticOpts['mask']> = M extends MaskedDateFactoryOptions['mask']
  ? MaskedDateOptions
  : M extends MaskedNumberOptions['mask']
    ? MaskedNumberOptions
    : M extends MaskedPatternOptions['mask']
      ? MaskedPatternOptions
      : M extends MaskedDynamicOptions['mask']
        ? MaskedDynamicOptions
        : M extends MaskedRegExpOptions['mask']
          ? MaskedRegExpOptions
          : M extends MaskedFunctionOptions['mask']
            ? MaskedFunctionOptions
            : never
export type UpdateOpts<Opts extends FactoryArg> = Partial<Opts extends Masked ? UpdateInstanceOpts<Opts> : Opts extends FactoryStaticOpts['mask'] ? UpdateStaticMaskOpts<Opts> : Opts extends FactoryStaticOpts ? UpdateStaticOpts<Opts> : Opts extends FactoryInstanceOpts ? UpdateInstanceOpts<Opts['mask']> : Opts extends FactoryConstructorOpts ? UpdateConstructorOpts<Opts> : AnyOpts>
export type FactoryReturnMasked<Opts extends FactoryArg> = Opts extends Masked ? Opts : Opts extends FactoryStaticOpts['mask'] ? FactoryStaticMaskReturnMasked<Opts> : Opts extends FactoryConstructorOpts ? FactoryConstructorReturnMasked<Opts> : Opts extends FactoryInstanceOpts ? FactoryInstanceReturnMasked<Opts> : Opts extends FactoryStaticOpts ? FactoryStaticReturnMasked<Opts> : never
type MaskedClassOf<M extends Masked> = M extends MaskedDate
  ? typeof MaskedDate
  : M extends MaskedNumber
    ? typeof MaskedNumber
    : M extends MaskedEnum
      ? typeof MaskedEnum
      : M extends MaskedRange
        ? typeof MaskedRange
        : M extends MaskedRegExp
          ? typeof MaskedRegExp
          : M extends MaskedFunction
            ? typeof MaskedFunction
            : M extends MaskedPattern
              ? typeof MaskedPattern
              : M extends MaskedDynamic
                ? typeof MaskedDynamic
                : Any
type NormalizedMaskedOpts<Opts extends Masked> = Omit<Opts, 'mask'> & { _mask: Opts; mask: MaskedClassOf<Opts> }
export type NormalizedOpts<Opts extends FactoryArg> = Opts extends FactoryStaticOpts['mask'] ? { mask: Opts } : Opts extends Masked ? NormalizedMaskedOpts<Opts> : Opts extends FactoryInstanceOpts ? Omit<Opts['mask'], `_${string}` | 'mask'> & NormalizedMaskedOpts<Opts['mask']> : Opts extends FactoryStaticOpts | FactoryConstructorOpts ? Opts : { mask: Opts }

/** The class for a mask. */
function maskedClass(mask: Any): Any {
  if (mask == null) throw new Error('mask property should be defined')
  if (mask instanceof RegExp) return MaskedRegExp
  if (isString(mask)) return MaskedPattern
  if (mask === Date) return MaskedDate
  if (mask === Number) return MaskedNumber
  if (Array.isArray(mask) || mask === Array) return MaskedDynamic
  if (mask.prototype instanceof Masked) return mask
  if (mask instanceof Masked) return mask.constructor
  if (mask instanceof Function) return MaskedFunction
  console.warn('Mask not found for mask', mask)
  return Masked
}
export function normalizeOpts<Opts extends FactoryArg>(opts: Opts): NormalizedOpts<Opts> {
  const given = opts as Any
  if (!given) throw new Error('Options in not defined')
  if (given.prototype instanceof Masked) return { mask: given } as Any
  const { mask, ...own }: Any = given instanceof Masked ? { mask: given } : isObject(given) && given.mask instanceof Masked ? given : {}
  if (mask) return { ...Object.fromEntries(Object.entries(mask).filter(([key]) => !key.startsWith('_'))), mask: mask.constructor, _mask: mask.mask, ...own }
  return (isObject(given) ? { ...(opts as AnyOpts) } : { mask: given }) as Any
}
/** Makes the mask that fits the options. */
export function createMask<Opts extends FactoryArg>(opts: Opts): FactoryReturnMasked<Opts> {
  if (opts instanceof Masked) return opts as Any
  const { _mask, ...own } = normalizeOpts(opts) as Any, Class = maskedClass(own.mask)
  if (own.mask === Class) delete own.mask
  if (_mask) own.mask = _mask
  return new Class(own)
}

export const PIPE_TYPE = { MASKED: 'value', UNMASKED: 'unmaskedValue', TYPED: 'typedValue' } as const
type PipeType = (typeof PIPE_TYPE)[keyof typeof PIPE_TYPE]
type TypedValueOf<Opts extends FactoryArg, Type extends PipeType> = Type extends 'value' | 'unmaskedValue' ? string : FactoryReturnMasked<Opts>['typedValue']
/** A function that turns a value of one kind into another, through a mask. */
export function createPipe<Arg extends FactoryArg, From extends PipeType = 'value', To extends PipeType = 'value'>(arg: Arg, from = 'value' as From, to = 'value' as To): (value: TypedValueOf<Arg, From>) => TypedValueOf<Arg, To> {
  const masked = createMask(arg) as Masked
  return (value) =>
    masked.runIsolated((mask: Any) => {
      mask[from] = value
      return mask[to]
    })
}
export function pipe<Arg extends FactoryArg, From extends PipeType = 'value', To extends PipeType = 'value'>(value: TypedValueOf<Arg, From>, mask: Arg, from?: From, to?: To): TypedValueOf<Arg, To> {
  return createPipe(mask, from, to)(value)
}

export type EventHandlers = Record<'selectionChange' | 'input' | 'drop' | 'click' | 'focus' | 'commit', (...args: Any[]) => void> & { undo?: (...args: Any[]) => void; redo?: (...args: Any[]) => void }
/** What a mask needs from the thing that shows it. */
export abstract class MaskElement {
  abstract _unsafeSelectionStart: number | null
  abstract _unsafeSelectionEnd: number | null
  abstract value: string
  abstract _unsafeSelect(start: number, end: number): void
  abstract bindEvents(handlers: EventHandlers): void
  abstract unbindEvents(): void
  // Fields such as email have no selection and may throw
  get selectionStart(): number {
    let start: number | null | undefined
    try {
      start = this._unsafeSelectionStart
    } catch {}
    return start ?? this.value.length
  }
  get selectionEnd(): number {
    let end: number | null | undefined
    try {
      end = this._unsafeSelectionEnd
    } catch {}
    return end ?? this.value.length
  }
  select(start: number, end: number): void {
    if (start == null || end == null || (start === this.selectionStart && end === this.selectionEnd)) return
    try {
      this._unsafeSelect(start, end)
    } catch {}
  }
  get isActive(): boolean {
    return false
  }
}

export abstract class HTMLMaskElement extends MaskElement {
  declare input: HTMLElement
  declare _handlers: EventHandlers
  declare _listeners: [string, (event: Any) => void][]

  constructor(input: HTMLElement) {
    super()
    this.input = input
    this._listeners = []
  }
  get rootElement(): Document {
    return (this.input.getRootNode?.() ?? document) as Document
  }
  override get isActive(): boolean {
    return this.input === this.rootElement.activeElement
  }
  bindEvents(handlers: EventHandlers): void {
    this._handlers = handlers
    this._listeners = [
      ['keydown', (event) => this._onKeydown(event)],
      ['input', (event) => this._onInput(event)],
      ['beforeinput', (event) => this._onBeforeinput(event)],
      ['compositionend', (event) => this._onCompositionEnd(event)],
      ['drop', handlers.drop],
      ['click', handlers.click],
      ['focus', handlers.focus],
      ['blur', handlers.commit],
    ]
    for (const [name, listener] of this._listeners) this.input.addEventListener(name, listener)
  }
  #run(kind: 'undo' | 'redo', event: Event): void {
    event.preventDefault()
    this._handlers[kind]?.(event)
  }
  _onKeydown(event: KeyboardEvent): void {
    const { undo, redo } = this._handlers, z = event.keyCode === 90, command = event.metaKey || event.ctrlKey
    if (redo && ((z && event.shiftKey && command) || (event.keyCode === 89 && event.ctrlKey))) this.#run('redo', event)
    else if (undo && z && command) this.#run('undo', event)
    else if (!event.isComposing) this._handlers.selectionChange(event)
  }
  _onBeforeinput(event: InputEvent): void {
    if (event.inputType === 'historyUndo' && this._handlers.undo) this.#run('undo', event)
    else if (event.inputType === 'historyRedo' && this._handlers.redo) this.#run('redo', event)
  }
  _onCompositionEnd(event: CompositionEvent): void {
    this._handlers.input(event)
  }
  _onInput(event: InputEvent): void {
    if (!event.isComposing) this._handlers.input(event)
  }
  unbindEvents(): void {
    for (const [name, listener] of this._listeners) this.input.removeEventListener(name, listener)
    this._listeners = []
    this._handlers = {} as Any
  }
}

export type InputElement = HTMLTextAreaElement | HTMLInputElement
export class HTMLInputMaskElement extends HTMLMaskElement {
  declare input: InputElement
  constructor(input: InputElement) {
    super(input)
    this.input = input
  }
  get _unsafeSelectionStart(): number | null {
    return this.input.selectionStart ?? this.value.length
  }
  get _unsafeSelectionEnd(): number | null {
    return this.input.selectionEnd
  }
  _unsafeSelect(start: number, end: number): void {
    this.input.setSelectionRange(start, end)
  }
  get value(): string {
    return this.input.value
  }
  set value(value: string) {
    this.input.value = value
  }
}

export class HTMLContenteditableMaskElement extends HTMLMaskElement {
  #offset(pick: (...offsets: number[]) => number): number | null {
    const selection = this.rootElement.getSelection?.()
    return selection ? pick(selection.anchorOffset, selection.focusOffset) : null
  }
  get _unsafeSelectionStart(): number | null {
    return this.#offset(Math.min)
  }
  get _unsafeSelectionEnd(): number | null {
    return this.#offset(Math.max)
  }
  _unsafeSelect(start: number, end: number): void {
    const root = this.rootElement, range = root.createRange?.(), selection = root.getSelection?.()
    if (!range) return
    range.setStart(this.input.firstChild || this.input, start)
    range.setEnd(this.input.lastChild || this.input, end)
    selection?.removeAllRanges()
    selection?.addRange(range)
  }
  get value(): string {
    return this.input.textContent || ''
  }
  set value(value: string) {
    this.input.textContent = value
  }
}

type InputHistoryState = { unmaskedValue: string; selection: Selection }
class InputHistory {
  static MAX_LENGTH = 100
  states: InputHistoryState[] = []
  currentIndex = 0
  get currentState(): InputHistoryState | undefined {
    return this.states[this.currentIndex]
  }
  get isEmpty(): boolean {
    return this.states.length === 0
  }
  push(state: InputHistoryState): void {
    // A new change drops the ones that were undone
    if (this.currentIndex < this.states.length - 1) this.states.length = this.currentIndex + 1
    this.states.push(state)
    if (this.states.length > InputHistory.MAX_LENGTH) this.states.shift()
    this.currentIndex = this.states.length - 1
  }
  go(steps: number): InputHistoryState | undefined {
    this.currentIndex = Math.min(Math.max(this.currentIndex + steps, 0), this.states.length - 1)
    return this.currentState
  }
  undo(): InputHistoryState | undefined {
    return this.go(-1)
  }
  redo(): InputHistoryState | undefined {
    return this.go(1)
  }
  clear(): void {
    this.states.length = 0
    this.currentIndex = 0
  }
}

/** What the browser changed in the field: where, how much went and what came. */
function readAction(value: string, cursor: number, oldValue: string, selection: Selection): [start: number, removed: number, inserted: string, direction: Direction] {
  let cursorPos = cursor
  const start = () => Math.min(cursorPos, selection.start)
  // The start may have changed too: autofill and other ways to write
  while (value.slice(0, start()) !== oldValue.slice(0, start())) selection.start--
  if (cursorPos - start())
    while (value.slice(cursorPos) !== oldValue.slice(selection.end)) {
      if (value.length - cursorPos < oldValue.length - selection.end) selection.end++
      else cursorPos++
    }
  const from = start(), size = cursorPos - from
  const count = Math.max(selection.end - from || oldValue.length - value.length, 0)
  const direction = !count || size ? 'NONE' : (selection.end === cursorPos || selection.start === cursorPos) && selection.end === selection.start ? 'RIGHT' : 'LEFT'
  return [from, oldValue.slice(from, from + count).length, value.substr(from, size), direction]
}

export type InputMaskElement = MaskElement | InputElement | HTMLElement
type InputMaskEventListener = (e?: InputEvent) => void
/** Keeps a field and its mask in step. */
export class InputMask<Opts extends FactoryArg = Record<string, unknown>> {
  declare el: MaskElement
  declare masked: FactoryReturnMasked<Opts>
  declare _listeners: Record<string, InputMaskEventListener[]>
  declare _value: string
  declare _changingCursorPos: number
  declare _unmaskedValue: string
  declare _rawInputValue: string
  declare _selection: Selection
  declare _cursorChanging?: ReturnType<typeof setTimeout>
  declare _historyChanging?: boolean
  declare _inputEvent?: InputEvent
  declare history: InputHistory

  constructor(el: InputMaskElement, opts: Opts) {
    this.el = el instanceof MaskElement ? el : el.isContentEditable && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA' ? new HTMLContenteditableMaskElement(el) : new HTMLInputMaskElement(el as InputElement)
    this.masked = createMask(opts)
    this._listeners = {}
    this._value = ''
    this._unmaskedValue = ''
    this._rawInputValue = ''
    this.history = new InputHistory()
    for (const name of ['_saveSelection', '_onInput', '_onChange', '_onDrop', '_onFocus', '_onClick', '_onUndo', '_onRedo', 'alignCursor', 'alignCursorFriendly'] as const) (this as Any)[name] = this[name].bind(this)
    this._bindEvents()
    this.updateValue()
    this._onChange()
  }
  get #mask(): Masked {
    return this.masked as Any
  }
  maskEquals(mask: Any): boolean {
    return mask == null || this.#mask?.maskEquals(mask)
  }
  get mask(): FactoryReturnMasked<Opts>['mask'] {
    return this.#mask.mask as Any
  }
  set mask(mask: Any) {
    // The class of the mask is not a pattern: there is nothing to change
    if (this.maskEquals(mask) || this.#mask.constructor === mask) return
    if (!(mask instanceof Masked) && this.#mask.constructor === maskedClass(mask)) {
      this.#mask.updateOptions({ mask })
      return
    }
    const masked = (mask instanceof Masked ? mask : createMask({ mask } as Any)) as Masked
    masked.unmaskedValue = this.#mask.unmaskedValue
    this.masked = masked as Any
  }
  get value(): string {
    return this._value
  }
  set value(value: string) {
    if (this.value === value) return
    this.#mask.value = value
    this.updateControl('auto')
  }
  get unmaskedValue(): string {
    return this._unmaskedValue
  }
  set unmaskedValue(value: string) {
    if (this.unmaskedValue === value) return
    this.#mask.unmaskedValue = value
    this.updateControl('auto')
  }
  get rawInputValue(): string {
    return this._rawInputValue
  }
  set rawInputValue(value: string) {
    if (this.rawInputValue === value) return
    this.#mask.rawInputValue = value
    this.updateControl()
    this.alignCursor()
  }
  get typedValue(): FactoryReturnMasked<Opts>['typedValue'] {
    return this.#mask.typedValue
  }
  set typedValue(value: FactoryReturnMasked<Opts>['typedValue']) {
    if (this.#mask.typedValueEquals(value)) return
    this.#mask.typedValue = value
    this.updateControl('auto')
  }
  get displayValue(): string {
    return this.#mask.displayValue
  }
  _bindEvents(): void {
    this.el.bindEvents({ selectionChange: this._saveSelection, input: this._onInput, drop: this._onDrop, click: this._onClick, focus: this._onFocus, commit: this._onChange, undo: this._onUndo, redo: this._onRedo })
  }
  _unbindEvents(): void {
    this.el?.unbindEvents()
  }
  _fireEvent(ev: string, e?: InputEvent): void {
    this._listeners[ev]?.forEach((listener) => {
      listener(e)
    })
  }
  get selectionStart(): number {
    return this._cursorChanging ? this._changingCursorPos : this.el.selectionStart
  }
  get cursorPos(): number {
    return this._cursorChanging ? this._changingCursorPos : this.el.selectionEnd
  }
  set cursorPos(pos: number) {
    if (!this.el?.isActive) return
    this.el.select(pos, pos)
    this._saveSelection()
  }
  _saveSelection(): void {
    if (this.displayValue !== this.el.value) console.warn('Element value was changed outside of mask. Syncronize mask using `mask.updateValue()` to work properly.')
    this._selection = { start: this.selectionStart, end: this.cursorPos }
  }
  /** The field was changed by the page: the mask reads it. */
  updateValue(): void {
    this.#mask.value = this.el.value
    this._value = this.#mask.value
    this._unmaskedValue = this.#mask.unmaskedValue
    this._rawInputValue = this.#mask.rawInputValue
  }
  /** The mask was changed: the field shows it and the page is told. */
  updateControl(cursorPos?: number | 'auto'): void {
    const { unmaskedValue, value, rawInputValue } = this.#mask, { displayValue } = this
    const changed = this.unmaskedValue !== unmaskedValue || this.value !== value || this._rawInputValue !== rawInputValue
    this._unmaskedValue = unmaskedValue
    this._value = value
    this._rawInputValue = rawInputValue
    if (this.el.value !== displayValue) this.el.value = displayValue
    if (cursorPos === 'auto') this.alignCursor()
    else if (cursorPos != null) this.cursorPos = cursorPos
    if (changed) this._fireChangeEvents()
    if (!this._historyChanging && (changed || this.history.isEmpty)) this.history.push({ unmaskedValue, selection: { start: this.selectionStart, end: this.cursorPos } })
  }
  updateOptions(opts: UpdateOpts<Opts>): void {
    const { mask, ...own } = opts as Any
    const other = !this.maskEquals(mask), changed = this.#mask.optionsIsChanged(own)
    if (other) this.mask = mask
    if (changed) this.#mask.updateOptions(own)
    if (other || changed) this.updateControl()
  }
  updateCursor(cursorPos: number): void {
    if (cursorPos == null) return
    this.cursorPos = cursorPos
    this._delayUpdateCursor(cursorPos)
  }
  /** Phones move the cursor after the event: it is put back a little later. */
  _delayUpdateCursor(cursorPos: number): void {
    this._abortUpdateCursor()
    this._changingCursorPos = cursorPos
    this._cursorChanging = setTimeout(() => {
      if (!this.el) return
      this.cursorPos = this._changingCursorPos
      this._abortUpdateCursor()
    }, 10)
  }
  _fireChangeEvents(): void {
    this._fireEvent('accept', this._inputEvent)
    if (this.#mask.isComplete) this._fireEvent('complete', this._inputEvent)
  }
  _abortUpdateCursor(): void {
    if (!this._cursorChanging) return
    clearTimeout(this._cursorChanging)
    delete this._cursorChanging
  }
  alignCursor(): void {
    this.cursorPos = this.#mask.nearestInputPos(this.#mask.nearestInputPos(this.cursorPos, 'LEFT'))
  }
  alignCursorFriendly(): void {
    if (this.selectionStart === this.cursorPos) this.alignCursor()
  }
  on(ev: string, handler: InputMaskEventListener): this {
    this._listeners[ev] ??= []
    this._listeners[ev].push(handler)
    return this
  }
  off(ev: string, handler?: InputMaskEventListener): this {
    const list = this._listeners[ev]
    if (list && !handler) delete this._listeners[ev]
    else if (list && handler) {
      const index = list.indexOf(handler)
      if (index >= 0) list.splice(index, 1)
    }
    return this
  }
  _onInput(e: InputEvent): void {
    this._inputEvent = e
    this._abortUpdateCursor()
    const masked = this.#mask, [start, removed, inserted, removing] = readAction(this.el.value, this.cursorPos, this.displayValue, this._selection)
    const oldRaw = masked.rawInputValue, { offset } = masked.splice(start, removed, inserted, removing, { input: true, raw: true })
    // The cursor keeps the direction only when nothing that the person wrote went away
    const direction = oldRaw === masked.rawInputValue ? removing : 'NONE'
    let cursorPos = masked.nearestInputPos(start + offset, direction)
    if (direction !== 'NONE') cursorPos = masked.nearestInputPos(cursorPos, 'NONE')
    this.updateControl(cursorPos)
    delete this._inputEvent
  }
  _onChange(): void {
    if (this.displayValue !== this.el.value) this.updateValue()
    this.#mask.doCommit()
    this.updateControl()
    this._saveSelection()
  }
  _onDrop(ev: Event): void {
    ev.preventDefault()
    ev.stopPropagation()
  }
  _onFocus(_ev: Event): void {
    this.alignCursorFriendly()
  }
  _onClick(_ev: Event): void {
    this.alignCursorFriendly()
  }
  _onUndo(): void {
    this._applyHistoryState(this.history.undo())
  }
  _onRedo(): void {
    this._applyHistoryState(this.history.redo())
  }
  _applyHistoryState(state: InputHistoryState | undefined): void {
    if (!state) return
    this._historyChanging = true
    this.unmaskedValue = state.unmaskedValue
    this.el.select(state.selection.start, state.selection.end)
    this._saveSelection()
    this._historyChanging = false
  }
  destroy(): void {
    this._unbindEvents()
    ;(this._listeners as Any).length = 0
    delete (this as Any).el
  }
}

function attach<Opts extends FactoryArg>(el: InputMaskElement, opts: Opts): InputMask<Opts> {
  return new IMask.InputMask(el, opts)
}
/** Puts a mask on a field. */
const IMask = /* @__PURE__ */ Object.assign(attach, { InputMask, createMask, Masked, MaskedPattern, RepeatBlock, MaskedDate, MaskedDynamic, MaskedEnum, MaskedRange, MaskedNumber, MaskedFunction, MaskedRegExp, ChangeDetails, MaskElement, HTMLMaskElement, HTMLContenteditableMaskElement, createPipe, pipe, PIPE_TYPE })
export default IMask
