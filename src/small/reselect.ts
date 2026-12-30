// biome-ignore-all lint/complexity/noArguments: a list of the arguments in each call makes a selector take twice the time.
/**
 * Reselect: functions that read the state and only calculate again when what they read changed.
 * `const total = createSelector([(state) => state.items], (items) => items.reduce((sum, item) => sum + item.price, 0))`.
 */
// biome-ignore-all lint/complexity/noBannedTypes: {} tells the names with a known key from the ones with any key.
// biome-ignore-all lint/style/useShorthandFunctionType: the types of an interface are found again by TypeScript.

// biome-ignore lint/suspicious/noExplicitAny: the state, the arguments and the results are of any type
type Any = any
declare const process: { env: { NODE_ENV?: string } }

// Types

export type Selector<State = Any, Result = unknown, Params extends readonly Any[] = Any[]> = Distribute<
  (state: State, ...params: FallbackIfNever<Params, []>) => Result
>
export type SelectorArray<State = Any> = readonly Selector<State>[]
export type SelectorResultArray<Selectors extends SelectorArray> = ExtractReturnType<Selectors>
export interface CreateSelectorOptions<
  MemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
  ArgsMemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
  OverrideMemoizeFunction extends UnknownMemoizer = never,
  OverrideArgsMemoizeFunction extends UnknownMemoizer = never
> {
  devModeChecks?: Partial<DevModeChecks>
  memoize?: FallbackIfNever<OverrideMemoizeFunction, MemoizeFunction>
  argsMemoize?: FallbackIfNever<OverrideArgsMemoizeFunction, ArgsMemoizeFunction>
  memoizeOptions?: OverrideMemoizeOptions<MemoizeFunction, OverrideMemoizeFunction>
  argsMemoizeOptions?: OverrideMemoizeOptions<ArgsMemoizeFunction, OverrideArgsMemoizeFunction>
}
export type OutputSelectorFields<
  InputSelectors extends SelectorArray = SelectorArray,
  Result = unknown,
  MemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
  ArgsMemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize
> = {
  resultFunc: Combiner<InputSelectors, Result>
  memoizedResultFunc: Combiner<InputSelectors, Result> & ExtractMemoizerFields<MemoizeFunction>
  lastResult: () => Result
  dependencies: InputSelectors
  recomputations: () => number
  resetRecomputations: () => void
  dependencyRecomputations: () => number
  resetDependencyRecomputations: () => void
} & Simplify<Required<Pick<CreateSelectorOptions<MemoizeFunction, ArgsMemoizeFunction>, 'argsMemoize' | 'memoize'>>>
export type OutputSelector<
  InputSelectors extends SelectorArray = SelectorArray,
  Result = unknown,
  MemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
  ArgsMemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize
> = Selector<GetStateFromSelectors<InputSelectors>, Result, GetParamsFromSelectors<InputSelectors>> &
  ExtractMemoizerFields<ArgsMemoizeFunction> &
  OutputSelectorFields<InputSelectors, Result, MemoizeFunction, ArgsMemoizeFunction>
export type Combiner<InputSelectors extends SelectorArray, Result> = Distribute<
  (...resultFuncArgs: SelectorResultArray<InputSelectors>) => Result
>
export type EqualityFn<T = Any> = (a: T, b: T) => boolean
export type DevModeCheckFrequency = 'always' | 'once' | 'never'
export interface DevModeChecks {
  inputStabilityCheck: DevModeCheckFrequency
  identityFunctionCheck: DevModeCheckFrequency
  cacheSizeCheck: DevModeCheckFrequency
}
export type DevModeChecksExecutionInfo = {
  [K in keyof DevModeChecks]: {
    shouldRun: boolean
    run: AnyFunction
  }
}
export type GetStateFromSelectors<Selectors extends SelectorArray> = MergeParameters<Selectors>[0]
export type GetParamsFromSelectors<Selectors extends SelectorArray> = ArrayTail<MergeParameters<Selectors>>
export type UnknownMemoizer<FunctionType extends UnknownFunction = UnknownFunction> = (
  func: FunctionType,
  ...options: Any[]
) => FunctionType
export type MemoizeOptionsFromParameters<MemoizeFunction extends UnknownMemoizer> =
  | (NonFunctionType<DropFirstParameter<MemoizeFunction>[0]> | FunctionType<DropFirstParameter<MemoizeFunction>[0]>)
  | (NonFunctionType<DropFirstParameter<MemoizeFunction>[number]> | FunctionType<DropFirstParameter<MemoizeFunction>[number]>)[]
