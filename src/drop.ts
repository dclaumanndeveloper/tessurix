// Files that the visitor drops, pastes or chooses.
import { type Attrs, effect, type Readable, signal } from './runtime.js'

// biome-ignore lint/suspicious/noExplicitAny: events of React and of the browser
type Any = any
/** Types and their extensions: { 'image/*': ['.png', '.jpg'] }. */
export interface Accept {
  [type: string]: string | readonly string[]
}
export interface AcceptGroup {
  description?: string | undefined
  accept: Accept
}
export interface FileWithPath extends File {
  /** With the folders, when the visitor drops one. */
  readonly path?: string
  readonly relativePath?: string
  readonly handle?: FileSystemFileHandle
}
export enum ErrorCode {
  FileInvalidType = 'file-invalid-type',
  FileTooLarge = 'file-too-large',
  FileTooSmall = 'file-too-small',
  TooManyFiles = 'too-many-files',
}
export interface FileError {
  message: string
  code: ErrorCode | string
}
export interface FileRejection {
  file: FileWithPath
  errors: readonly FileError[]
}
export interface DragFileRejection {
  file: FileWithPath | DataTransferItem
  errors: readonly FileError[]
}
export type ValidatorResult = FileError | readonly FileError[] | null
/** event is null for files of the window of the system. */
export type DropCallback = (accepted: Any[], rejections: FileRejection[], event: Any) => void
export interface DropOptions {
  accept?: Accept | AcceptGroup[] | undefined
  /** In bytes. */
  minSize?: number | undefined
  maxSize?: number | undefined
  /** 0 is without a limit. */
  maxFiles?: number | undefined
  multiple?: boolean | undefined
  disabled?: boolean | undefined
  noClick?: boolean | undefined
  noKeyboard?: boolean | undefined
  noDrag?: boolean | undefined
  noPaste?: boolean | undefined
  noDragEventsBubbling?: boolean | undefined
  /** A file dropped outside does not open in place of the page. Default: true. */
  preventDropOnDocument?: boolean | undefined
  autoFocus?: boolean | undefined
  onDrop?: DropCallback | undefined
  onDropAccepted?: ((files: Any[], event: Any) => void) | undefined
  onDropRejected?: ((rejections: FileRejection[], event: Any) => void) | undefined
  onDragEnter?: ((event: Any) => void) | undefined
  onDragOver?: ((event: Any) => void) | undefined
  onDragLeave?: ((event: Any) => void) | undefined
  onFileDialogOpen?: (() => void) | undefined
  onFileDialogCancel?: (() => void) | undefined
  onError?: ((error: Error) => void) | undefined
  getFilesFromEvent?: ((event: Any) => Promise<(File | DataTransferItem)[]>) | undefined
  /** null when the file is good. */
  validator?: ((file: Any) => ValidatorResult | Promise<ValidatorResult>) | undefined
  getErrorMessage?: ((error: FileError, file: File) => string) | undefined
  useFsAccessApi?: boolean | undefined
}
export interface DropState {
  isFocused: boolean
  /** Something is over the element. */
  isDragActive: boolean
  isDragAccept: boolean
  isDragReject: boolean
  /** Only the validator can tell, after the drop. */
  isDragUnknown: boolean
  /** Files are over the page, in any place. */
  isDragGlobal: boolean
  isFileDialogActive: boolean
  /** The files are being read or checked. */
  isProcessing: boolean
  acceptedFiles: readonly FileWithPath[]
  fileRejections: readonly FileRejection[]
  dragFileRejections: readonly DragFileRejection[]
}
const calm = { isDragActive: false, isDragAccept: false, isDragReject: false, isDragUnknown: false, dragFileRejections: [] as readonly DragFileRejection[] }
const first: DropState = { ...calm, isFocused: false, isDragGlobal: false, isFileDialogActive: false, isProcessing: false, acceptedFiles: [], fileRejections: [] }

