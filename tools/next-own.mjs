// Packages that Tessurix replaces with its own code. The names are the same, so only the import changes.
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { iconPackages } from './next-icons.mjs'
import { fieldsClassics, fieldsOwn, fieldsSince, fieldsTogether, fieldsWhole, sheetsOfFields } from './next-fields.mjs'
import { partsClassics, partsOwn, partsSince, partsWhole } from './next-parts.mjs'
import { asNamespace, stateClassics, stateOwn, stateSince, stateTogether, stateWhole } from './next-state.mjs'
import { smallClassics, smallOwn, smallSince, smallWhole } from './next-small.mjs'

/** The TypeScript of the project where the command runs, so the CLI installs no package. */
const ts = createRequire(join(process.cwd(), 'package.json'))('typescript')

const classes = '@tessurix/runtime/classes'
const theme = '@tessurix/react/theme'
const store = '@tessurix/react/store'
const search = '@tessurix/react/search'
const query = '@tessurix/react/query'
const tools = '@tessurix/react/query-tools'
const swr = '@tessurix/react/swr'
const fields = '@tessurix/react/fields'
const resolvers = '@tessurix/react/resolvers'
const helpers = '@tessurix/react/helpers'
const drop = '@tessurix/react/drop'
const motion = '@tessurix/react/motion'
const drag = '@tessurix/react/drag'
const carousel = '@tessurix/runtime/carousel'
const panels = '@tessurix/react/panels'
const virtual = '@tessurix/react/virtual'
const windowed = '@tessurix/react/window'
const virtuoso = '@tessurix/react/virtuoso'
const table = '@tessurix/react/table-classic'
const env = '@tessurix/runtime/env'
const email = '@tessurix/react/email'
const chat = '@tessurix/react/chat'
const id = '@tessurix/runtime/id'
const text = '@tessurix/runtime/text'
const dotenv = '@tessurix/runtime/dotenv'
const services = 'coolify fly neonVercel netlify railway render supabaseVercel uploadthing uploadthingV6 upstashRedis vercel'
/** The same names, in another place. */
const same = (place, names) => Object.fromEntries(names.split(' ').map((name) => [name, [place]]))
const emailElements = {
  body: 'Body BodyProps',
  button: 'Button ButtonProps',
  'code-inline': 'CodeInline CodeInlineProps',
  column: 'Column ColumnProps',
  container: 'Container ContainerProps',
  font: 'Font FontProps',
  head: 'Head HeadProps',
  heading: 'Heading HeadingAs HeadingProps',
  hr: 'Hr HrProps',
  html: 'Html HtmlProps',
  img: 'Img ImgProps',
  link: 'Link LinkProps',
  markdown: 'Markdown MarkdownProps',
  preview: 'Preview PreviewProps renderWhiteSpace',
  row: 'Row RowProps',
  section: 'Section SectionProps',
  tailwind: 'Tailwind TailwindProps TailwindConfig EmailElementProps pixelBasedPreset',
  text: 'Text TextProps',
}
const emails = { ...same(email, 'render toPlainText plainTextSelectors pretty Options unstableToPlainText'), renderAsync: [email, 'render'] }
const allEmails = { ...same(email, Object.values(emailElements).join(' ') + ' ElementOptions ResolvedTailwind markAsElement'), ...emails }
const parsers = 'createLoader createMultiParser createParser createSerializer debounce defaultRateLimit GenericParser GenericParserBuilder inferParserType LimitUrlUpdates MultiParser MultiParserBuilder Nullable Options ParserMap parseAsArrayOf parseAsBoolean parseAsFloat parseAsHex parseAsIndex parseAsInteger parseAsIsoDate parseAsIsoDateTime parseAsJson parseAsNativeArrayOf parseAsNumberLiteral parseAsString parseAsStringEnum parseAsStringLiteral parseAsTimestamp SearchParams SingleParser SingleParserBuilder throttle UrlKeys'
const queries =
  'CancelledError DataTag DefaultError DefaultOptions DefinedInfiniteQueryObserverResult DefinedQueryObserverResult DehydrateOptions DehydratedState EnsureQueryDataOptions FetchInfiniteQueryOptions FetchQueryOptions FetchStatus GetNextPageParamFunction GetPreviousPageParamFunction HydrateOptions InferDataFromTag InfiniteData InfiniteQueryObserver InfiniteQueryObserverOptions InfiniteQueryObserverResult InitialDataFunction InvalidateQueryFilters MutateFunction MutateOptions Mutation MutationCache MutationCacheConfig MutationCacheNotifyEvent MutationFilters MutationFunction MutationFunctionContext MutationKey MutationMeta MutationObserver MutationObserverOptions MutationObserverResult MutationOptions MutationScope MutationState MutationStatus NetworkMode NonUndefinedGuard PlaceholderDataFunction Query QueryCache QueryCacheConfig QueryCacheNotifyEvent QueryClient QueryClientConfig QueryFilters QueryFunction QueryFunctionContext QueryKey QueryKeyHashFunction QueryMeta QueryObserver QueryObserverOptions QueryObserverPendingResult QueryObserverResult QueryObserverSuccessResult QueryOptions QueryState QueryStatus RefetchOptions RefetchQueryFilters Register SkipToken StaleTime StaleTimeFunction ThrowOnError Updater defaultScheduler defaultShouldDehydrateMutation defaultShouldDehydrateQuery dehydrate environmentManager experimental_streamedQuery focusManager hashKey hydrate isCancelledError isServer keepPreviousData matchMutation matchQuery noop notifyManager onlineManager partialMatchKey replaceEqualDeep shouldThrowError skipToken'
const queriesOfReact =
  'DefinedInitialDataOptions DefinedUseInfiniteQueryResult DefinedUseQueryResult HydrationBoundary HydrationBoundaryProps IsRestoringProvider QueriesOptions QueriesResults QueryClientContext QueryClientProvider QueryClientProviderProps QueryErrorResetBoundary QueryErrorResetBoundaryProps SuspenseQueriesResults UndefinedInitialDataOptions UseBaseQueryOptions UseBaseQueryResult UseInfiniteQueryOptions UseInfiniteQueryResult UseMutateAsyncFunction UseMutateFunction UseMutationOptions UseMutationResult UsePrefetchQueryOptions UseQueryOptions UseQueryResult UseSuspenseInfiniteQueryOptions UseSuspenseInfiniteQueryResult UseSuspenseQueryOptions UseSuspenseQueryResult infiniteQueryOptions mutationOptions queryOptions useInfiniteQuery useIsFetching useIsMutating useIsRestoring useMutation useMutationState usePrefetchInfiniteQuery usePrefetchQuery useQueries useQuery useQueryClient useQueryErrorResetBoundary useSuspenseInfiniteQuery useSuspenseQueries useSuspenseQuery'
const swrTypes = 'Arguments BareFetcher Cache CacheData Fetcher Key KeyedMutator Middleware MutatorCallback MutatorOptions Revalidator RevalidatorOptions SWRConfiguration SWRHook SWRResponse ScopedMutator State SWRConfig useSWRConfig mutate preload unload Unloader UnloadOptions SWRConfigValue'
const forms =
  'ArrayPath BrowserNativeObject ChangeHandler Control Controller ControllerFieldState ControllerProps ControllerRenderProps CriteriaMode CustomElement DeepMap DeepPartial DeepPartialSkipArrayKey DeepRequired DefaultValues EmptyObject ErrorMessage ErrorMessageProps ErrorNamespacePath ErrorOption EventType ExtractObjects Field FieldArray FieldArrayMethodProps FieldArrayPath FieldArrayPathByValue FieldArrayPathValue FieldArrayProps FieldArrayWithId FieldElement FieldError FieldErrors FieldErrorsImpl FieldName FieldNamesMarkedBoolean FieldPath FieldPathByValue FieldPathError FieldPathValue FieldPathValues FieldValue FieldValues Form FormProps FormProvider FormProviderProps FormState FormStateProps FormStateProxy FormStateSubscribe FormStateSubscribeProps FormSubmitHandler FormValidateResult GetValuesConfig GlobalError InputValidationRules InternalFieldErrors InternalFieldName IsAny IsEqual IsFlatObject IsNever KeepStateOptions LiteralUnion MaxType Merge Message MinType Mode MultipleFieldErrors NativeFieldValue NestedValue NonUndefined Noop OpaqueType OpaqueTypes Path PathValue Primitive ReadFormState Ref RefCallBack RegisterOptions ResetFieldConfig Resolver ResolverError ResolverOptions ResolverResult ResolverSuccess SetFocusOptions SetValueConfig SubmitErrorHandler SubmitHandler TriggerConfig UseControllerProps UseControllerReturn UseFieldArrayAppend UseFieldArrayInsert UseFieldArrayMove UseFieldArrayPrepend UseFieldArrayProps UseFieldArrayRemove UseFieldArrayReplace UseFieldArrayReturn UseFieldArraySwap UseFieldArrayUpdate UseFormClearErrors UseFormGetErrors UseFormGetFieldState UseFormGetValues UseFormHandleSubmit UseFormProps UseFormRegister UseFormRegisterReturn UseFormReset UseFormResetDefaultValues UseFormResetField UseFormReturn UseFormSetError UseFormSetFocus UseFormSetValue UseFormSetValues UseFormStateProps UseFormStateReturn UseFormSubscribe UseFormTrigger UseFormUnregister UseFormWatch UseWatchProps Validate ValidateForm ValidateFormEventType ValidateResult ValidationMode ValidationRule ValidationValue ValidationValueMessage Watch WatchDefaultValue WatchName WatchObserver WatchProps WatchRenderValue WatchValue appendErrors createFormControl get set useController useFieldArray useForm useFormContext useFormState useWatch'
const hooks =
  'useBoolean useClickAnyWhere useCopyToClipboard useCountdown useCounter useDarkMode useDebounceCallback useDebounceValue useDocumentTitle useEventCallback useEventListener useHover useIntersectionObserver useInterval useIsClient useIsMounted useIsomorphicLayoutEffect useLocalStorage useMap useMediaQuery useOnClickOutside useReadLocalStorage useResizeObserver useScreen useScript useScrollLock useSessionStorage useStep useTernaryDarkMode useTimeout useToggle useUnmount useWindowSize DebouncedState TernaryDarkMode TernaryDarkModeOptions TernaryDarkModeReturn'