export type OverrideMemoizeOptions<
  MemoizeFunction extends UnknownMemoizer,
  OverrideMemoizeFunction extends UnknownMemoizer = never
> = IfNever<
  OverrideMemoizeFunction,
  Simplify<MemoizeOptionsFromParameters<MemoizeFunction>>,
  Simplify<MemoizeOptionsFromParameters<OverrideMemoizeFunction>>
>
export type ExtractMemoizerFields<MemoizeFunction extends UnknownMemoizer> = Simplify<
  OmitIndexSignature<ReturnType<MemoizeFunction>>
>
export type DefaultMemoizeFields = {
  clearCache: () => void
  resultsCount: () => number
  resetResultsCount: () => void
}
export type AnyFunction = (...args: Any[]) => Any
export type UnknownFunction = (...args: unknown[]) => unknown
export type FallbackIfNever<T, FallbackTo> = IfNever<T, FallbackTo, T>
export type NonFunctionType<T> = Simplify<OmitIndexSignature<Exclude<T, AnyFunction>>>
export type FunctionType<T> = Extract<T, AnyFunction>
export type ExtractReturnType<FunctionsArray extends readonly AnyFunction[]> = {
  [Index in keyof FunctionsArray]: FunctionsArray[Index] extends FunctionsArray[number]
    ? FallbackIfUnknown<ReturnType<FunctionsArray[Index]>, Any>
    : never
}
export type DropFirstParameter<Func extends AnyFunction> = Func extends (firstArg: Any, ...restArgs: infer Rest) => Any
  ? Rest
  : never
export type Distribute<T> = T extends T ? T : never
export type ArrayTail<ArrayType> = ArrayType extends readonly [unknown, ...infer Tail] ? Tail : []
export type AnyNonNullishValue = NonNullable<unknown>
export type InterruptRecursion = AnyNonNullishValue
export type IfNever<T, TypeIfNever, TypeIfNotNever> = [T] extends [never] ? TypeIfNever : TypeIfNotNever
export type OmitIndexSignature<ObjectType> = {
  [KeyType in keyof ObjectType as {} extends Record<KeyType, unknown> ? never : KeyType]: ObjectType[KeyType]
}
export type UnionToIntersection<Union> = (Union extends unknown ? (distributedUnion: Union) => void : never) extends (
  mergedIntersection: infer Intersection
) => void
  ? Intersection & Union
  : never
type LastOf<T> = UnionToIntersection<T extends Any ? () => T : never> extends () => infer R ? R : never
export type TuplifyUnion<T, R extends Any[] = []> = [T] extends [never]
  ? R
  : LastOf<T> extends infer L
    ? TuplifyUnion<Exclude<T, L>, [L, ...R]>
    : never
export type ObjectValuesToTuple<T, KS extends Any[] = TuplifyUnion<keyof T>, R extends Any[] = []> = KS extends [
  infer K,
  ...infer KT
]
  ? ObjectValuesToTuple<T, KT, [...R, T[K & keyof T]]>
  : R
export type SetRequired<BaseType, Keys extends keyof BaseType> = Omit<BaseType, Keys> & Required<Pick<BaseType, Keys>>
export type IfUnknown<T, TypeIfUnknown, TypeIfNotUnknown> =
  0 extends 1 & T
    ? TypeIfNotUnknown
    : unknown extends T
      ? [keyof T] extends [never]
        ? TypeIfUnknown
        : TypeIfNotUnknown
      : TypeIfNotUnknown
