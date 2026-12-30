// Text fields with a mask for React: IMaskInput, IMaskMixin and useIMask, with the names of the react-imask package.
import { Component, type ComponentType, createElement, type Dispatch, type ForwardRefExoticComponent, forwardRef, type HTMLProps, type PropsWithoutRef, type Ref, type RefAttributes, type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import IMask, { type AllFactoryStaticOpts, type FactoryOpts, type InputMask, type InputMaskElement } from '../../small/imask.js'

export { IMask }

// biome-ignore lint/suspicious/noExplicitAny: a mask takes values of any type, as in the package
type Any = any
type AnyProps = Record<string, unknown>
type Falsy = false | 0 | '' | null | undefined
export type ReactMaskOpts = FactoryOpts & { unmask?: 'typed' | boolean }
type UnmaskValue<Opts extends ReactMaskOpts> = Opts['unmask'] extends 'typed' ? InputMask<Opts>['typedValue'] : Opts['unmask'] extends Falsy ? InputMask<Opts>['value'] : InputMask<Opts>['unmaskedValue']
type ExtractReactMaskOpts<MaskElement extends InputMaskElement, Props extends IMaskInputProps<MaskElement>> = Extract<Props, ReactMaskOpts>
export type ReactMaskProps<MaskElement extends InputMaskElement, Props extends IMaskInputProps<MaskElement> = AnyProps> = {
  onAccept?: (value: UnmaskValue<ExtractReactMaskOpts<MaskElement, Props>>, maskRef: InputMask<ExtractMaskOpts<MaskElement, Props>>, e?: InputEvent) => void
  onComplete?: (value: UnmaskValue<ExtractReactMaskOpts<MaskElement, Props>>, maskRef: InputMask<ExtractMaskOpts<MaskElement, Props>>, e?: InputEvent) => void
  unmask?: ExtractReactMaskOpts<MaskElement, Props>['unmask']
  value?: UnmaskValue<ExtractReactMaskOpts<MaskElement, Props>>
  inputRef?: Ref<MaskElement>
  ref?: Ref<ComponentType<Props>>
}
type MaskProps = keyof (AllFactoryStaticOpts & ReactMaskProps<InputMaskElement, AllFactoryStaticOpts>)
type NotOptions = 'value' | 'unmask' | 'onAccept' | 'onComplete' | 'inputRef'
export type ReactElementProps<MaskElement extends InputMaskElement> = Omit<Omit<HTMLProps<MaskElement>, MaskProps>, NotOptions | 'maxLength'>
type NonMaskProps<MaskElement extends InputMaskElement, Props extends IMaskMixinProps<MaskElement> = AnyProps> = Omit<Props, keyof FactoryOpts>
export type ReactMixinComponent<MaskElement extends InputMaskElement, Props extends IMaskMixinProps<MaskElement> = AnyProps> = ComponentType<ReactElementProps<MaskElement> & { inputRef: Ref<MaskElement> } & NonMaskProps<MaskElement, Props>>
export type MaskPropsKeys = Exclude<MaskProps, NotOptions>
export type ExtractMaskOpts<MaskElement extends InputMaskElement, Props extends IMaskInputProps<MaskElement>> = Extract<Props, FactoryOpts>
export type IMaskMixinProps<MaskElement extends InputMaskElement> = Omit<ReactMaskProps<MaskElement>, 'ref'> & FactoryOpts
export type IMaskInputProps<MaskElement extends InputMaskElement> = ReactElementProps<MaskElement> & IMaskMixinProps<MaskElement>

const options = /* @__PURE__ */ new Set('mask,prepare,prepareChar,validate,commit,overwrite,eager,skipInvalid,placeholderChar,displayChar,lazy,definitions,blocks,enum,maxLength,from,to,pattern,format,parse,autofix,radix,thousandsSeparator,mapToRadix,scale,normalizeZeros,padFractionalZeros,min,max,dispatch'.split(','))
const others = /* @__PURE__ */ new Set(['value', 'unmask', 'onAccept', 'onComplete', 'inputRef'])

/** Wraps a field so that it takes the props of the masks. The field gets its element through `inputRef`. */
export function IMaskMixin<MaskElement extends InputMaskElement, Props extends IMaskInputProps<MaskElement> = AnyProps>(Field: ReactMixinComponent<MaskElement, Props>): ForwardRefExoticComponent<PropsWithoutRef<Props> & RefAttributes<ComponentType<Props>>> {
  class MaskedComponent extends Component<Any> {
    static displayName = `IMask(${Field.displayName || Field.name || 'Component'})`
    declare element: Any
    declare maskRef?: InputMask<Any>
    _inputRef = (el: Any) => {
      this.element = el
      const { inputRef } = this.props
      if (!inputRef) return
      if (Object.hasOwn(inputRef, 'current')) inputRef.current = el
      else inputRef(el)
    }

    override componentDidMount() {
      if (this.props.mask) this.initMask()
    }
    override componentDidUpdate() {
      const { props } = this, given = this._extractMaskOptionsFromProps(props)
      if (!given.mask) {
        this.destroyMask()
        if (props.value !== undefined) {
          const { element } = this
          if (element?.isContentEditable && element.tagName !== 'INPUT' && element.tagName !== 'TEXTAREA') element.textContent = props.value
          else element.value = props.value
        }
      } else if (this.maskRef) {
        this.maskRef.updateOptions(given as Any)
        if (props.value !== undefined) this.maskValue = props.value
      } else this.initMask(given)
    }
    override componentWillUnmount() {
      this.destroyMask()
    }
    initMask(given: Any = this._extractMaskOptionsFromProps(this.props)) {
      this.maskRef = IMask(this.element, given)
        .on('accept', (event) => this._onAccept(event))
        .on('complete', (event) => this._onComplete(event)) as Any
      if (this.props.value !== undefined) this.maskValue = this.props.value
    }
    destroyMask() {
      if (!this.maskRef) return
      this.maskRef.destroy()
      delete this.maskRef
    }
    _extractMaskOptionsFromProps(props: Any): AnyProps {
      const own: AnyProps = {}
      for (const name in props) if (options.has(name)) own[name] = props[name]
      return own
    }
    _extractNonMaskProps(props: Any): AnyProps {
      const own: AnyProps = {}
      for (const name in props) if (name === 'maxLength' || !(options.has(name) || others.has(name))) own[name] = props[name]
      if (!('defaultValue' in own)) own.defaultValue = props.mask ? '' : props.value
      return own
    }
    get maskValue(): Any {
      const { unmask } = this.props
      return this.maskRef ? this.maskRef[unmask === 'typed' ? 'typedValue' : unmask ? 'unmaskedValue' : 'value'] : ''
    }
    set maskValue(value: Any) {
      if (!this.maskRef) return
      const { unmask } = this.props
      if (unmask === 'typed') this.maskRef.typedValue = value
      else this.maskRef[unmask ? 'unmaskedValue' : 'value'] = value ?? ''
    }
    _onAccept(event?: InputEvent) {
      if (this.maskRef) this.props.onAccept?.(this.maskValue, this.maskRef, event)
    }
    _onComplete(event?: InputEvent) {
      if (this.maskRef) this.props.onComplete?.(this.maskValue, this.maskRef, event)
    }
    override render() {
      return createElement(Field as Any, { ...this._extractNonMaskProps(this.props), inputRef: this._inputRef })
    }
  }
  return forwardRef((props: Any, ref: Any) => createElement(MaskedComponent, { ...props, ref })) as Any
}

const Input = /* @__PURE__ */ IMaskMixin<HTMLInputElement, IMaskInputProps<HTMLInputElement>>(({ inputRef, ...props }: Any) => createElement('input', { ...props, ref: inputRef }))
/** An `<input>` with a mask. */
export const IMaskInput: typeof Input = /* @__PURE__ */ forwardRef((props: Any, ref: Any) => createElement(Input as Any, { ...props, ref })) as Any

type Values = { value?: string; unmaskedValue?: string; typedValue?: Any }
/** A mask for a field that you draw: give `ref` to it. */
export function useIMask<MaskElement extends InputMaskElement, Opts extends FactoryOpts = FactoryOpts>(
  opts: Opts,
  {
    onAccept,
    onComplete,
    ref: given,
    defaultValue,
    defaultUnmaskedValue,
    defaultTypedValue,
  }: {
    ref?: RefObject<MaskElement | null>
    onAccept?: (value: InputMask<Opts>['value'], maskRef: InputMask<Opts>, e?: InputEvent) => void
    onComplete?: (value: InputMask<Opts>['value'], maskRef: InputMask<Opts>, e?: InputEvent) => void
    defaultValue?: InputMask<Opts>['value']
    defaultUnmaskedValue?: InputMask<Opts>['unmaskedValue']
    defaultTypedValue?: InputMask<Opts>['typedValue']
  } = {},
): {
  ref: RefObject<MaskElement | null>
  maskRef: RefObject<InputMask<Opts> | null>
  value: InputMask<Opts>['value']
  setValue: Dispatch<InputMask<Opts>['value']>
  unmaskedValue: InputMask<Opts>['unmaskedValue']
  setUnmaskedValue: Dispatch<InputMask<Opts>['unmaskedValue']>
  typedValue: InputMask<Opts>['typedValue']
  setTypedValue: Dispatch<InputMask<Opts>['typedValue']>
} {
  const own = useRef<MaskElement | null>(null)
  const ref = given === undefined ? own : given
  const maskRef = useRef<InputMask<Opts> | null>(null)
  /** What the mask said last: a state that is the same was not set by the page. */
  const [last, setLast] = useState<Values>({})
  const [value, setValue] = useState('')
  const [unmaskedValue, setUnmaskedValue] = useState('')
  const [typedValue, setTypedValue] = useState<Any>()

  const destroy = useCallback(() => {
    maskRef.current?.destroy()
    maskRef.current = null
  }, [])
  const store = useCallback(() => {
    const mask = maskRef.current
    if (!mask) return
    setLast({ value: mask.value, unmaskedValue: mask.unmaskedValue, typedValue: mask.typedValue })
    setTypedValue(mask.typedValue)
    setUnmaskedValue(mask.unmaskedValue)
    setValue(mask.value)
  }, [])
  const accept = useCallback(
    (event?: InputEvent) => {
      const mask = maskRef.current
      if (!mask) return
      store()
      onAccept?.(mask.value, mask, event)
    },
    [onAccept, store],
  )
  const complete = useCallback((event?: InputEvent) => maskRef.current && onComplete?.(maskRef.current.value, maskRef.current, event), [onComplete])

  const usePut = (name: keyof Values, next: Any) => {
    // Runs when the value changes, with what the mask said until then
    useEffect(() => {
      const mask = maskRef.current as InputMask<Any> | null
      if (!mask || next === undefined) return
      const { [name]: said, ...rest } = last
      if (said !== next) {
        mask[name] = next
        if (name === 'typedValue' ? !mask.masked.typedValueEquals(next) : mask[name] !== next) accept()
      }
      setLast(rest)
    }, [next])
  }
  usePut('value', value)
  usePut('unmaskedValue', unmaskedValue)
  usePut('typedValue', typedValue)

  // The default values count only when the mask is made
  useEffect(() => {
    const el = ref.current
    if (!el || !opts?.mask) destroy()
    else if (maskRef.current) maskRef.current.updateOptions(opts as Any)
    else {
      maskRef.current = IMask(el, opts)
      store()
      if (defaultValue !== undefined) setValue(defaultValue)
      if (defaultUnmaskedValue !== undefined) setUnmaskedValue(defaultUnmaskedValue)
      if (defaultTypedValue !== undefined) setTypedValue(() => defaultTypedValue)
    }
  }, [opts, destroy, accept])
  useEffect(() => {
    const mask = maskRef.current
    if (!mask) return
    mask.on('accept', accept)
    mask.on('complete', complete)
    return () => {
      mask.off('accept', accept)
      mask.off('complete', complete)
    }
  }, [accept, complete])
  useEffect(() => destroy, [destroy])

  return { ref, maskRef, value, setValue, unmaskedValue, setUnmaskedValue, typedValue, setTypedValue }
}