const animations =
  'AnimatePresence AnimatePresenceProps AnimateSharedLayout AnimationDefinition AnimationGeneratorType AnimationOptions AnimationPlaybackControls AnimationPlaybackControlsWithThen AnimationScope AnimationSequence AnimationType At Axis BezierDefinition Box CycleState DOMKeyframesDefinition DragControls DragOptions DraggableProps DynamicOption Easing EasingDefinition EasingFunction EasingModifier ElementOrSelector EventInfo EventOptions FeatureBundle ForwardRefComponent FrameData GeneratorFactory HTMLMotionProps InertiaOptions InterpolateOptions KeyframeGenerator LayoutGroup LayoutGroupContext LazyFeatureBundle LazyMotion LegacyAnimationControls MotionConfig MotionConfigContext MotionConfigProps MotionGlobalConfig MotionNodeOptions MotionProps MotionStyle MotionValue MotionValueEventCallbacks MotionValueOptions ObjectTarget PanInfo Point PresenceContext PresenceContextProps PressOptions ReducedMotionConfig Reorder RepeatType ResolvedValues SVGMotionProps SequenceOptions SpringOptions StaggerOptions StaggerOrigin TapInfo Target TargetAndTransition TargetResolver TransformOptions TransformTemplate Transition UseInViewOptions UseScrollOptions ValueTransition Variant VariantLabels Variants ViewportOptions animate animateLayout animateMini animationControls anticipate attachFollow backIn backInOut backOut cancelFrame circIn circInOut circOut clamp createScopedAnimate cubicBezier delay distance distance2D domAnimation domMax domMin easeIn easeInOut easeOut easingDefinitionToFunction followValue frame frameData hover inView inertia interpolate isBrowser isDragActive isMotionComponent isMotionValue keyframes m mirrorEasing mix mixNumber motion motionValue noop pipe press progress resize resolveElements reverseEasing scroll scrollInfo spring springValue stagger steps time transform unwrapMotionComponent useAnimate useAnimateMini useAnimation useAnimationControls useAnimationFrame useComposedRefs useCycle useDomEvent useDragControls useElementScroll useFollowValue useForceUpdate useInView useInstantLayoutTransition useInstantTransition useIsPresent useIsomorphicLayoutEffect useMotionTemplate useMotionValue useMotionValueEvent usePageInView usePresence usePresenceData useReducedMotion useReducedMotionConfig useScroll useSpring useTime useTransform useUnmountEffect useVelocity useViewportScroll useWillChange wrap'
const animationsOfPages =
  'AnimationDefinition AnimationGeneratorType AnimationOptions AnimationPlaybackControls AnimationPlaybackControlsWithThen AnimationScope AnimationSequence AnimationType At Axis BezierDefinition Box DOMKeyframesDefinition DragOptions DraggableProps DynamicOption Easing EasingDefinition EasingFunction EasingModifier ElementOrSelector EventInfo EventOptions FrameData GeneratorFactory InertiaOptions InterpolateOptions KeyframeGenerator LegacyAnimationControls MotionGlobalConfig MotionNodeOptions MotionStyle MotionValue MotionValueEventCallbacks MotionValueOptions ObjectTarget PanInfo Point PresenceContextProps PressOptions ReducedMotionConfig RepeatType ResolvedValues SequenceOptions SpringOptions StaggerOptions StaggerOrigin TapInfo Target TargetAndTransition TargetResolver TransformOptions TransformTemplate Transition ValueTransition Variant VariantLabels Variants ViewportOptions animate animateLayout anticipate attachFollow backIn backInOut backOut cancelFrame circIn circInOut circOut clamp createScopedAnimate cubicBezier delay distance distance2D easeIn easeInOut easeOut easingDefinitionToFunction followValue frame frameData hover inView inertia interpolate isDragActive isMotionValue keyframes mirrorEasing mix mixNumber motionValue noop pipe press progress resize resolveElements reverseEasing scroll scrollInfo spring springValue stagger steps time transform wrap'
const adapter = { NuqsAdapter: [search, 'SearchProvider'] }
const partsOfMenu = 'Trigger Portal Content Group Label Item CheckboxItem RadioGroup RadioItem ItemIndicator Separator Arrow Sub SubTrigger SubContent'
/** The parts of Radix UI: the name of the component, its parts, the ones it calls unstable, and other names. */
const primitives = {
  'accessible-icon': ['AccessibleIcon'],
  accordion: ['Accordion', 'Item Header Trigger Content', '', 'AccordionSingleProps AccordionMultipleProps'],
  'alert-dialog': ['AlertDialog', 'Trigger Portal Overlay Content Title Description Action Cancel'],
  'aspect-ratio': ['AspectRatio'],
  avatar: ['Avatar', 'Image Fallback'],
  checkbox: ['Checkbox', 'Indicator', 'Provider Trigger BubbleInput', 'CheckedState'],
  collapsible: ['Collapsible', 'Trigger Content'],
  'context-menu': ['ContextMenu', partsOfMenu],
  dialog: ['Dialog', 'Trigger Portal Overlay Content Title Description Close', '', 'WarningProvider'],
  direction: ['Direction', 'Provider', '', 'useDirection'],
  'dropdown-menu': ['DropdownMenu', partsOfMenu],
  form: ['Form', 'Field Label Control Message ValidityState Submit'],
  'hover-card': ['HoverCard', 'Trigger Portal Content Arrow'],
  label: ['Label'],
  menubar: ['Menubar', 'Menu ' + partsOfMenu],
  'navigation-menu': ['NavigationMenu', 'Sub List Item Trigger Link Indicator Content Viewport'],
  popover: ['Popover', 'Anchor Trigger Portal Content Title Description Close Arrow'],
  portal: ['Portal', 'Provider'],
  progress: ['Progress', 'Indicator'],
  'radio-group': ['RadioGroup', 'Item Indicator', 'ItemProvider ItemTrigger ItemBubbleInput'],
  'scroll-area': ['ScrollArea', 'Viewport Content Scrollbar Thumb Corner'],
  select: ['Select', 'Trigger Value Icon Portal Content Viewport Group Label Item ItemText ItemIndicator ScrollUpButton ScrollDownButton Separator Arrow', 'Provider BubbleInput', 'SelectSharedProps'],
  separator: ['Separator'],
  slider: ['Slider', 'Track Range Thumb', 'ThumbProvider ThumbTrigger BubbleInput'],
  slot: ['Slot', '', '', 'Slottable createSlot createSlottable'],
  switch: ['Switch', 'Thumb', 'Provider Trigger BubbleInput'],
  tabs: ['Tabs', 'List Trigger Content'],
  toast: ['Toast', 'Provider Viewport Title Description Action Close'],
  toggle: ['Toggle'],
  'toggle-group': ['ToggleGroup', 'Item', '', 'ToggleGroupSingleProps ToggleGroupMultipleProps'],
  toolbar: ['Toolbar', 'Separator Button Link ToggleItem', '', 'ToggleGroup ToolbarToggleGroup ToolbarToggleGroupSingleProps ToolbarToggleGroupMultipleProps'],
  tooltip: ['Tooltip', 'Provider Trigger Portal Content Arrow'],
  'visually-hidden': ['VisuallyHidden', '', '', 'VISUALLY_HIDDEN_STYLES'],
}
/** The components that are only a group of parts, or that have a type for each kind. */
const withoutRoot = new Set(['Direction'])
const withoutProps = new Set(['Accordion', 'Direction', 'ToggleGroup'])
export const partsOfRadix = Object.fromEntries(
  Object.entries(primitives).map(([slug, [root, parts = '', unstable = '', others = '']]) => {
    const words = (text) => text.split(' ').filter(Boolean)
    return [
      slug,
      [
        ...(withoutRoot.has(root) ? [] : [root, 'Root']),
        ...(withoutProps.has(root) ? [] : [root + 'Props']),
        ...words(parts).flatMap((part) => [part, root + part, root + part + 'Props']),
        ...words(unstable).flatMap((part) => ['unstable_' + part, 'unstable_' + root + part, 'unstable_' + root + part + 'Props']),
        ...words(others),
      ],
    ]
  }),
)
const placeOfRadix = (slug) => '@tessurix/react/primitives/' + slug
const radix = Object.fromEntries(Object.entries(partsOfRadix).map(([slug, names]) => ['@radix-ui/react-' + slug, same(placeOfRadix(slug), names.join(' '))]))
const date = '@tessurix/runtime/date'
const languages = '@tessurix/runtime/date-locale'
const dayjs = '@tessurix/runtime/dayjs'
/** Each one is also a module with its name: date-fns/addDays, date-fns/locale/pt-BR, dayjs/plugin/utc and dayjs/locale/pt-br. */
const dateFunctions = 'add addBusinessDays addDays addHours addISOWeekYears addMilliseconds addMinutes addMonths addQuarters addSeconds addWeeks addYears areIntervalsOverlapping clamp closestIndexTo closestTo compareAsc compareDesc constructFrom constructNow daysToWeeks differenceInBusinessDays differenceInCalendarDays differenceInCalendarISOWeekYears differenceInCalendarISOWeeks differenceInCalendarMonths differenceInCalendarQuarters differenceInCalendarWeeks differenceInCalendarYears differenceInDays differenceInHours differenceInISOWeekYears differenceInMilliseconds differenceInMinutes differenceInMonths differenceInQuarters differenceInSeconds differenceInWeeks differenceInYears eachDayOfInterval eachHourOfInterval eachMinuteOfInterval eachMonthOfInterval eachQuarterOfInterval eachWeekOfInterval eachWeekendOfInterval eachWeekendOfMonth eachWeekendOfYear eachYearOfInterval endOfDay endOfDecade endOfHour endOfISOWeek endOfISOWeekYear endOfMinute endOfMonth endOfQuarter endOfSecond endOfToday endOfTomorrow endOfWeek endOfYear endOfYesterday format formatDate formatDistance formatDistanceStrict formatDistanceToNow formatDistanceToNowStrict formatDuration formatISO formatISO9075 formatISODuration formatRFC3339 formatRFC7231 formatRelative fromUnixTime getDate getDay getDayOfYear getDaysInMonth getDaysInYear getDecade getDefaultOptions getHours getISODay getISOWeek getISOWeekYear getISOWeeksInYear getMilliseconds getMinutes getMonth getOverlappingDaysInIntervals getQuarter getSeconds getTime getUnixTime getWeek getWeekOfMonth getWeekYear getWeeksInMonth getYear hoursToMilliseconds hoursToMinutes hoursToSeconds interval intervalToDuration intlFormat intlFormatDistance isAfter isBefore isDate isEqual isExists isFirstDayOfMonth isFriday isFuture isLastDayOfMonth isLeapYear isMatch isMonday isPast isSameDay isSameHour isSameISOWeek isSameISOWeekYear isSameMinute isSameMonth isSameQuarter isSameSecond isSameWeek isSameYear isSaturday isSunday isThisHour isThisISOWeek isThisMinute isThisMonth isThisQuarter isThisSecond isThisWeek isThisYear isThursday isToday isTomorrow isTuesday isValid isWednesday isWeekend isWithinInterval isYesterday lastDayOfDecade lastDayOfISOWeek lastDayOfISOWeekYear lastDayOfMonth lastDayOfQuarter lastDayOfWeek lastDayOfYear lightFormat max milliseconds millisecondsToHours millisecondsToMinutes millisecondsToSeconds min minutesToHours minutesToMilliseconds minutesToSeconds monthsToQuarters monthsToYears nextDay nextFriday nextMonday nextSaturday nextSunday nextThursday nextTuesday nextWednesday parse parseISO parseJSON previousDay previousFriday previousMonday previousSaturday previousSunday previousThursday previousTuesday previousWednesday quartersToMonths quartersToYears roundToNearestHours roundToNearestMinutes secondsToHours secondsToMilliseconds secondsToMinutes set setDate setDay setDayOfYear setDefaultOptions setHours setISODay setISOWeek setISOWeekYear setMilliseconds setMinutes setMonth setQuarter setSeconds setWeek setWeekYear setYear startOfDay startOfDecade startOfHour startOfISOWeek startOfISOWeekYear startOfMinute startOfMonth startOfQuarter startOfSecond startOfToday startOfTomorrow startOfWeek startOfWeekYear startOfYear startOfYesterday sub subBusinessDays subDays subHours subISOWeekYears subMilliseconds subMinutes subMonths subQuarters subSeconds subWeeks subYears toDate transpose weeksToDays yearsToDays yearsToMonths yearsToQuarters'
const dateLocales = 'ar arDZ arEG arMA arSA arTN bs ca ckb cs da de deAT el enAU enCA enGB enIE enIN enNZ enUS enZA eo es et eu faIR fi fr frCA frCH fy gl gu he hr ht hu id is it itCH ja jaHira ka km ko lv mk mn ms mt nb nl nlBE pl pt ptBR ro ru se sk sl sq sr srLatn sv ta te th tr ug uk uz uzCyrl vi zhCN zhHK zhTW'
const dayjsPlugins = 'advancedFormat arraySupport badMutable bigIntSupport buddhistEra calendar customParseFormat dayOfYear devHelper duration isBetween isLeapYear isMoment isSameOrAfter isSameOrBefore isToday isTomorrow isYesterday isoWeek isoWeeksInYear localeData localizedFormat minMax negativeYear objectSupport pluralGetSet preParsePostFormat quarterOfYear relativeTime timezone toArray toObject updateLocale utc weekOfYear weekYear weekday'
const dayjsLocales = 'af am ar-dz ar-iq ar-kw ar-ly ar-ma ar-sa ar-tn ar az be bg bi bm bn-bd bn bo br bs ca cs cv cy da de-at de-ch de dv el en-au en-ca en-gb en-ie en-il en-in en-nz en-sg en-tt en eo es-do es-mx es-pr es-us es et eu fa fi fo fr-ca fr-ch fr fy ga gd gl gom-latn gu he hi hr ht hu hy-am id is it-ch it ja jv ka kk km kn ko ku ky lb lo lt lv me mi mk ml mn mr ms-my ms mt my nb ne nl-be nl nn oc-lnc pa-in pl pt-br pt rn ro ru rw sd se si sk sl sq sr-cyrl sr ss sv-fi sv sw ta te tet tg th tk tl-ph tlh tr tzl tzm-latn tzm ug-cn uk ur uz-latn uz vi x-pseudo yo zh-cn zh-hk zh-tw zh'
/** ptBR is pt-BR. */
const fileOfLocale = (name) => name.replace(/^([a-z]+)([A-Z])/, '$1-$2')
const each = (names, module) => Object.fromEntries(names.split(' ').flatMap(module))
const command = '@tessurix/react/command'
const vaul = '@tessurix/react/drawer'
const otp = '@tessurix/react/otp'
const calendar = '@tessurix/react/calendar'
const zone = '@tessurix/runtime/date-zone'
/** The names of version 10, and the ones that only existed in version 9. */
const partsOfCalendar =
  'Animation Button ButtonProps CalendarDay CalendarMonth CalendarWeek Caption CaptionLabel CaptionLabelProps CaptionProps Chevron ChevronProps ClassNames CustomComponents DateAfter DateBefore DateFnsMonth DateInterval DateLib DateLibOptions DateRange Day DayButton DayButtonProps DayClickEventHandler DayEventHandler DayFlag DayFocusEventHandler DayKeyboardEventHandler DayLabel DayMouseEventHandler DayOfWeek DayPicker DayPickerContext DayPickerDefaultProps DayPickerLocale DayPickerLocaleLabels DayPickerMultipleProps DayPickerProps DayPickerRangeProps DayPickerSingleProps DayPointerEventHandler DayProps DaySelectionMode DayTouchEventHandler Dropdown DropdownNav DropdownNavProps DropdownOption DropdownProps Footer FooterProps FormatOptions Formatters InternalModifier LabelOptions Labels Locale Matcher Mode Modifier Modifiers ModifiersClassNames ModifiersStyles Month MonthCaption MonthCaptionProps MonthChangeEventHandler MonthGrid MonthGridProps MonthProps MonthYearOrder Months MonthsDropdown MonthsProps MoveFocusBy MoveFocusDir Nav NavButtonLabel NavProps NextMonthButton NextMonthButtonProps Numerals OnSelectHandler Option OptionProps PreviousMonthButton PreviousMonthButtonProps PropsBase PropsMulti PropsMultiRequired PropsRange PropsRangeRequired PropsSingle PropsSingleRequired Root RootProps Row RowProps Select SelectHandler SelectHandlerMulti SelectHandlerRange SelectHandlerSingle SelectMultipleEventHandler SelectProps SelectRangeEventHandler SelectSingleEventHandler SelectedMulti SelectedRange SelectedSingle SelectedValue Selection SelectionState Styles TZDate UI Week WeekNumber WeekNumberHeader WeekNumberHeaderProps WeekNumberLabel WeekNumberProps WeekProps Weekday WeekdayLabel WeekdayProps Weekdays WeekdaysProps Weeks WeeksProps YearsDropdown addToRange dateLib dateMatchModifiers dayPickerContext defaultDateLib defaultLocale formatCaption formatDay formatMonthCaption formatMonthDropdown formatWeekNumber formatWeekNumberHeader formatWeekdayName formatYearCaption formatYearDropdown getDefaultClassNames isDateAfterType isDateBeforeType isDateInRange isDateInterval isDateRange isDatesArray isDayOfWeekType isMatch labelCaption labelDay labelDayButton labelGrid labelGridcell labelMonthDropdown labelNav labelNext labelPrevious labelWeekNumber labelWeekNumberHeader labelWeekday labelYearDropdown rangeContainsDayOfWeek rangeContainsModifiers rangeIncludesDate rangeOverlaps useDayPicker useNavigation'