export type FallbackIfUnknown<T, FallbackTo> = IfUnknown<T, FallbackTo, T>
export type Simplify<T> = T extends AnyFunction
  ? T
  : {
      [KeyType in keyof T]: T[KeyType]
    } & AnyNonNullishValue
type LongestTuple<ArrayOfTuples extends readonly unknown[][], Longest = never> = ArrayOfTuples extends [
  infer FirstArray extends unknown[],
  ...infer RestArrays extends unknown[][]
]
  ? LongestTuple<RestArrays, [Longest] extends [never] ? FirstArray : LongerOfTwo<Longest, FirstArray>>
  : Longest
type LongerOfTwo<ArrayOne, ArrayTwo> = keyof ArrayTwo extends keyof ArrayOne ? ArrayOne : ArrayTwo
type ElementAt<ArrayType extends unknown[], Index extends PropertyKey> = Index extends keyof ArrayType
  ? ArrayType[Index]
  : unknown
type ElementsAtGivenIndex<ArrayOfTuples extends readonly unknown[][], Index extends PropertyKey> = {
  [ArrayIndex in keyof ArrayOfTuples]: ElementAt<ArrayOfTuples[ArrayIndex], Index>
}
type Intersect<Tuple extends readonly unknown[], Acc = unknown> = Tuple extends []
  ? Acc
  : Tuple extends [infer Head, ...infer Tail]
    ? Intersect<Tail, Acc & Head>
    : Acc & Tuple[number]
type MergeTuples<ArrayOfTuples extends readonly unknown[][], LongestArray extends unknown[] = LongestTuple<ArrayOfTuples>> = {
  [Index in keyof LongestArray]: Intersect<ElementsAtGivenIndex<ArrayOfTuples, Index>>
}
type ExtractParameters<FunctionsArray extends readonly AnyFunction[]> = {
  [Index in keyof FunctionsArray]: Parameters<FunctionsArray[Index]>
}
export type MergeParameters<FunctionsArray extends readonly AnyFunction[]> = '0' extends keyof FunctionsArray
  ? MergeTuples<ExtractParameters<FunctionsArray>>
  : Parameters<FunctionsArray[number]>
export interface CreateSelectorFunction<
  MemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
  ArgsMemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
  StateType = Any
> {
  <InputSelectors extends SelectorArray<StateType>, Result>(
    ...createSelectorArgs: [...inputSelectors: InputSelectors, combiner: Combiner<InputSelectors, Result>]
  ): OutputSelector<InputSelectors, Result, MemoizeFunction, ArgsMemoizeFunction> & InterruptRecursion
  <
    InputSelectors extends SelectorArray<StateType>,
    Result,
    OverrideMemoizeFunction extends UnknownMemoizer = MemoizeFunction,
    OverrideArgsMemoizeFunction extends UnknownMemoizer = ArgsMemoizeFunction
  >(
    ...createSelectorArgs: [
      ...inputSelectors: InputSelectors,
      combiner: Combiner<InputSelectors, Result>,
      createSelectorOptions: Simplify<
        CreateSelectorOptions<MemoizeFunction, ArgsMemoizeFunction, OverrideMemoizeFunction, OverrideArgsMemoizeFunction>
      >
    ]
  ): OutputSelector<InputSelectors, Result, OverrideMemoizeFunction, OverrideArgsMemoizeFunction> & InterruptRecursion
  <
    InputSelectors extends SelectorArray<StateType>,
    Result,
    OverrideMemoizeFunction extends UnknownMemoizer = MemoizeFunction,
    OverrideArgsMemoizeFunction extends UnknownMemoizer = ArgsMemoizeFunction
  >(
    inputSelectors: [...InputSelectors],
    combiner: Combiner<InputSelectors, Result>,
    createSelectorOptions?: Simplify<
      CreateSelectorOptions<MemoizeFunction, ArgsMemoizeFunction, OverrideMemoizeFunction, OverrideArgsMemoizeFunction>
    >
  ): OutputSelector<InputSelectors, Result, OverrideMemoizeFunction, OverrideArgsMemoizeFunction> & InterruptRecursion
  withTypes: <OverrideStateType extends StateType>() => CreateSelectorFunction<
    MemoizeFunction,
    ArgsMemoizeFunction,
    OverrideStateType
  >
}
export type SelectorResultsMap<TObject extends SelectorsObject> = {
  [Key in keyof TObject]: ReturnType<TObject[Key]>
}
export type RootStateSelectors<RootState = Any> = {
  [Key in keyof RootState]: Selector<RootState, RootState[Key], []>
}
export type TypedStructuredSelectorCreator<RootState = Any> = <
  InputSelectorsObject extends RootStateSelectors<RootState> = RootStateSelectors<RootState>,
  MemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
  ArgsMemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize
>(
  inputSelectorsObject: InputSelectorsObject,
  selectorCreator?: CreateSelectorFunction<MemoizeFunction, ArgsMemoizeFunction>
) => OutputSelector<
  ObjectValuesToTuple<InputSelectorsObject>,
  Simplify<SelectorResultsMap<InputSelectorsObject>>,
  MemoizeFunction,
  ArgsMemoizeFunction
> &
  InterruptRecursion
export type SelectorsObject<StateType = Any> = Record<string, Selector<StateType>>
export interface StructuredSelectorCreator<StateType = Any> {
  <
    InputSelectorsObject extends SelectorsObject<StateType>,
    MemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize,
    ArgsMemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize
  >(
    inputSelectorsObject: InputSelectorsObject,
    selectorCreator?: CreateSelectorFunction<MemoizeFunction, ArgsMemoizeFunction>
  ): OutputSelector<
    ObjectValuesToTuple<InputSelectorsObject>,
    Simplify<SelectorResultsMap<InputSelectorsObject>>,
    MemoizeFunction,
    ArgsMemoizeFunction
  > &
    InterruptRecursion
  withTypes: <OverrideStateType extends StateType>() => StructuredSelectorCreator<OverrideStateType>
}
export interface LruMemoizeOptions<Result = Any> {
  equalityCheck?: EqualityFn
  resultEqualityCheck?: EqualityFn<Result>
  maxSize?: number
}
export interface WeakMapMemoizeOptions<Result = Any> {
  resultEqualityCheck?: EqualityFn<Result>
  maxSize?: number
}

// Development: what makes a selector calculate for nothing

const checks: DevModeChecks = { inputStabilityCheck: 'once', identityFunctionCheck: 'once', cacheSizeCheck: 'once' }
/** When the checks of development run: setGlobalDevModeChecks({ inputStabilityCheck: 'always' }). */
export const setGlobalDevModeChecks = (some: Partial<DevModeChecks>): void => {
  Object.assign(checks, some)
}

function warnOfIdentity(result: Any, inputs: Any[], output: unknown): void {
  if (inputs.length !== 1 || inputs[0] !== output) return
  const probe = {}
  try {
    if (result(probe) !== probe) return
  } catch {
    return
  }
  console.warn('The result function returned its own inputs without modification. e.g\n`createSelector([state => state.todos], todos => todos)`\nThis could lead to inefficient memoization and unnecessary re-renders.\nEnsure transformation logic is in the result function, and extraction logic is in the input selectors.', { stack: new Error().stack })
}
function warnOfInputs(first: Any[], second: Any[], memoize: Any, options: Any[], args: Any[]): void {
  const probe = memoize(
    () => ({}),
    ...options.map((option) => {
      if (option === null || typeof option !== 'object') return option
      const { resultEqualityCheck, ...others } = option
      return others
    })
  )
  if (probe(...first) === probe(...second)) return
  console.warn('An input selector returned a different result when passed same arguments.\nThis means your output selector will likely run more frequently than intended.\nAvoid returning a new reference inside your input selector, e.g.\n`createSelector([state => state.todos.map(todo => todo.id)], todoIds => todoIds.length)`', { arguments: args, firstInputs: first, secondInputs: second, stack: new Error().stack })
}