// ---- what is accepted
const listOf = (extensions: string | readonly string[]): readonly string[] => (typeof extensions === 'string' ? [extensions] : (extensions ?? []))
const groupsOf = (accept: DropOptions['accept']): readonly AcceptGroup[] => (Array.isArray(accept) ? accept.filter((group) => group?.accept) : accept ? [{ accept: accept as Accept }] : [])
const isExtension = (text: string) => /^.*\.\w+$/.test(text)
const isType = (text: string) => /^(audio|video|image|text|application)\/\*$|\w+\/[-+.\w]+/.test(text)
/** The value of <input accept>. In narrow, the extensions say more than image/*. */
export function acceptText(accept: DropOptions['accept'], narrow = false): string | undefined {
  if (!accept) return undefined
  const all = new Map<string, Set<string>>()
  for (const group of groupsOf(accept)) for (const [type, extensions] of Object.entries(group.accept)) all.set(type, new Set([...(all.get(type) ?? []), ...listOf(extensions)]))
  return [...all]
    .flatMap(([type, extensions]) => (narrow && type.endsWith('/*') && [...extensions].some(isExtension) ? [...extensions] : [type, ...extensions]))
    .filter((text) => isType(text) || isExtension(text))
    .join(',')
}
/** Does the file fit in <input accept>? */
export function matchesAccept({ name = '', type = '' }: { name?: string; type?: string }, accept: string | undefined): boolean {
  if (!accept) return true
  const kind = type.toLowerCase()
  return accept.split(',').some((text) => {
    const wanted = text.trim().toLowerCase()
    if (wanted.startsWith('.')) return name.toLowerCase().endsWith(wanted)
    return wanted.endsWith('/*') ? kind.split('/')[0] === wanted.slice(0, -2) : kind === wanted
  })
}
const units = ['byte', 'KB', 'MB', 'GB', 'TB', 'PB']
function sizeText(bytes: number) {
  const step = Math.min(bytes < 1024 ? 0 : Math.floor(Math.log2(bytes) / 10), units.length - 1)
  return Number((bytes / 1024 ** step).toFixed(2)) + ' ' + units[step] + (step === 0 && bytes !== 1 ? 's' : '')
}
const tooMany: FileError = { code: ErrorCode.TooManyFiles, message: 'Too many files' }
type Item = FileWithPath | DataTransferItem
function errorsOf(item: Item, accept: string | undefined, { minSize = 0, maxSize = Number.POSITIVE_INFINITY }: DropOptions): FileError[] {
  const errors: FileError[] = []
  // While dragging, some browsers do not say the type of the file.
  const hidden = item.type === 'application/x-moz-file' || (item.type === '' && 'getAsFile' in item)
  if (!hidden && !matchesAccept(item as File, accept)) {
    const names = (accept ?? '').split(',')
    errors.push({ code: ErrorCode.FileInvalidType, message: 'File type must be ' + (names.length > 1 ? 'one of ' : '') + names.join(', ') })
  }
  const { size } = item as File
  if (size > maxSize) errors.push({ code: ErrorCode.FileTooLarge, message: 'File is larger than ' + sizeText(maxSize) })
  else if (size < minSize) errors.push({ code: ErrorCode.FileTooSmall, message: 'File is smaller than ' + sizeText(minSize) })
  return errors
}
const limitOf = ({ multiple = true, maxFiles = 0 }: DropOptions) => (multiple ? maxFiles || Number.POSITIVE_INFINITY : 1)