const dates = {
  'date-fns': same(date, dateFunctions + ' ContextFn ContextOptions DateArg DateValues Day Duration DurationUnit Era FirstWeekContainsDate FirstWeekContainsDateOptions FormatDistanceOptions FormatDistanceStrictOptions FormatDistanceStrictUnit FormatDistanceToken FormatDurationOptions FormatOptions FormatPart FormatRelativeToken ISOFormatOptions Interval IntlFormatDistanceOptions IntlFormatDistanceUnit Locale LocaleDayPeriod LocaleUnit LocaleWidth LocalizedOptions Month NormalizedInterval ParseOptions Quarter RoundingMethod RoundingOptions StepOptions WeekOptions'),
  'date-fns/constants': same(date, 'constructFromSymbol daysInWeek daysInYear maxTime millisecondsInDay millisecondsInHour millisecondsInMinute millisecondsInSecond millisecondsInWeek minTime minutesInDay minutesInHour minutesInMonth minutesInYear monthsInQuarter monthsInYear quartersInYear secondsInDay secondsInHour secondsInMinute secondsInMonth secondsInQuarter secondsInWeek secondsInYear'),
  'date-fns/locale': same(languages, dateLocales + ' Locale'),
  ...each(dateFunctions, (name) => [['date-fns/' + name, same(date, name)]]),
  ...each(dateLocales, (name) => [['date-fns/locale/' + fileOfLocale(name), same(languages, name)]]),
  dayjs: same(dayjs, 'default ConfigType ConfigTypeMap Dayjs DayjsFactory FormatObject ILocale ManipulateType OpUnitType OptionType PluginFunc QUnitType UnitType UnitTypeLong UnitTypeLongPlural UnitTypeShort'),
  // dayjs/plugin/utc, dayjs/plugin/utc.js and dayjs/esm/plugin/utc.
  ...Object.fromEntries(
    [...dayjsPlugins.split(' ').map((name) => 'plugin/' + name), ...dayjsLocales.split(' ').map((name) => 'locale/' + name)].flatMap((path) =>
      ['dayjs/' + path, `dayjs/${path}.js`, 'dayjs/esm/' + path].map((spec) => [spec, { default: [`${dayjs}/${path}`], '': [`${dayjs}/${path}`] }]),
    ),
  ),
}
/** package → where each name is now. A name that is not here keeps the package in the whole project. */
const toaster = '@tessurix/react/toaster'
const hot = '@tessurix/react/hot-toast'
const hotTypes = 'DefaultToastOptions IconTheme Renderable Toast ToastOptions ToastPosition ToastType ToasterProps ValueFunction ValueOrFunction'
export const own = {
  ...radix,
  // Each name is a whole module there.
  'radix-ui': Object.fromEntries(Object.entries(primitives).map(([slug, [root]]) => [root, [placeOfRadix(slug), '*']])),
  clsx: { default: [classes, 'clsx'], clsx: [classes], ClassValue: [classes], ClassArray: [classes], ClassDictionary: [classes] },
  'class-variance-authority': { cva: [classes], cx: [classes], VariantProps: [classes] },
  'next-themes': { ThemeProvider: [theme], useTheme: [theme], ThemeProviderProps: [theme], UseThemeProps: [theme], Attribute: [theme] },
  'next-themes/dist/types': { ThemeProviderProps: [theme], UseThemeProps: [theme], Attribute: [theme] },
  zustand: same(store, 'create createStore useStore StateCreator StoreApi UseBoundStore ExtractState'),
  'zustand/react': same(store, 'create useStore UseBoundStore'),
  'zustand/vanilla': same(store, 'createStore StateCreator StoreApi ExtractState'),
  'zustand/middleware': same(store, 'persist createJSONStorage devtools subscribeWithSelector combine redux PersistOptions PersistStorage StateStorage StorageValue DevtoolsOptions'),
  'zustand/shallow': same(store, 'shallow useShallow'),
  'zustand/vanilla/shallow': same(store, 'shallow'),
  'zustand/react/shallow': same(store, 'useShallow'),
  nuqs: same(search, parsers + ' useQueryState useQueryStates UseQueryStateReturn UseQueryStatesReturn'),
  'nuqs/server': same('@tessurix/runtime/search', parsers + ' createSearchParamsCache'),
  'nuqs/adapters/next': adapter,
  'nuqs/adapters/next/app': adapter,
  'nuqs/adapters/next/pages': adapter,
  'nextjs-toploader': { default: ['@tessurix/react/progress', 'ProgressBar'], NextTopLoaderProps: ['@tessurix/react/progress', 'ProgressBarProps'] },
  'nextjs-toploader/app': { useRouter: ['@tessurix/react/navigation'] },
  '@tanstack/react-query': same(query, queries + ' ' + queriesOfReact),
  '@tanstack/query-core': same('@tessurix/runtime/query', queries),
  '@tanstack/react-query-devtools': same(tools, 'ReactQueryDevtools ReactQueryDevtoolsPanel DevtoolsPanelOptions'),
  swr: { ...same(swr, swrTypes + ' SWRGlobalConfig unstable_serialize'), default: [swr, 'useSWR'] },
  'swr/_internal': same(swr, swrTypes + ' PublicConfiguration FullConfiguration'),
  'swr/immutable': { default: [swr, 'useSWRImmutable'] },
  'swr/infinite': { ...same(swr, 'SWRInfiniteConfiguration SWRInfiniteFetcher SWRInfiniteHook SWRInfiniteKeyLoader SWRInfiniteKeyedMutator SWRInfiniteResponse'), default: [swr, 'useSWRInfinite'], unstable_serialize: [swr, 'unstable_serialize_infinite'] },
  'swr/mutation': { ...same(swr, 'MutationFetcher SWRMutationConfiguration SWRMutationResponse TriggerWithArgs TriggerWithOptionsArgs TriggerWithoutArgs'), default: [swr, 'useSWRMutation'] },
  'swr/subscription': { ...same(swr, 'SWRSubscription SWRSubscriptionOptions SWRSubscriptionResponse'), default: [swr, 'useSWRSubscription'] },
  'react-hook-form': same(fields, forms),
  '@hookform/error-message': same(fields, 'ErrorMessage'),
  '@hookform/resolvers': same(resolvers, 'toNestErrors validateFieldsNatively'),
  '@hookform/resolvers/zod': same(resolvers, 'zodResolver'),
  '@hookform/resolvers/yup': same(resolvers, 'yupResolver'),
  '@hookform/resolvers/valibot': same(resolvers, 'valibotResolver'),
  '@hookform/resolvers/standard-schema': same(resolvers, 'standardSchemaResolver'),
  '@hookform/resolvers/arktype': same(resolvers, 'arktypeResolver'),
  '@hookform/resolvers/superstruct': same(resolvers, 'superstructResolver'),
  '@hookform/resolvers/joi': same(resolvers, 'joiResolver'),
  'usehooks-ts': same(helpers, hooks),
  'use-debounce': same(helpers, 'useDebounce useDebouncedCallback useThrottledCallback CallOptions ControlFunctions DebouncedState Options'),
  'react-intersection-observer': same(helpers, 'InView InViewHookResponse IntersectionChangeEffect IntersectionEffectOptions IntersectionObserverInitWithOptions IntersectionObserverProps IntersectionOptions ObserverInstanceCallback PlainChildrenProps defaultFallbackInView observe useInView useOnInView'),
  'react-hotkeys-hook': { ...same(helpers, 'HotkeyCallback HotkeysProvider Keys isHotkeyPressed useHotkeys useHotkeysContext useRecordHotkeys'), Options: [helpers, 'ShortcutOptions'] },
  'react-dropzone': { ...same(drop, 'Accept AcceptGroup DragFileRejection DropEvent DropzoneInputProps DropzoneOptions DropzoneProps DropzoneRef DropzoneRootProps DropzoneState ErrorCode FileError FileRejection FileWithPath ValidatorResult useDropzone'), default: [drop, 'Dropzone'] },
  'motion/react': same(motion, animations),
  'framer-motion': same(motion, animations),
  motion: same('@tessurix/runtime/motion', animationsOfPages),
  'framer-motion/dom': same('@tessurix/runtime/motion', animationsOfPages),
  'motion/mini': same('@tessurix/runtime/motion', 'animate'),
  'motion/react-mini': { useAnimate: [motion] },
  '@formkit/auto-animate': { default: ['@tessurix/runtime/motion', 'autoAnimate'], autoAnimate: ['@tessurix/runtime/motion'], AutoAnimateOptions: ['@tessurix/runtime/motion'], AnimationController: ['@tessurix/runtime/motion'] },
  '@formkit/auto-animate/react': { useAutoAnimate: [motion] },
  '@dnd-kit/core': same(drag, 'Activator Activators Active Announcements AutoScrollActivator AutoScrollOptions CancelDrop ClientRect Collision CollisionDescriptor CollisionDetection Data DataRef DistanceMeasurement DndContext DndContextDescriptor DndContextProps DndMonitorArguments DndMonitorListener DragAbortEvent DragCancelEvent DragEndEvent DragMoveEvent DragOverEvent DragOverlay DragOverlayProps DragPendingEvent DragStartEvent DraggableAttributes DraggableMeasuring DraggableNode DraggableSyntheticListeners DropAnimation DropAnimationFunction DropAnimationFunctionArguments DropAnimationKeyframeResolver DropAnimationSideEffects DroppableContainer DroppableContainers DroppableMeasuring KeyboardCode KeyboardCodes KeyboardCoordinateGetter KeyboardSensor KeyboardSensorOptions KeyboardSensorProps MeasuringConfiguration MeasuringFrequency MeasuringStrategy Modifier Modifiers MouseSensor MouseSensorOptions Over PointerActivationConstraint PointerEventHandlers PointerSensor PointerSensorOptions PointerSensorProps ScreenReaderInstructions Sensor SensorContext SensorDescriptor SensorHandler SensorInstance SensorOptions SensorProps SensorResponse Sensors TouchSensor TouchSensorOptions Translate TraversalOrder UniqueIdentifier UseDndContextReturnValue UseDraggableArguments UseDroppableArguments applyModifiers closestCenter closestCorners defaultAnnouncements defaultCoordinates defaultDropAnimation defaultDropAnimationSideEffects defaultKeyboardCoordinateGetter defaultScreenReaderInstructions getClientRect getFirstCollision getScrollableAncestors pointerWithin rectIntersection useDndContext useDndMonitor useDraggable useDroppable useSensor useSensors'),
  '@dnd-kit/sortable': same(drag, 'AnimateLayoutChanges NewIndexGetter SortableContext SortableContextProps SortableData SortingStrategy UseSortableArguments arrayMove arraySwap defaultAnimateLayoutChanges defaultNewIndexGetter hasSortableData horizontalListSortingStrategy rectSortingStrategy rectSwappingStrategy sortableKeyboardCoordinates useSortable verticalListSortingStrategy'),
  '@dnd-kit/utilities': same(drag, 'Arguments CSS Coordinates DeepRequired FirstArgument Transform Transition Without add canUseDOM findFirstFocusableNode getEventCoordinates getOwnerDocument getWindow hasViewportRelativeCoordinates isDocument isHTMLElement isKeyboardEvent isNode isSVGElement isTouchEvent isWindow subtract useCombinedRefs useEvent useInterval useIsomorphicLayoutEffect useLatestValue useLazyMemo useNodeRef usePrevious useUniqueId'),
  '@dnd-kit/modifiers': same(drag, 'createSnapModifier restrictToFirstScrollableAncestor restrictToHorizontalAxis restrictToParentElement restrictToVerticalAxis restrictToWindowEdges snapCenterToCursor'),
  'react-email': allEmails,
  '@react-email/components': allEmails,
  '@react-email/render': emails,
  ...Object.fromEntries(Object.entries(emailElements).map(([name, names]) => ['@react-email/' + name, same(email, names)])),
  '@t3-oss/env-nextjs': same(env, 'createEnv'),
  '@t3-oss/env-core': same(env, 'BaseOptions CreateEnv EnvOptions StandardSchemaDictionary StandardSchemaV1 createEnv'),
  '@t3-oss/env-nextjs/presets-zod': same(env, services),
  '@t3-oss/env-nextjs/presets-valibot': same(env, services),
  '@t3-oss/env-nextjs/presets-arktype': same(env, services),
  '@t3-oss/env-core/presets-zod': same(env, services),
  '@t3-oss/env-core/presets-valibot': same(env, services),
  '@t3-oss/env-core/presets-arktype': same(env, services),
  uuid: same(id, 'MAX NIL parse stringify v1 v1ToV6 v3 v4 v5 v6 v6ToV1 v7 validate version UUIDTypes Version1Options Version4Options Version6Options Version7Options'),
  nanoid: same(id, 'nanoid customAlphabet customRandom urlAlphabet random'),
  'nanoid/non-secure': { nanoid: [id, 'quickId'], customAlphabet: [id, 'quickAlphabet'] },
  'js-cookie': { default: ['@tessurix/runtime/cookies', 'Cookies'], ...same('@tessurix/runtime/cookies', 'CookieAttributes CookieReadConverter CookieWriteConverter CookiesStatic Converter') },
  ms: { default: [text, 'ms'], ...same(text, 'StringValue Unit UnitAnyCase') },
  slugify: { default: [text, 'slugify'] },
  ...dates,
  dotenv: { default: [dotenv, 'dotenv'], ...same(dotenv, 'config configDotenv parse populate DotenvConfigOptions DotenvConfigOutput DotenvParseOptions DotenvParseOutput DotenvPopulateInput DotenvPopulateOptions DotenvPopulateOutput') },
  // The name '' is an import without names.
  'dotenv/config': { '': [dotenv + '/config'] },
  'dotenv/config.js': { '': [dotenv + '/config'] },
  'react-textarea-autosize': { default: ['@tessurix/react/textarea', 'TextareaAutosize'], ...same('@tessurix/react/textarea', 'TextareaAutosizeProps TextareaHeightChangeMeta') },
  sonner: same(toaster, 'Toaster toast useSonner Action ExternalToast ToastClassnames ToastT ToastToDismiss ToasterProps'),
  // The own one brings its CSS.
  'sonner/dist/styles.css': { '': [] },
  'react-hot-toast': { default: [hot], ...same(hot, 'toast Toaster ToastBar ToastIcon CheckmarkIcon ErrorIcon LoaderIcon useToaster useToasterStore resolveValue ' + hotTypes) },
  'react-hot-toast/headless': { default: [hot], ...same(hot, 'toast useToaster useToasterStore resolveValue ' + hotTypes) },
  cmdk: same(command, 'Command CommandRoot CommandList CommandItem CommandInput CommandGroup CommandSeparator CommandDialog CommandEmpty CommandLoading defaultFilter useCommandState'),
  vaul: same(vaul, 'Drawer Root NestedRoot Content Overlay Portal Handle ContentProps DialogProps HandleProps WithFadeFromProps WithoutFadeFromProps'),
  'input-otp': same(otp, 'OTPInput OTPInputContext REGEXP_ONLY_CHARS REGEXP_ONLY_DIGITS REGEXP_ONLY_DIGITS_AND_CHARS OTPInputProps RenderProps SlotProps'),
  'react-day-picker': same(calendar, partsOfCalendar),
  'react-day-picker/locale': same(calendar + '-locale', dateLocales + ' DayPickerLocale DayPickerLocaleLabels Locale'),
  ...each(dateLocales, (name) => [['react-day-picker/locale/' + fileOfLocale(name), same(calendar + '-locale', name)]]),
  ...each('style src/style dist/style', (name) => [['react-day-picker/' + name + '.css', { '': [calendar + '.css'] }]]),
  'embla-carousel': { default: [carousel, 'EmblaCarousel'], ...same(carousel, 'CreateOptionsType CreatePluginType EmblaCarouselType EmblaEventListType EmblaEventType EmblaOptionsType EmblaPluginType EmblaPluginsType EngineType OptionsHandlerType ScrollBodyType') },
  'embla-carousel-react': { default: ['@tessurix/react/carousel', 'useEmblaCarousel'], ...same('@tessurix/react/carousel', 'EmblaViewportRefType UseEmblaCarouselType') },
  'embla-carousel-autoplay': { default: [carousel + '-autoplay', 'Autoplay'], ...same(carousel + '-autoplay', 'AutoplayOptionsType AutoplayType') },
  // The version 4. The names of the version 3 are in classicPanels.
  'react-resizable-panels': same(panels, 'Group Panel Separator SeparatorOverlay isCoarsePointer useDefaultLayout useGroupCallbackRef useGroupRef useIsResizing usePanelCallbackRef usePanelRef useParentGroup useParentPanel GroupImperativeHandle GroupProps Layout LayoutChangedMeta LayoutStorage OnGroupLayoutChange OnGroupLayoutChanged OnPanelResize Orientation PanelImperativeHandle PanelProps PanelSize ParentGroup ParentPanel ResizePreviewMode SeparatorOverlayProps SeparatorProps SizeUnit SnapBehavior'),
  '@tanstack/react-virtual': same(virtual, 'FollowOnAppend Key LaneAssignmentMode NoInfer PartialKeys Range ReactVirtualizer ReactVirtualizerOptions Rect ScrollAlignment ScrollAnchor ScrollBehavior ScrollDirection ScrollToIndexOptions ScrollToOffsetOptions ScrollToOptions VirtualItem Virtualizer VirtualizerOptions defaultKeyExtractor defaultRangeExtractor elementScroll measureElement observeElementOffset observeElementRect observeWindowOffset observeWindowRect useVirtualizer useWindowVirtualizer windowScroll'),
  '@tanstack/virtual-core': same('@tessurix/runtime/virtual', 'FollowOnAppend Key LaneAssignmentMode NoInfer PartialKeys Range Rect ScrollAlignment ScrollAnchor ScrollBehavior ScrollDirection ScrollToIndexOptions ScrollToOffsetOptions ScrollToOptions VirtualItem Virtualizer VirtualizerOptions defaultKeyExtractor defaultRangeExtractor elementScroll measureElement observeElementOffset observeElementRect observeWindowOffset observeWindowRect windowScroll'),
  // The version 2. The names of the version 1 are in classicWindow.
  'react-window': same(windowed, 'Align CellComponentProps DynamicRowHeight Grid GridImperativeAPI GridProps List ListImperativeAPI ListProps RowComponentProps VirtualItem Virtualizer VirtualizerOptions getScrollbarSize useDynamicRowHeight useGridCallbackRef useGridRef useIsScrolling useListCallbackRef useListRef useVirtualizer'),
  'react-virtuoso': same(virtuoso, 'CalculateViewLocation CalculateViewLocationParams Components ComputeItemKey ContextProp ElementDimensions FillerRowProps FixedFooterContent FixedHeaderContent FlatIndexLocationWithAlign FlatScrollIntoViewLocation FollowOutput FollowOutputCallback FollowOutputScalarType Gap GridComponents GridComputeItemKey GridIndexLocation GridItem GridItemContent GridItemProps GridListProps GridRootProps GridScrollSeekPlaceholderProps GridStateSnapshot GroupContent GroupIndexLocationWithAlign GroupItem GroupItemContent GroupProps GroupedScrollIntoViewLocation GroupedTableVirtuoso GroupedTableVirtuosoHandle GroupedTableVirtuosoProps GroupedVirtuoso GroupedVirtuosoHandle GroupedVirtuosoProps IndexLocationWithAlign Item ItemContent ItemProps ListItem ListProps ListRange ListRootProps LocationOptions LogLevel RecordItem ScrollContainerState ScrollIntoViewLocation ScrollIntoViewLocationOptions ScrollSeekConfiguration ScrollSeekPlaceholderProps ScrollSeekToggle ScrollerProps SizeFunction SizeRange StateCallback StateSnapshot TableBodyProps TableComponents TableProps TableRootProps TableVirtuoso TableVirtuosoHandle TableVirtuosoProps TopItemListProps Virtuoso VirtuosoGrid VirtuosoGridHandle VirtuosoGridMockContext VirtuosoGridMockContextValue VirtuosoGridProps VirtuosoHandle VirtuosoMockContext VirtuosoMockContextValue VirtuosoProps WindowViewportInfo'),
  // The version 8. A newer one has another way to make the table, and stays.
  '@tanstack/react-table': same(table, 'AccessorColumnDef AccessorFn AccessorFnColumnDef AccessorFnColumnDefBase AccessorKeyColumnDef AccessorKeyColumnDefBase AggregationFn AggregationFnOption AggregationFns AnyRender BuiltInAggregationFn BuiltInFilterFn BuiltInSortingFn Cell CellContext Column ColumnDef ColumnDefBase ColumnDefResolved ColumnDefTemplate ColumnDefaultOptions ColumnFaceting ColumnFilter ColumnFilterAutoRemoveTestFn ColumnFiltering ColumnFiltersColumn ColumnFiltersColumnDef ColumnFiltersInstance ColumnFiltersOptions ColumnFiltersRow ColumnFiltersState ColumnFiltersTableState ColumnGrouping ColumnHelper ColumnMeta ColumnOrderColumn ColumnOrderDefaultOptions ColumnOrderInstance ColumnOrderOptions ColumnOrderState ColumnOrderTableState ColumnOrdering ColumnPinning ColumnPinningColumn ColumnPinningColumnDef ColumnPinningDefaultOptions ColumnPinningInstance ColumnPinningOptions ColumnPinningPosition ColumnPinningRow ColumnPinningState ColumnPinningTableState ColumnResizeDirection ColumnResizeMode ColumnSizing ColumnSizingColumn ColumnSizingColumnDef ColumnSizingDefaultOptions ColumnSizingHeader ColumnSizingInfoState ColumnSizingInstance ColumnSizingOptions ColumnSizingState ColumnSizingTableState ColumnSort ColumnVisibility CoreCell CoreColumn CoreHeader CoreHeaderGroup CoreInstance CoreOptions CoreRow CoreTableState CustomAggregationFns CustomFilterFns CustomSortingFns DeepKeys DeepValue DisplayColumnDef ExpandedInstance ExpandedOptions ExpandedRow ExpandedState ExpandedStateList ExpandedTableState FacetedColumn FacetedOptions FilterFn FilterFnOption FilterFns FilterMeta Getter GlobalFaceting GlobalFacetingInstance GlobalFilterColumn GlobalFilterColumnDef GlobalFilterInstance GlobalFilterOptions GlobalFilterTableState GlobalFiltering GroupColumnDef GroupingCell GroupingColumn GroupingColumnDef GroupingColumnMode GroupingInstance GroupingOptions GroupingRow GroupingState GroupingTableState Header HeaderContext HeaderGroup Headers HeadersInstance IdIdentifier IdentifiedColumnDef InitialTableState IsAny IsKnown NoInfer OnChangeFn Overwrite PaginationDefaultOptions PaginationInitialTableState PaginationInstance PaginationOptions PaginationState PaginationTableState PartialKeys Renderable RequiredKeys ResolvedColumnFilter Row RowData RowExpanding RowModel RowPagination RowPinning RowPinningDefaultOptions RowPinningInstance RowPinningOptions RowPinningPosition RowPinningRow RowPinningState RowPinningTableState RowSelection RowSelectionInstance RowSelectionOptions RowSelectionRow RowSelectionState RowSelectionTableState RowSorting SortDirection SortingColumn SortingColumnDef SortingFn SortingFnOption SortingFns SortingInstance SortingOptions SortingState SortingTableState StringHeaderIdentifier StringOrTemplateHeader Table TableFeature TableMeta TableOptions TableOptionsResolved TableState TransformFilterValueFn UnionToIntersection Updater VisibilityColumn VisibilityColumnDef VisibilityDefaultOptions VisibilityInstance VisibilityOptions VisibilityRow VisibilityState VisibilityTableState _getVisibleLeafColumns aggregationFns buildHeaderGroups createCell createColumn createColumnHelper createRow createTable defaultColumnSizing expandRows filterFns flattenBy flexRender functionalUpdate getCoreRowModel getExpandedRowModel getFacetedMinMaxValues getFacetedRowModel getFacetedUniqueValues getFilteredRowModel getGroupedRowModel getMemoOptions getPaginationRowModel getSortedRowModel isFunction isNumberArray isRowSelected isSubRowSelected makeStateUpdater memo noop orderColumns passiveEventSupported reSplitAlphaNumeric selectRowsFn shouldAutoRemoveFilter sortingFns useReactTable'),
  '@tanstack/table-core': same('@tessurix/runtime/table-classic', 'AccessorColumnDef AccessorFn AccessorFnColumnDef AccessorFnColumnDefBase AccessorKeyColumnDef AccessorKeyColumnDefBase AggregationFn AggregationFnOption AggregationFns AnyRender BuiltInAggregationFn BuiltInFilterFn BuiltInSortingFn Cell CellContext Column ColumnDef ColumnDefBase ColumnDefResolved ColumnDefTemplate ColumnDefaultOptions ColumnFaceting ColumnFilter ColumnFilterAutoRemoveTestFn ColumnFiltering ColumnFiltersColumn ColumnFiltersColumnDef ColumnFiltersInstance ColumnFiltersOptions ColumnFiltersRow ColumnFiltersState ColumnFiltersTableState ColumnGrouping ColumnHelper ColumnMeta ColumnOrderColumn ColumnOrderDefaultOptions ColumnOrderInstance ColumnOrderOptions ColumnOrderState ColumnOrderTableState ColumnOrdering ColumnPinning ColumnPinningColumn ColumnPinningColumnDef ColumnPinningDefaultOptions ColumnPinningInstance ColumnPinningOptions ColumnPinningPosition ColumnPinningRow ColumnPinningState ColumnPinningTableState ColumnResizeDirection ColumnResizeMode ColumnSizing ColumnSizingColumn ColumnSizingColumnDef ColumnSizingDefaultOptions ColumnSizingHeader ColumnSizingInfoState ColumnSizingInstance ColumnSizingOptions ColumnSizingState ColumnSizingTableState ColumnSort ColumnVisibility CoreCell CoreColumn CoreHeader CoreHeaderGroup CoreInstance CoreOptions CoreRow CoreTableState CustomAggregationFns CustomFilterFns CustomSortingFns DeepKeys DeepValue DisplayColumnDef ExpandedInstance ExpandedOptions ExpandedRow ExpandedState ExpandedStateList ExpandedTableState FacetedColumn FacetedOptions FilterFn FilterFnOption FilterFns FilterMeta Getter GlobalFaceting GlobalFacetingInstance GlobalFilterColumn GlobalFilterColumnDef GlobalFilterInstance GlobalFilterOptions GlobalFilterTableState GlobalFiltering GroupColumnDef GroupingCell GroupingColumn GroupingColumnDef GroupingColumnMode GroupingInstance GroupingOptions GroupingRow GroupingState GroupingTableState Header HeaderContext HeaderGroup Headers HeadersInstance IdIdentifier IdentifiedColumnDef InitialTableState IsAny IsKnown NoInfer OnChangeFn Overwrite PaginationDefaultOptions PaginationInitialTableState PaginationInstance PaginationOptions PaginationState PaginationTableState PartialKeys RequiredKeys ResolvedColumnFilter Row RowData RowExpanding RowModel RowPagination RowPinning RowPinningDefaultOptions RowPinningInstance RowPinningOptions RowPinningPosition RowPinningRow RowPinningState RowPinningTableState RowSelection RowSelectionInstance RowSelectionOptions RowSelectionRow RowSelectionState RowSelectionTableState RowSorting SortDirection SortingColumn SortingColumnDef SortingFn SortingFnOption SortingFns SortingInstance SortingOptions SortingState SortingTableState StringHeaderIdentifier StringOrTemplateHeader Table TableFeature TableMeta TableOptions TableOptionsResolved TableState TransformFilterValueFn UnionToIntersection Updater VisibilityColumn VisibilityColumnDef VisibilityDefaultOptions VisibilityInstance VisibilityOptions VisibilityRow VisibilityState VisibilityTableState _getVisibleLeafColumns aggregationFns buildHeaderGroups createCell createColumn createColumnHelper createRow createTable defaultColumnSizing expandRows filterFns flattenBy functionalUpdate getCoreRowModel getExpandedRowModel getFacetedMinMaxValues getFacetedRowModel getFacetedUniqueValues getFilteredRowModel getGroupedRowModel getMemoOptions getPaginationRowModel getSortedRowModel isFunction isNumberArray isRowSelected isSubRowSelected makeStateUpdater memo noop orderColumns passiveEventSupported reSplitAlphaNumeric selectRowsFn shouldAutoRemoveFilter sortingFns'),
  '@date-fns/tz': same(zone, 'TZDate TZDateMini constructFromSymbol tz tzName tzOffset tzScan TZChange TZChangeInterval TZNameFormat'),
  '@date-fns/tz/date': same(zone, 'TZDate TZDateMini'),
  '@date-fns/tz/date/mini': same(zone, 'TZDateMini'),
  '@date-fns/tz/constants': same(zone, 'constructFromSymbol'),
  '@date-fns/tz/tzScan': same(zone, 'tzScan TZChange TZChangeInterval'),
  ...each('tz tzName tzOffset', (name) => [['@date-fns/tz/' + name, same(zone, name)]]),
  ...smallOwn,
  ...partsOwn,
  ...stateOwn,
  ...fieldsOwn,
  '@ai-sdk/react': same(chat, 'Chat CreateUIMessage UIMessage UseChatHelpers UseChatOptions UseCompletionHelpers UseCompletionOptions UseObjectHelpers UseObjectOptions experimental_useObject useChat useCompletion useObject'),
}
/** What the screen takes from the AI SDK. The code of the server, with the models, stays with it. */
export const screenOfAi = {
  values:
    'DefaultChatTransport HttpChatTransport TextStreamChatTransport convertFileListToFileUIParts generateId getStaticToolName getToolName isCustomContentUIPart isDataUIPart isDynamicToolUIPart isFileUIPart isReasoningFileUIPart isReasoningUIPart isStaticToolUIPart isTextUIPart isToolUIPart lastAssistantMessageIsCompleteWithApprovalResponses lastAssistantMessageIsCompleteWithToolCalls'.split(' '),
  types:
    'ChatInit ChatOnDataCallback ChatOnErrorCallback ChatOnFinishCallback ChatOnToolCallCallback ChatRequestOptions ChatStatus ChatTransport CreateUIMessage CustomContentUIPart DataUIPart DeepPartial DynamicToolUIPart FileUIPart HttpChatTransportInitOptions PrepareReconnectToStreamRequest PrepareSendMessagesRequest ReasoningFileUIPart ReasoningUIPart SourceDocumentUIPart SourceUrlUIPart StepStartUIPart TextUIPart ToolUIPart UIDataTypes UIMessage UIMessageChunk UIMessagePart UITool UIToolInvocation UITools'.split(' '),
}
/** import * as motion from 'motion/react-client': the name inside the own module. */
export const bags = { 'motion/react-client': 'motion', 'framer-motion/client': 'motion', 'motion/react-m': 'm', 'framer-motion/m': 'm' }
/** The versions 2 and 3 of react-resizable-panels. Panel is in both, with other sizes and another handle. */
const classicPanels = same(panels + '-classic', 'DATA_ATTRIBUTES Panel PanelGroup PanelResizeHandle assert customizeGlobalCursorStyles disableGlobalCursorStyles enableGlobalCursorStyles getIntersectingRectangle getPanelElement getPanelElementsForGroup getPanelGroupElement getResizeHandleElement getResizeHandleElementIndex getResizeHandleElementsForGroup getResizeHandlePanelIds intersects setNonce usePanelGroupContext CustomCursorStyleConfig ImperativePanelGroupHandle ImperativePanelHandle PanelGroupOnLayout PanelGroupProps PanelGroupStorage PanelOnCollapse PanelOnExpand PanelOnResize PanelProps PanelResizeHandleOnDragging PanelResizeHandleProps PointerHitAreaMargins')
/** The version 1 of react-window, with the types of @types/react-window. */
const classicWindow = same(windowed + '-classic', 'CSSDirection Direction Layout ScrollDirection Align ReactElementType CommonProps ListChildComponentProps ListOnItemsRenderedProps ListOnScrollProps ListItemKeySelector ListProps FixedSizeListProps VariableSizeListProps GridChildComponentProps GridOnItemsRenderedProps GridOnScrollProps GridItemKeySelector GridProps FixedSizeGridProps VariableSizeGridProps FixedSizeList VariableSizeList FixedSizeGrid VariableSizeGrid areEqual shouldComponentUpdate')
/** The older versions of a package that changed its names, and how each version starts. */
const classics = {
  'react-resizable-panels': [[/^\D*[23]\b/, classicPanels, panels + '-classic']],
  'react-window': [[/^\D*1\b/, classicWindow, windowed + '-classic']],
  ...smallClassics,
  ...partsClassics,
  ...stateClassics,
  ...fieldsClassics,
}
/** The same names in one place, so import('…') changes too. */
const whole = { ...smallWhole, ...partsWhole, ...stateWhole, ...fieldsWhole, '@tanstack/react-virtual': virtual, 'react-window': windowed, 'react-virtuoso': virtuoso, '@tanstack/react-table': table, 'react-resizable-panels': panels, cmdk: command, vaul, 'input-otp': otp, 'react-day-picker': calendar, 'react-day-picker/locale': calendar + '-locale', '@date-fns/tz': zone, sonner: toaster, 'react-hot-toast': hot, 'react-hot-toast/headless': hot, ...Object.fromEntries(Object.keys(dates).filter((spec) => !spec.startsWith('date-fns')).map((spec) => [spec, dates[spec].default[0]])), 'date-fns': date, 'date-fns/locale': languages, ...Object.fromEntries(Object.keys(primitives).map((slug) => ['@radix-ui/react-' + slug, placeOfRadix(slug)])), '@ai-sdk/react': chat, '@tanstack/react-query-devtools': tools, 'react-hook-form': fields, 'motion/react': motion, 'framer-motion': motion, '@dnd-kit/core': drag, '@dnd-kit/sortable': drag, '@dnd-kit/utilities': drag, '@dnd-kit/modifiers': drag, 'react-email': email, '@react-email/components': email, '@react-email/render': email }
/** What only works together. */
const together = [
  ['@tanstack/react-query', '@tanstack/query-core', '@tanstack/react-query-devtools'],
  ['react-hook-form', '@hookform/resolvers', '@hookform/error-message'],
  ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities', '@dnd-kit/modifiers'],
  ['@t3-oss/env-nextjs', '@t3-oss/env-core'],
  ['@ai-sdk/react'],
  // Another package that has it inside gives its dates to the project, and takes the ones of the project.
  ['dayjs'],
  ['embla-carousel', 'embla-carousel-react', 'embla-carousel-autoplay'],
  ['@tanstack/react-table', '@tanstack/table-core'],
  ['@tanstack/react-virtual', '@tanstack/virtual-core'],
  // A change of one is a notice for the other.
  ['react-cookie', 'universal-cookie'],
  // The list of the notices is only one.
  ['sonner'],
  ['react-hot-toast'],
  ['react-email', '@react-email/components', '@react-email/render', ...Object.keys(emailElements).map((name) => '@react-email/' + name)],
]
/** The first version with the names of today. An older one stays in the project. */
const since = { ...smallSince, ...partsSince, ...stateSince, ...fieldsSince, ...Object.fromEntries(Object.keys(radix).map((name) => [name, 1])), '@ai-sdk/react': 2, nanoid: 3, 'date-fns': 3, dayjs: 1, 'js-cookie': 3, slugify: 1, 'react-textarea-autosize': 8, 'embla-carousel': 8, 'embla-carousel-react': 8, 'embla-carousel-autoplay': 8, 'react-resizable-panels': 2, '@tanstack/react-virtual': 3, '@tanstack/virtual-core': 3, 'react-window': 1, 'react-virtuoso': 4, '@tanstack/react-table': 8, '@tanstack/table-core': 8, cmdk: 1, vaul: 1, 'input-otp': 1, 'react-day-picker': 9, '@date-fns/tz': 1, sonner: 1, 'react-hot-toast': 2, 'react-email': 6, '@react-email/render': 1, zustand: 5, nuqs: 2, '@tanstack/react-query': 5, '@tanstack/query-core': 5, swr: 2, 'react-hook-form': 7, 'usehooks-ts': 3, 'react-hotkeys-hook': 4, 'react-intersection-observer': 9, 'use-debounce': 6, 'react-dropzone': 12, 'framer-motion': 7, motion: 10, '@dnd-kit/core': 6, '@dnd-kit/sortable': 7, '@dnd-kit/utilities': 3, '@dnd-kit/modifiers': 6 }
/** The last version with these names. A newer one stays in the project. */
const until = { '@tanstack/react-table': 8, '@tanstack/table-core': 8 }
const packageOf = (spec) => /^(@[^/]+\/)?[^/]*/.exec(spec)[0]
const known = new Set(Object.keys(own).map(packageOf))
const named = new RegExp(`['"\`](${[...known].join('|')})['"/]|TopLoader|resend`)