// The two memories

export const referenceEqualityCheck: EqualityFn = (a, b) => a === b

/** Remembers the last calls: lruMemoize(calculate, { maxSize: 10, equalityCheck: isEqual }). */
export function lruMemoize<Func extends AnyFunction>(func: Func, optionsOrCheck?: EqualityFn | LruMemoizeOptions<ReturnType<Func>>): Func & Simplify<DefaultMemoizeFields> {
  const options = typeof optionsOrCheck === 'object' ? optionsOrCheck : { equalityCheck: optionsOrCheck }
  const { equalityCheck: equal = referenceEqualityCheck, maxSize = 1, resultEqualityCheck } = options as LruMemoizeOptions
  let results = 0
  /** The newest first. */
  let entries: { key: Any[]; value: Any }[] = []
  const memoized = (...args: Any[]): Any => {
    const count = args.length
    search: for (let i = 0; i < entries.length; i++) {
      const entry = entries[i] as (typeof entries)[number]
      const { key } = entry
      if (key.length !== count) continue
      for (let j = 0; j < count; j++) if (!equal(key[j], args[j])) continue search
      if (i) {
        entries.copyWithin(1, 0, i)
        entries[0] = entry
      }
      return entry.value
    }
    let value = func(...args)
    results++
    if (resultEqualityCheck) {
      const same = entries.find((entry) => resultEqualityCheck(entry.value, value))
      if (same) {
        value = same.value
        if (results) results--
      }
    }
    if (entries.length && entries.length + 1 > maxSize) entries.pop()
    entries.unshift({ key: args, value })
    return value
  }
  const fields: DefaultMemoizeFields = {
    clearCache: () => {
      entries = []
      results = 0
    },
    resultsCount: () => results,
    resetResultsCount: () => {
      results = 0
    }
  }
  return Object.assign(memoized, fields) as Any
}

/** What came after some arguments: a result, and what comes with one argument more. */
class Step {
  done = false
  value: Any = undefined
  objects: WeakMap<object, Step> | undefined = undefined
  others: Map<unknown, Step> | undefined = undefined
}
const isObject = (value: unknown): value is object => typeof value === 'function' || (typeof value === 'object' && value !== null)
const stepOf = (step: Step, arg: unknown): Step | undefined => (isObject(arg) ? step.objects?.get(arg) : step.others?.get(arg))
const TOO_MANY = 1000