// ---- the files of an event
const types: Record<string, string> = {
  ...{ avif: 'image/avif', heic: 'image/heic', heif: 'image/heif', jxl: 'image/jxl', psd: 'image/vnd.adobe.photoshop', svg: 'image/svg+xml', webp: 'image/webp' },
  ...{ flac: 'audio/flac', m4a: 'audio/mp4', oga: 'audio/ogg', opus: 'audio/opus', avi: 'video/x-msvideo', m4v: 'video/x-m4v', mkv: 'video/x-matroska', mov: 'video/quicktime' },
  ...{ css: 'text/css', csv: 'text/csv', htm: 'text/html', html: 'text/html', ics: 'text/calendar', md: 'text/markdown', markdown: 'text/markdown', mdx: 'text/mdx', tsv: 'text/tab-separated-values', txt: 'text/plain', vtt: 'text/vtt', yaml: 'text/yaml', yml: 'text/yaml', xml: 'text/xml' },
  ...{ '7z': 'application/x-7z-compressed', epub: 'application/epub+zip', geojson: 'application/geo+json', gz: 'application/gzip', js: 'text/javascript', json: 'application/json', jsonl: 'application/jsonl', mjs: 'text/javascript', parquet: 'application/vnd.apache.parquet', pdf: 'application/pdf', rar: 'application/vnd.rar', rtf: 'application/rtf', sql: 'application/sql', tar: 'application/x-tar', toml: 'application/toml', wasm: 'application/wasm', zip: 'application/zip' },
  ...{ doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odp: 'application/vnd.oasis.opendocument.presentation', ods: 'application/vnd.oasis.opendocument.spreadsheet', odt: 'application/vnd.oasis.opendocument.text', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
}
const put = (file: File, key: string, value: unknown) => Object.defineProperty(file, key, { value, enumerable: true, configurable: true })
function named(file: File, path?: string, handle?: FileSystemHandle): FileWithPath {
  const place = path ?? (file.webkitRelativePath || './' + file.name)
  if (typeof (file as FileWithPath).path !== 'string') put(file, 'path', place)
  put(file, 'relativePath', place)
  if (handle) put(file, 'handle', handle)
  const type = file.type ? undefined : types[/\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '']
  if (type) put(file, 'type', type)
  return file
}
async function filesIn(entry: FileSystemEntry): Promise<FileWithPath[]> {
  if (!entry.isDirectory) return [named(await new Promise<File>((good, bad) => (entry as FileSystemFileEntry).file(good, bad)), entry.fullPath)]
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  const found: Promise<FileWithPath[]>[] = []
  // The browser gives a few at a time.
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((good, bad) => reader.readEntries(good, bad))
    if (!some.length) return (await Promise.all(found)).flat()
    found.push(...some.map(filesIn))
  }
}
async function filesOf(item: DataTransferItem): Promise<FileWithPath[]> {
  // The browser only answers these before the first pause.
  const entry = item.webkitGetAsEntry?.()
  const file = item.getAsFile()
  const later = item as DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> }
  const handle = isSecureContext ? later.getAsFileSystemHandle?.().catch(() => null) : undefined
  if (entry?.isDirectory) return filesIn(entry)
  if (!file) throw new Error('DataTransferItem is not a file')
  return [named(file, entry?.fullPath, (await handle) ?? undefined)]
}
const isFile = ({ kind }: DataTransferItem) => kind === 'file'
/** The files of a drop, of a paste, of an <input>, or of the window of the system. While dragging, only their types are known. */
export async function filesFrom(event: Any): Promise<(FileWithPath | DataTransferItem)[]> {
  if (Array.isArray(event)) return Promise.all((event as FileSystemFileHandle[]).map(async (handle) => named(await handle.getFile(), undefined, handle)))
  const visible = (files: FileWithPath[]) => files.filter(({ name }) => name !== '.DS_Store' && name !== 'Thumbs.db')
  const { dataTransfer, clipboardData, type } = event as { dataTransfer?: DataTransfer; clipboardData?: DataTransfer; type: string }
  if (dataTransfer) {
    const items = [...(dataTransfer.items ?? [])].filter(isFile)
    if (type !== 'drop') return items
    return visible((await Promise.all(items.map(filesOf))).flat())
  }
  if (clipboardData) {
    const items = [...clipboardData.items].filter(isFile).flatMap((item) => item.getAsFile() ?? [])
    return visible((items.length ? items : [...clipboardData.files]).map((file) => named(file)))
  }
  return [...((event.target as HTMLInputElement | null)?.files ?? [])].map((file) => named(file))
}
function hasFiles(event: Any): boolean {
  const data = (event.dataTransfer ?? event.clipboardData) as DataTransfer | undefined
  if (!data) return !!event.target?.files
  return [...data.types].some((type) => type === 'Files' || type === 'application/x-moz-file') || [...(data.items ?? [])].some(isFile)
}
const isStopped = (event: Any): boolean => event.isPropagationStopped?.() ?? event.cancelBubble ?? false