/** The packages that share the client of TanStack Query with the code of the project. */
const partners = /^@tanstack\/(react-)?query-(?!core$|devtools$)|^@trpc\/(tanstack-)?react-query$|^(@lukemorales\/query-key-factory|jotai-tanstack-query|wagmi|@refinedev\/core)$/
const majorOf = (base, name) => {
  const file = join(base, 'node_modules', name, 'package.json')
  return existsSync(file) ? Number.parseInt(JSON.parse(readFileSync(file, 'utf8')).version, 10) : Number.NaN
}
/** The packages that another one of the project expects to find, such as TanStack Query with tRPC. */
export function sharedPackages(base, dependencies) {
  const kept = new Set()
  for (const [name, range] of Object.entries(dependencies)) {
    // "^4.5.0 || ^5.0.0" accepts the new one.
    const majors = [...String(range).matchAll(/(?:^|[\s|^~>=<v])(\d+)/g)].map(([, major]) => Number(major))
    if (majors.length && Math.max(...majors) < since[name]) kept.add(name)
    // "latest" has no number: the version is the one that is installed.
    if (until[name] && !(Math.min(...(majors.length ? majors : [majorOf(base, name)])) <= until[name])) kept.add(name)
    // Its render() did not give a Promise yet.
    if (name === '@react-email/components' && /^\D*0\.0\.([01]?\d|2[0-5])$/.test(range)) kept.add(name)
    // They had the property css, of Emotion.
    if (name === 'react-spinners' && /^\D*0\.(\d|10)\b/.test(range)) kept.add(name)
    // Their Derived and Effect are gone since 0.9.
    if (/^@tanstack\/(react-)?store$/.test(name) && /^\D*0\.[0-8]\b/.test(range)) kept.add(name)
    if (known.has(name)) continue
    // They are made for its classes.
    if (/^@tanstack\/(react-form-(start|remix)|[a-z]+-form-adapter)$/.test(name)) kept.add('@tanstack/react-form')
    if (partners.test(name)) kept.add('@tanstack/react-query')
    if (/^jotai-/.test(name)) kept.add('jotai')
    // Its other plugins and its other frameworks are made for its engine.
    if (name.startsWith('embla-carousel-')) kept.add('embla-carousel')
    const file = join(base, 'node_modules', name, 'package.json')
    const { peerDependencies, dependencies: inner } = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
    for (const peer of Object.keys(peerDependencies ?? {})) if ((known.has(peer) || iconPackages.includes(peer)) && !(name === 'resend' && peer === '@react-email/render')) kept.add(peer)
    for (const one of together.flat()) if (inner?.[one]) kept.add(one)
  }
  return kept
}
/**
 * The classes of animation: tw-animate-css, and tailwindcss-animate in the CSS or in the plugins of tailwind.config.
 * config: the text of that file. Returns the new texts and the packages that they do not use any more.
 */