/** Remembers every call: the objects while something else uses them, and the other values until clearCache() or `maxSize`. */
export function weakMapMemoize<Func extends AnyFunction>(func: Func, options: WeakMapMemoizeOptions<ReturnType<Func>> = {}): Func & Simplify<DefaultMemoizeFields> {
  const { resultEqualityCheck, maxSize } = options
  if (maxSize !== undefined && !(Number.isInteger(maxSize) && maxSize > 0)) throw new TypeError(`maxSize must be a positive integer, received: ${maxSize}`)
  let root = new Step()
  // With maxSize: a full memory becomes the old one, and what is asked for again comes back from it.
  let old: Step | undefined
  let inserted = 0
  let results = 0
  let warned = false
  // Without maxSize the last call answers without a search: the same state is read many times.
  let last = 0
  let lastA: Any
  let lastB: Any
  let lastValue: Any
  // For resultEqualityCheck: the first argument of now and the one before it.
  let first: Step | undefined
  let previous: Step | undefined
  let lastResult: Any

  const renew = (): void => {
    if (maxSize === undefined || inserted < maxSize) return
    old = root
    root = new Step()
    inserted = 0
  }
  const keep = (count: number, a: Any, b: Any, value: Any): void => {
    if (maxSize !== undefined || count > 2) return
    last = count
    lastA = a
    lastB = b
    lastValue = value
  }
  // `arguments` without another name is much faster than a new list in each call.
  const memoized = function (this: unknown, a?: Any, b?: Any): Any {
    const count = arguments.length
    if (count === last && count !== 0 && a === lastA && (count === 1 || b === lastB)) return lastValue
    let step = root
    for (let i = 0; i < count; i++) {
      const arg = arguments[i]
      if (isObject(arg)) {
        step.objects ??= new WeakMap()
        let next = step.objects.get(arg)
        if (next === undefined) {
          next = new Step()
          step.objects.set(arg, next)
        }
        step = next
      } else {
        step.others ??= new Map()
        let next = step.others.get(arg)
        if (next === undefined) {
          next = new Step()
          step.others.set(arg, next)
          if (maxSize === undefined && step.others.size > TOO_MANY && process.env.NODE_ENV !== 'production') {
            const { cacheSizeCheck } = checks
            if (cacheSizeCheck === 'always' || (cacheSizeCheck === 'once' && !warned)) {
              warned = true
              console.warn(`A function memoized with weakMapMemoize${func.name ? ` (\`${func.name}\`)` : ''} has seen over ${step.others.size} distinct values for the same primitive argument position.\nThis cache will keep growing for as long as the function keeps seeing new values: pass the \`maxSize\` option, switch to \`lruMemoize\`, or call \`.clearCache()\`.`, { stack: new Error().stack })
            }
          }
        }
        step = next
      }
    }
    if (step.done) {
      // Only a call with the same state again is worth the memory of the last one.
      if (count === 1 || a !== lastA) keep(count, a, b, step.value)
      return step.value
    }
    inserted++
    if (old !== undefined) {
      let before: Step | undefined = old
      for (let i = 0; i < count && before !== undefined; i++) before = stepOf(before, arguments[i])
      if (before?.done) {
        step.done = true
        step.value = before.value
        renew()
        return step.value
      }
    }
    let result = func.apply(null, arguments as Any)
    results++
    if (resultEqualityCheck) {
      const now = stepOf(root, a)
      if (now !== first) {
        previous = first
        first = now
      }
      let there = previous
      for (let i = 1; i < count && there !== undefined; i++) there = stepOf(there, arguments[i])
      const sameKey = there?.value
      const made = result
      if (sameKey != null && resultEqualityCheck(sameKey, result)) result = sameKey
      else if (lastResult != null && lastResult !== sameKey && resultEqualityCheck(lastResult, result)) result = lastResult
      if (result !== made) results--
      lastResult = result
    }
    step.done = true
    step.value = result
    keep(count, a, b, result)
    renew()
    return result
  }
  const fields: DefaultMemoizeFields = {
    clearCache: () => {
      root = new Step()
      old = first = previous = lastA = lastB = lastResult = lastValue = undefined
      inserted = results = last = 0
      warned = false
    },
    resultsCount: () => results,
    resetResultsCount: () => {
      results = 0
    }
  }
  return Object.assign(memoized, fields) as Any
}

// createSelector

const listOf = (value: unknown): Any[] => (Array.isArray(value) ? value : [value])
function inputsOf(args: Any[]): Any[] {
  const inputs = Array.isArray(args[0]) ? args[0] : args
  if (inputs.every((input) => typeof input === 'function')) return inputs
  const kinds = inputs.map((input) => (typeof input === 'function' ? `function ${input.name || 'unnamed'}()` : typeof input)).join(', ')
  throw new TypeError(`createSelector expects all input-selectors to be functions, but received the following types: [${kinds}]`)
}