// ---- files over the page
const over = { active: false, targets: new Set<Node>(), watchers: new Set<() => void>() }
function setOver(active: boolean) {
  if (!active) over.targets.clear()
  if (over.active === active) return
  over.active = active
  for (const notify of [...over.watchers]) notify()
}
const entering = (event: DragEvent) => {
  if (!hasFiles(event)) return
  if (event.target) over.targets.add(event.target as Node)
  setOver(true)
}
const leaving = (event: DragEvent) => {
  over.targets.delete(event.target as Node)
  for (const target of over.targets) if (!target.isConnected) over.targets.delete(target)
  if (!over.targets.size) setOver(false)
}
const ended = () => setOver(false)
function watchPage(notify: () => void) {
  const change = (name: 'addEventListener' | 'removeEventListener') => {
    document[name]('dragenter', entering as EventListener, true)
    document[name]('dragleave', leaving as EventListener, true)
    document[name]('drop', ended, true)
    document[name]('dragend', ended, true)
  }
  if (!over.watchers.size) change('addEventListener')
  over.watchers.add(notify)
  return () => {
    over.watchers.delete(notify)
    if (over.watchers.size) return
    change('removeEventListener')
    setOver(false)
  }
}

// ---- the place for the files
export interface DropPlace {
  state: () => DropState
  subscribe: (notify: () => void) => () => void
  /** The listeners of the page, while the element is on it. */
  start: () => () => void
  root: { current: HTMLElement | null }
  input: { current: HTMLInputElement | null }
  open: () => void
  removeFile: (file: File) => void
  clearFiles: () => void
  /** For the element and for the <input>. */
  on: Record<'keyDown' | 'focus' | 'blur' | 'click' | 'dragEnter' | 'dragOver' | 'dragLeave' | 'drop' | 'paste' | 'inputClick', (event: Any) => void>
}
/** options() gives the ones of now, because the functions of a component change. */
export function createDrop(options: () => DropOptions): DropPlace {
  let now = first
  const watchers = new Set<() => void>()
  const set = (patch: Partial<DropState>) => {
    now = { ...now, ...patch }
    for (const notify of [...watchers]) notify()
  }
  const root: DropPlace['root'] = { current: null }
  const input: DropPlace['input'] = { current: null }
  let targets: EventTarget[] = []
  let noPicker = false
  // Only the answer of the last drop counts.
  let round = 0
  const fail = (error: Error) => (options().onError ?? console.error)(error)
  const read = (event: Any) => (options().getFilesFromEvent ?? filesFrom)(event)
  const quiet = (event: Any) => {
    if (options().noDragEventsBubbling) event.stopPropagation()
  }
  const ignored = (event: Any) => isStopped(event) && !options().noDragEventsBubbling

  function finish(files: FileWithPath[], found: ValidatorResult[], event: Any) {
    const given = options()
    const accept = acceptText(given.accept, true)
    const say = (error: FileError, file: File) => (given.getErrorMessage ? { ...error, message: given.getErrorMessage(error, file) } : error)
    const acceptedFiles: FileWithPath[] = []
    const fileRejections: FileRejection[] = []
    for (const [index, file] of files.entries()) {
      const errors = [...errorsOf(file, accept, given), ...[found[index] ?? []].flat()] as FileError[]
      if (errors.length) fileRejections.push({ file, errors: errors.map((error) => say(error, file)) })
      else acceptedFiles.push(file)
    }
    for (const file of acceptedFiles.splice(limitOf(given))) fileRejections.push({ file, errors: [say(tooMany, file)] })
    set({ acceptedFiles, fileRejections, dragFileRejections: [], isProcessing: false, isDragReject: false, isDragUnknown: false })
    given.onDrop?.(acceptedFiles, fileRejections, event)
    if (fileRejections.length) given.onDropRejected?.(fileRejections, event)
    if (acceptedFiles.length) given.onDropAccepted?.(acceptedFiles, event)
  }
  async function take(source: Any, event: Any) {
    const own = ++round
    set({ isProcessing: true })
    try {
      const files = (await read(source)) as FileWithPath[]
      if (own !== round) return
      if (event && ignored(event)) return set({ isProcessing: false })
      const { validator } = options()
      const answers = files.map((file) => validator?.(file) ?? null)
      const found = answers.some((answer) => typeof (answer as Promise<unknown> | null)?.then === 'function') ? await Promise.all(answers) : (answers as ValidatorResult[])
      if (own === round) finish(files, found, event)
    } catch (error) {
      if (own !== round) return
      set({ isProcessing: false })
      fail(error as Error)
    }
  }
  const drop = (event: Any) => {
    event.preventDefault()
    quiet(event)
    targets = []
    if (now.isFileDialogActive && event.dataTransfer) return
    set({ ...first, isDragGlobal: over.active })
    if (hasFiles(event)) void take(event, event)
  }
  const useInput = () => {
    if (!input.current) return false
    input.current.value = ''
    input.current.click()
    return true
  }
  const open = () => {
    const { disabled, useFsAccessApi, multiple = true, accept, onFileDialogOpen } = options()
    const picker = (globalThis as { showOpenFilePicker?: (options: object) => Promise<FileSystemFileHandle[]> }).showOpenFilePicker
    const canPick = useFsAccessApi && isSecureContext && picker && !noPicker
    if (disabled || !(canPick || input.current)) return
    setOver(false)
    set({ ...first, isFileDialogActive: true })
    onFileDialogOpen?.()
    if (!canPick) return void useInput()
    picker({ multiple, types: pickerTypes(accept) }).then(
      (handles) => {
        set({ isFileDialogActive: false })
        return take(handles, null)
      },
      (error: DOMException) => {
        if (error.name === 'AbortError') {
          options().onFileDialogCancel?.()
          set({ isFileDialogActive: false })
        } else if (error.name === 'SecurityError' || error.name === 'NotAllowedError') {
          noPicker = true
          if (!useInput()) fail(new Error('This browser did not open the window of files, and there is no <input> on the page.'))
        } else fail(error)
      },
    )
  }
  return {
    state: () => now,
    subscribe(notify) {
      watchers.add(notify)
      return () => void watchers.delete(notify)
    },
    start() {
      const cancelled = () => {
        if (!now.isFileDialogActive || (options().useFsAccessApi && !noPicker)) return
        // The files, when there are any, come a little after the focus.
        setTimeout(() => {
          if (!input.current || input.current.files?.length || !now.isFileDialogActive) return
          set({ isFileDialogActive: false })
          options().onFileDialogCancel?.()
        }, 300)
      }
      const guard = (event: DragEvent) => {
        if ((options().preventDropOnDocument ?? true) === false) return
        if (event.type === 'drop') {
          if (root.current?.contains(event.target as Node) && event.defaultPrevented) return
          targets = []
        }
        event.preventDefault()
      }
      const page = watchPage(() => set({ isDragGlobal: over.active }))
      addEventListener('focus', cancelled)
      document.addEventListener('dragover', guard)
      document.addEventListener('drop', guard)
      const { autoFocus, disabled } = options()
      if (autoFocus && !disabled) root.current?.focus()
      return () => {
        round++
        page()
        removeEventListener('focus', cancelled)
        document.removeEventListener('dragover', guard)
        document.removeEventListener('drop', guard)
      }
    },
    root,
    input,
    open,
    removeFile: (file) => set({ acceptedFiles: now.acceptedFiles.filter((item) => item !== file), fileRejections: now.fileRejections.filter((item) => item.file !== file) }),
    clearFiles() {
      round++
      if (input.current) input.current.value = ''
      set({ acceptedFiles: [], fileRejections: [], isProcessing: false })
    },
    on: {
      keyDown(event) {
        if (event.target !== root.current || (event.key !== ' ' && event.key !== 'Enter')) return
        event.preventDefault()
        open()
      },
      focus: () => set({ isFocused: true }),
      blur: () => set({ isFocused: false }),
      click: () => {
        if (!options().noClick) open()
      },
      dragEnter(event) {
        event.preventDefault()
        quiet(event)
        if (now.isFileDialogActive) return
        targets = [...targets, event.target]
        if (!hasFiles(event)) return
        read(event)
          .then((items) => {
            // It may have left already.
            if (ignored(event) || !targets.length) return
            const given = options()
            const accept = acceptText(given.accept)
            const good: Item[] = []
            const dragFileRejections: DragFileRejection[] = []
            const say = (error: FileError, file: Item) => (given.getErrorMessage && file instanceof File ? { ...error, message: given.getErrorMessage(error, file) } : error)
            for (const file of items as Item[]) {
              const errors = errorsOf(file, accept, given)
              if (errors.length) dragFileRejections.push({ file, errors: errors.map((error) => say(error, file)) })
              else good.push(file)
            }
            for (const file of good.slice(limitOf(given))) dragFileRejections.push({ file, errors: [say(tooMany, file)] })
            const isDragReject = dragFileRejections.length > 0
            const fits = items.length > 0 && !isDragReject
            set({ isDragActive: true, isDragReject, isDragAccept: fits && !given.validator, isDragUnknown: fits && !!given.validator, dragFileRejections })
            given.onDragEnter?.(event)
          })
          .catch(fail)
      },
      dragOver(event) {
        event.preventDefault()
        quiet(event)
        if (now.isFileDialogActive || !hasFiles(event)) return
        try {
          event.dataTransfer.dropEffect = 'copy'
        } catch {
          // Some browsers do not let it change.
        }
        options().onDragOver?.(event)
      },
      dragLeave(event) {
        event.preventDefault()
        quiet(event)
        // The elements inside also enter and leave.
        targets = targets.filter((target) => root.current?.contains(target as Node))
        const index = targets.indexOf(event.target)
        if (index !== -1) targets.splice(index, 1)
        if (targets.length) return
        set(calm)
        if (hasFiles(event)) options().onDragLeave?.(event)
      },
      drop,
      paste(event) {
        if (!hasFiles(event)) return
        event.preventDefault()
        quiet(event)
        void take(event, event)
      },
      inputClick: (event) => event.stopPropagation(),
    },
  }
}
/** The types for the window of the system. */
function pickerTypes(accept: DropOptions['accept']) {
  const all = groupsOf(accept).flatMap(({ description, accept: group }) => {
    const good = Object.entries(group).filter(([type, extensions]) => {
      const works = isType(type) && listOf(extensions).every(isExtension)
      if (!works) console.warn(`Skipped "${type}" because it is not a type with its extensions.`)
      return works
    })
    const extensions = [...new Set(good.flatMap(([, list]) => listOf(list)))]
    return good.length ? [{ description: description || (extensions.length ? extensions : good.map(([type]) => type)).join(', '), accept: Object.fromEntries(good.map(([type, list]) => [type, listOf(list)])) }] : []
  })
  return all.length ? all : undefined
}
/** What <input> needs to stay out of sight and still work. */
export const hiddenInput = { border: 0, display: 'block', height: 0, margin: 0, maxWidth: 0, opacity: 0, overflow: 'hidden', padding: 0, width: 0 } as const
export interface Drop extends Pick<DropPlace, 'open' | 'removeFile' | 'clearFiles'> {
  state: Readable<DropState>
  /** <div {...root}><input {...input} /></div> */
  root: Attrs
  input: Attrs
}
/** A place for files, for components of Tessurix. */
export function useDrop(options: DropOptions = {}): Drop {
  const place = createDrop(() => options)
  const state = signal(place.state())
  effect(() => {
    const stops = [place.subscribe(() => state.set(place.state())), place.start()]
    return () => {
      for (const stop of stops) stop()
    }
  })
  const { on, open, removeFile, clearFiles } = place
  const { disabled = false, noKeyboard, noDrag, noPaste, multiple = true, accept } = options
  const keep = <T extends Element>(slot: { current: T | null }) => (element: Element) => void (slot.current = element as T)
  const root = {
    ref: keep(place.root),
    role: 'presentation',
    ...(!disabled && { onClick: on.click }),
    ...(!disabled && !noKeyboard && { tabIndex: 0, onKeyDown: on.keyDown, onFocus: on.focus, onBlur: on.blur }),
    ...(!disabled && !noDrag && { onDragEnter: on.dragEnter, onDragOver: on.dragOver, onDragLeave: on.dragLeave, onDrop: on.drop }),
    ...(!disabled && !noPaste && { onPaste: on.paste }),
  }
  const input = { ref: keep(place.input), type: 'file', accept: acceptText(accept, true), multiple, disabled, tabIndex: -1, 'aria-label': 'file upload', style: hiddenInput, onChange: on.drop, onClick: on.inputClick }
  return { state, root: root as Attrs, input: input as Attrs, open, removeFile, clearFiles }
}