export function ownAnimations(css, config) {
  const sheet = '@tessurix/runtime/animate'
  const gone = []
  const next = css.replace(/^@import\s+(['"])tw-animate-css\1\s*;/gm, `@import '${sheet}.css';`)
  if (next !== css && !next.includes('tw-animate-css')) {
    css = next
    gone.push('tw-animate-css')
  }
  const old = 'tailwindcss-animate'
  const plugin = /^@plugin\s+(['"])tailwindcss-animate\1\s*;[ \t]*\n?/gm
  const without = config?.includes(old) ? withoutPlugin(config, old) : config
  const rest = css.replace(plugin, '')
  if ((rest !== css || without !== config) && !rest.includes(old) && !without?.includes(old)) {
    config = without
    // tw-animate-css has the same names, and its sizes are the ones that count when a project has both.
    css = css.includes(sheet) ? rest : `@import '${sheet}.css';\n@import '${sheet}-classic.css';\n` + rest
    gone.push(old)
  }
  return { css, config, gone }
}
/** plugins: [require('x')], or import x from 'x' and plugins: [x]. */
function withoutPlugin(text, name) {
  const source = ts.createSourceFile('config.ts', text, ts.ScriptTarget.Latest, true)
  const is = (node) => ts.isStringLiteralLike(node) && node.text === name
  const required = (node) => ts.isCallExpression(node) && node.expression.getText() === 'require' && node.arguments.some(is)
  const cuts = []
  const locals = new Set()
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node) && is(node.moduleSpecifier) && node.importClause?.name && !node.importClause.namedBindings) locals.add(node.importClause.name.text)
    else if (ts.isVariableStatement(node) && node.declarationList.declarations.length === 1 && node.declarationList.declarations[0].initializer && required(node.declarationList.declarations[0].initializer)) locals.add(node.declarationList.declarations[0].name.getText())
    else continue
    cuts.push([node.getStart(), /^[ \t]*\n?/.exec(text.slice(node.end))[0].length + node.end])
  }
  let others = 0
  ;(function visit(node) {
    if (ts.isArrayLiteralExpression(node) && ts.isPropertyAssignment(node.parent) && node.parent.name.getText() === 'plugins') {
      const { elements } = node
      const left = elements.filter((el) => !(required(el) || (ts.isIdentifier(el) && locals.has(el.text))))
      if (left.length !== elements.length) {
        cuts.push([node.getStart(), node.end, '[' + left.map((el) => el.getText()).join(', ') + ']'])
        for (const el of left) visit(el)
        return
      }
    }
    if (ts.isIdentifier(node) && locals.has(node.text) && !ts.isImportClause(node.parent) && !ts.isVariableDeclaration(node.parent)) others++
    ts.forEachChild(node, visit)
  })(source)
  if (others) return text
  for (const [start, end, line = ''] of cuts.sort((a, b) => b[0] - a[0])) text = text.slice(0, start) + line + text.slice(end)
  return text
}
/** What opens over the page. Esc, a press outside and the focus go to the last one that opened, and one package does not see the ones of another. */
const layers = ['alert-dialog', 'context-menu', 'dialog', 'dropdown-menu', 'hover-card', 'menubar', 'navigation-menu', 'popover', 'select', 'toast', 'tooltip'].map((slug) => '@radix-ui/react-' + slug).concat('radix-ui', 'vaul')
const otherLayers = /['"]@radix-ui\/react-(dismissable-layer|focus-scope|menu)['"]/
/** Its own window is the only layer of cmdk. */
const opensCommand = (text) => /from ['"]cmdk['"]/.test(text) && /\.Dialog\b|\bCommandDialog\b/.test(text)
/** The packages of the table that a file has in quotes. For the files that go along as they are. */
export const packagesIn = (text) => [...text.matchAll(new RegExp(`['"](${[...known].join('|')})['"/]`, 'g'))].map(([, name]) => name)
/** Changes the imports in the converted files. Returns the packages that nothing uses any more. kept: the ones that stay. dependencies: of the package.json, for the names that changed with the version. */
export function ownPackages(output, kept = new Set(), dependencies = {}) {
  const classicOf = (spec) => classics[spec]?.find(([version]) => version.test(dependencies[spec] ?? ''))
  const tableOf = (spec) => classicOf(spec)?.[1] ?? own[spec]
  const wholeOf = (spec) => (classicOf(spec) ? classicOf(spec)[2] : whole[spec])
  const files = []
  const seen = new Set()
  for (const [path, text] of output) {
    if (typeof text === 'string' && path.endsWith('.css')) {
      const changes = [...text.matchAll(/@import\s+(?:url\(\s*)?(['"])sonner\/dist\/styles\.css\1[^;]*;[ \t]*\n?/g)].map(({ index, 0: all }) => ({ name: 'sonner', start: index, end: index + all.length, line: '' }))
      for (const { index, 0: all, 1: before, 2: quote } of text.matchAll(/(@import\s+(?:url\(\s*)?)(['"])react-day-picker\/(?:src\/|dist\/)?style\.css\2/g)) changes.push({ name: 'react-day-picker', start: index + before.length, end: index + all.length, line: `${quote}${calendar}.css${quote}` })
      for (const { index, 0: all, 1: before, 2: quote, 3: name, 4: sheet } of text.matchAll(/(@import\s+(?:url\(\s*)?)(['"])~?(react-loading-skeleton|react-tooltip)\/dist\/(?:react-)?(skeleton|tooltip)(?:\.min)?\.css\2/g)) changes.push({ name, start: index + before.length, end: index + all.length, line: `${quote}@tessurix/react/${sheet}.css${quote}` })
      for (const { index, 0: all, 1: before, 2: quote, 3: spec } of text.matchAll(/(@import\s+(?:url\(\s*)?)(['"])~?([\w-]+\/[\w./-]+\.css)\2/g))
        if (Object.hasOwn(sheetsOfFields, spec)) changes.push({ name: packageOf(spec), start: index + before.length, end: index + all.length, line: quote + sheetsOfFields[spec] + quote })
      if (changes.length) files.push({ path, text, changes })
    }
    if (typeof text !== 'string' || !/\.[cm]?[jt]sx?$/.test(path) || !named.test(text)) continue
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, /[jt]sx$|\.js$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const changes = []
    ;(function visit(node) {
      const spec = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier ? node.moduleSpecifier.text : undefined
      if (spec && known.has(packageOf(spec))) {
        const name = packageOf(spec)
        seen.add(name)
        // The code of a server component gets the request itself, and not only its answer.
        const lines = linesOf(node, spec === 'swr' && /\.server\.tsx?$/.test(path) ? { ...own.swr, preload: [swr, 'preloadOnServer'] } : tableOf(spec), spec)
        if (lines) changes.push({ name, start: node.getStart(), end: node.end, line: lines.join('\n') })
        else kept.add(name)
        return
      }
      // { react: <Welcome /> } of Resend, which looks for the package to draw it.
      if (ts.isObjectLiteralExpression(node) && resends(source)) {
        const view = node.properties.find((item) => item.name?.getText() === 'react' && (ts.isPropertyAssignment(item) || ts.isShorthandPropertyAssignment(item)))
        if (view && sent(node)) {
          let outer = node.parent
          while (outer && !ts.isFunctionLike(outer)) outer = outer.parent
          const name = '@react-email/render'
          seen.add(name)
          if (outer?.modifiers?.some((item) => item.kind === ts.SyntaxKind.AsyncKeyword) && !node.properties.some((item) => item.name?.getText() === 'html')) {
            const line = view.initializer?.getText() ?? 'react'
            changes.push({ name, start: view.getStart(), end: view.end, line: `html: await ${drawer(source)}(${line})`, draws: true })
            return
          }
          kept.add(name)
        }
      }
      // import('clsx'), require('clsx'), and types such as import('clsx').ClassValue.
      if (ts.isStringLiteralLike(node) && node.text && known.has(packageOf(node.text))) {
        const { parent } = node
        const name = packageOf(node.text)
        // declare module '…' { interface Register { … } }
        const place = ts.isModuleDeclaration(parent) ? placeOf(parent, tableOf(node.text)) : ts.isCallExpression(parent) && parent.expression.kind === ts.SyntaxKind.ImportKeyword ? wholeOf(node.text) : undefined
        if (place) {
          seen.add(name)
          changes.push({ name, start: node.getStart(), end: node.end, line: `'${place}'` })
        } else if (ts.isModuleDeclaration(parent)) kept.add(name)
        else if (ts.isExternalModuleReference(parent)) kept.add(name)
        else if (ts.isLiteralTypeNode(parent) ? ts.isImportTypeNode(parent.parent) : ts.isCallExpression(parent) && /^(import|require)$/.test(parent.expression.getText())) kept.add(name)
      }
      // import(`dayjs/locale/${language}.js`)
      if (ts.isTemplateExpression(node) && known.has(packageOf(node.head.text)) && ts.isCallExpression(node.parent) && /^(import|require)$/.test(node.parent.expression.getText())) kept.add(packageOf(node.head.text))
      // The own bar has no HTML of the project inside.
      if (ts.isJsxAttribute(node) && node.name.getText() === 'template' && /TopLoader$/.test(node.parent.parent.tagName.getText())) kept.add('nextjs-toploader')
      ts.forEachChild(node, visit)
    })(source)
    if (changes.some((item) => item.draws) && drawer(source) === 'renderEmail') {
      const at = source.statements.find(ts.isImportDeclaration).getStart()
      changes.push({ name: '@react-email/render', start: at, end: at, line: `import { render as renderEmail } from '${email}'\n` })
    }
    files.push({ path, text, changes })
  }
  // A window of the original inside of an own one would close both.
  const texts = [...output.values()].filter((text) => typeof text === 'string')
  if (layers.some((name) => kept.has(name)) || texts.some((text) => otherLayers.test(text))) {
    for (const name of layers) kept.add(name)
    if (texts.some(opensCommand)) kept.add('cmdk')
  }
  // The drafts of set() in a store of zustand are of the same immer.
  const drafts = texts.some((text) => /['"]zustand\/middleware\/immer['"]/.test(text)) ? [['zustand', 'immer']] : []
  for (const group of [...drafts, ...together, ...stateTogether, ...fieldsTogether, ...drafts]) if (group.some((name) => kept.has(name))) for (const name of group) kept.add(name)
  for (const { path, text, changes } of files) {
    let next = text
    for (const { name, start, end, line } of changes.sort((a, b) => b.start - a.start)) if (!kept.has(name)) next = next.slice(0, start) + line + next.slice(end)
    if (next !== text) output.set(path, next)
  }
  const gone = new Set([...seen].filter((name) => !kept.has(name)))
  // Some projects also have the engine in their package.json, and import only the hook.
  if (gone.has('embla-carousel-react')) gone.add('embla-carousel')
  for (const group of [...drafts, ...stateTogether, ...fieldsTogether]) if (group.some((name) => gone.has(name))) for (const name of group) gone.add(name)
  if (gone.has('@ai-sdk/react') && !kept.has('ai') && screens(output)) gone.add('ai')
  return gone
}
const fromAi = (source) => source.statements.filter((item) => (ts.isImportDeclaration(item) || ts.isExportDeclaration(item)) && item.moduleSpecifier?.text === 'ai')
/** The transports and the questions about a part of a message come from the own chat too. Answers if nothing of the AI SDK is left. */
function screens(output) {
  const { values, types } = screenOfAi
  const move = (names, server) => {
    for (const [path, text] of output) {
      if (typeof text !== 'string' || !/\.tsx?$/.test(path) || !/['"]ai['"]/.test(text) || (server && /\.server\.tsx?$|\/api\//.test(path))) continue
      const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
      let next = text
      for (const node of fromAi(source).reverse()) {
        const list = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : node.exportClause
        if (!list || !(ts.isNamedImports(list) || ts.isNamedExports(list)) || node.importClause?.name) continue
        const own = list.elements.filter((el) => names.includes((el.propertyName ?? el.name).text))
        if (!own.length) continue
        const rest = list.elements.filter((el) => !own.includes(el))
        const all = node.isTypeOnly || node.importClause?.isTypeOnly ? 'type ' : ''
        const line = (els, from) => `${ts.isImportDeclaration(node) ? 'import' : 'export'} ${all}{ ${els.map((el) => el.getText()).join(', ')} } from '${from}'`
        next = next.slice(0, node.getStart()) + [line(own, chat), ...(rest.length ? [line(rest, 'ai')] : [])].join('\n') + next.slice(node.end)
      }
      if (next !== text) output.set(path, next)
    }
  }
  move(values, true)
  const left = (names) =>
    [...output].some(([path, text]) => {
      if (typeof text !== 'string' || !/\.[cm]?[jt]sx?$/.test(path) || !/['"]ai(\/[^'"]*)?['"]/.test(text)) return false
      const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
      const lines = fromAi(source)
      const others = text.match(/(from|import|require)\s*\(?\s*['"]ai(\/[^'"]*)?['"]/g) ?? []
      return others.length > lines.length || lines.some((node) => !(node.importClause?.namedBindings ?? node.exportClause)?.elements?.every((el) => names.includes((el.propertyName ?? el.name).text)))
    })
  // Only a screen, whose answers come from another server.
  if (left([...values, ...types])) return false
  move([...values, ...types], false)
  return true
}
const resends = (source) => source.statements.some((item) => ts.isImportDeclaration(item) && item.moduleSpecifier.text === 'resend') || /\bresend\b/i.test(source.text)
/** resend.emails.send({ … }) and resend.batch.send([{ … }]) */
function sent(node) {
  let { parent } = node
  while (parent && (ts.isArrayLiteralExpression(parent) || ts.isParenthesizedExpression(parent) || ts.isAsExpression(parent) || ts.isSatisfiesExpression(parent))) parent = parent.parent
  return !!parent && ts.isCallExpression(parent) && /\.(emails|batch|broadcasts|templates)\s*\.(send|create|update)$/.test(parent.expression.getText())
}
/** The name of render() in the file, when it is already there. */
function drawer(source) {
  for (const item of source.statements) {
    const names = ts.isImportDeclaration(item) && /^(react-email|@react-email\/(render|components))$/.test(item.moduleSpecifier.text) && item.importClause?.namedBindings
    if (names && ts.isNamedImports(names)) for (const el of names.elements) if ((el.propertyName ?? el.name).text === 'render') return el.name.text
  }
  return 'renderEmail'
}
/** Where the names that the project adds to are now. */
function placeOf({ body }, table) {
  const names = body && ts.isModuleBlock(body) ? body.statements.map((item) => item.name?.text) : []
  const places = new Set(names.map((name) => (table?.[name]?.[1] ?? name) === name && table?.[name]?.[0]))
  return places.size === 1 ? [...places][0] || undefined : undefined
}
/** Says if a function or a block has its own thing with this name: `list.map((_, i) => i)`. */
function shadows(node, name) {
  const binds = (at) => (ts.isIdentifier(at) ? at.text === name : at.elements.some((one) => one.name && binds(one.name)))
  if (ts.isFunctionLike(node)) return node.parameters.some((one) => binds(one.name))
  if (ts.isCatchClause(node)) return !!node.variableDeclaration && binds(node.variableDeclaration.name)
  const lists = ts.isBlock(node) ? node.statements.filter(ts.isVariableStatement).map((one) => one.declarationList) : (ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node)) && node.initializer && ts.isVariableDeclarationList(node.initializer) ? [node.initializer] : []
  return lists.some((list) => list.declarations.some((one) => binds(one.name)))
}
/** The new lines of an import, or nothing when a name of it has no equivalent. */
function linesOf(node, table, spec) {
  const places = new Map()
  const modules = []
  const bag = node.importClause?.namedBindings
  // import _ from 'lodash', alone or with names.
  const asBag = asNamespace.has(spec) && ts.isImportDeclaration(node) && node.importClause?.name
  if (asBag || (bag && ts.isNamespaceImport(bag) && !node.importClause.name)) {
    if (asBag && bag && !ts.isNamedImports(bag)) return
    const named = asBag ? asBag : bag.name
    const local = named.text
    // import * as dayjs from 'dayjs', of who does not have esModuleInterop.
    if (spec === 'dayjs') return [`import ${node.importClause.isTypeOnly ? 'type ' : ''}${local} from '${dayjs}'`]
    if (bags[spec]) return [`import { ${bags[spec] === local ? local : bags[spec] + ' as ' + local} } from '${motion}'`]
    // import * as M from 'motion/react', when all that it takes from there has the same name here.
    const used = new Set()
    let whole = true
    ;(function visit(at) {
      if (at !== node.getSourceFile() && shadows(at, local)) return
      if (ts.isIdentifier(at) && at.text === local && at !== named) {
        const { parent } = at
        const name = ts.isPropertyAccessExpression(parent) && parent.expression === at ? parent.name.text : ts.isQualifiedName(parent) && parent.left === at ? parent.right.text : undefined
        if (name) used.add(name)
        // const { Root, Item: Option } = M
        else if (ts.isVariableDeclaration(parent) && parent.initializer === at && ts.isObjectBindingPattern(parent.name) && parent.name.elements.every((one) => !one.dotDotDotToken && ts.isIdentifier(one.propertyName ?? one.name)))
          for (const one of parent.name.elements) used.add((one.propertyName ?? one.name).text)
        else whole = whole && (ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent)) && parent.name === at
      }
      ts.forEachChild(at, visit)
    })(node.getSourceFile())
    const found = new Set([...used].map((name) => (table?.[name] && !table[name][1] ? table[name][0] : undefined)))
    if (!whole || found.size !== 1 || found.has(undefined)) return
    const line = `import ${node.importClause.isTypeOnly ? 'type ' : ''}* as ${local} from '${[...found][0]}'`
    if (!asBag || !bag) return [line]
    const others = bag.elements.map((el) => (table[(el.propertyName ?? el.name).text] ? el.getText() : undefined))
    return others.includes(undefined) ? undefined : [line, `import { ${others.join(', ')} } from '${[...found][0]}'`]
  }
  const add = (from, local, type) => {
    const found = table?.[from]
    if (!found) return false
    if (from === 'default' && !found[1] && ts.isImportDeclaration(node)) return modules.push(`import ${type ? 'type ' : ''}${local} from '${found[0]}'`)
    if (found[1] === '*') return modules.push(`${ts.isExportDeclaration(node) ? 'export' : 'import'} ${type ? 'type ' : ''}* as ${local} from '${found[0]}'`)
    const name = found[1] ?? from
    const key = (type ? 'type ' : '') + found[0]
    places.set(key, [...(places.get(key) ?? []), name === local ? name : name + ' as ' + local])
    return true
  }
  if (ts.isExportDeclaration(node)) {
    if (!node.exportClause || !ts.isNamedExports(node.exportClause)) return
    for (const el of node.exportClause.elements) if (!add((el.propertyName ?? el.name).text, el.name.text, node.isTypeOnly || el.isTypeOnly)) return
    return [...modules, ...[...places].map(([key, names]) => `export ${key.startsWith('type ') ? 'type ' : ''}{ ${names.join(', ')} } from '${key.replace('type ', '')}'`)]
  }
  const { importClause: clause } = node
  if (!clause && table?.['']) return table[''].map((place) => `import '${place}'`)
  if (!clause || (clause.namedBindings && !ts.isNamedImports(clause.namedBindings))) return
  // import { h1 as View } from 'motion/react-client'
  if (bags[spec] && !clause.name && !clause.isTypeOnly)
    return [`import { ${bags[spec]} as elements } from '${motion}'`, `const { ${clause.namedBindings.elements.map((el) => (el.propertyName ? el.propertyName.text + ': ' : '') + el.name.text).join(', ')} } = elements`]
  if (clause.name && !add('default', clause.name.text, clause.isTypeOnly)) return
  for (const el of clause.namedBindings?.elements ?? []) if (!add((el.propertyName ?? el.name).text, el.name.text, clause.isTypeOnly || el.isTypeOnly)) return
  return [...modules, ...[...places].map(([key, names]) => `import ${key.startsWith('type ') ? 'type ' : ''}{ ${names.join(', ')} } from '${key.replace('type ', '')}'`)]
}