/** A createSelector with another memory: createSelectorCreator(lruMemoize, { maxSize: 10 }). */
export function createSelectorCreator<MemoizeFunction extends UnknownMemoizer, ArgsMemoizeFunction extends UnknownMemoizer = typeof weakMapMemoize>(options: Simplify<SetRequired<CreateSelectorOptions<typeof weakMapMemoize, typeof weakMapMemoize, MemoizeFunction, ArgsMemoizeFunction>, 'memoize'>>): CreateSelectorFunction<MemoizeFunction, ArgsMemoizeFunction>
export function createSelectorCreator<MemoizeFunction extends UnknownMemoizer>(memoize: MemoizeFunction, ...memoizeOptionsFromArgs: DropFirstParameter<MemoizeFunction>): CreateSelectorFunction<MemoizeFunction>
export function createSelectorCreator(memoizeOrOptions: Any, ...memoizeOptions: Any[]): Any {
  const common = typeof memoizeOrOptions === 'function' ? { memoize: memoizeOrOptions, memoizeOptions } : memoizeOrOptions
  const create = (...args: Any[]): Any => {
    let own: Any = {}
    let result = args.pop()
    if (typeof result === 'object' || (result === undefined && args.length === 2 && Array.isArray(args[0]))) {
      own = result
      result = args.pop()
    }
    if (typeof result !== 'function') throw new TypeError(`createSelector expects an output function after the inputs, but received: [${typeof result}]`)
    const { memoize, memoizeOptions = [], argsMemoize = weakMapMemoize, argsMemoizeOptions = [], devModeChecks } = { ...common, ...own }
    const options = listOf(memoizeOptions)
    const inputs = inputsOf(args)
    const count = inputs.length
    let calculations = 0
    let readings = 0
    let lastResult: Any
    let isFirst = true
    const calculate = memoize((...values: Any[]) => {
      calculations++
      return result(...values)
    }, ...options)

    const check = (values: Any[], given: Any[]): void => {
      const { identityFunctionCheck, inputStabilityCheck } = { ...checks, ...devModeChecks }
      const runs = (when: DevModeCheckFrequency): boolean => when === 'always' || (when === 'once' && isFirst)
      if (runs(identityFunctionCheck)) warnOfIdentity(result, values, lastResult)
      if (runs(inputStabilityCheck)) warnOfInputs(values, inputs.map((input) => input(...given)), memoize, options, given)
    }
    const selector = argsMemoize(function read() {
      const given = arguments as Any
      readings++
      const values: Any[] = new Array(count)
      for (let i = 0; i < count; i++) values[i] = inputs[i].apply(null, given)
      lastResult = calculate.apply(null, values)
      if ((isFirst || devModeChecks || checks.identityFunctionCheck === 'always' || checks.inputStabilityCheck === 'always') && process.env.NODE_ENV !== 'production') check(values, given)
      isFirst = false
      return lastResult
    }, ...listOf(argsMemoizeOptions))
    return Object.assign(selector, {
      resultFunc: result,
      memoizedResultFunc: calculate,
      dependencies: inputs,
      dependencyRecomputations: () => readings,
      resetDependencyRecomputations: () => {
        readings = 0
      },
      lastResult: () => lastResult,
      recomputations: () => calculations,
      resetRecomputations: () => {
        calculations = 0
      },
      memoize,
      argsMemoize
    })
  }
  return Object.assign(create, { withTypes: () => create })
}
export const createSelector: CreateSelectorFunction = /* @__PURE__ */ createSelectorCreator(weakMapMemoize)

/** One selector with an object of results: createStructuredSelector({ user: selectUser, cart: selectCart }). */
export const createStructuredSelector: StructuredSelectorCreator = /* @__PURE__ */ (() => {
  const create = (selectors: Any, creator: Any = createSelector): Any => {
    if (typeof selectors !== 'object') throw new TypeError(`createStructuredSelector expects first argument to be an object where each property is a selector, instead received a ${typeof selectors}`)
    const keys = Object.keys(selectors)
    return creator(
      keys.map((key) => selectors[key]),
      (...values: Any[]) => {
        const all: Any = {}
        for (let i = 0; i < values.length; i++) all[keys[i] as string] = values[i]
        return all
      }
    )
  }
  return Object.assign(create, { withTypes: () => create }) as Any
})()
