// The small components and the lists of hooks. The code of each package is a module of @tessurix/react/small/, with its names.
import { each, inReact, main, names, small, wholeOfTable } from './next-small.mjs'

const loaders = 'BarLoader BeatLoader BounceLoader BouncingBallLoader CircleLoader ClimbingBoxLoader ClipLoader ClockLoader CradleLoader DotLoader FadeLoader GridLoader HashLoader HeartbeatLoader HourglassLoader MoonLoader PacmanLoader PropagateLoader PuffLoader PulseLoader RingLoader RiseLoader RotateLoader ScaleLoader SkewLoader SlidingSquaresLoader SquareLoader SyncLoader'
const sizes = 'LoaderHeightWidthProps LoaderHeightWidthRadiusProps LoaderSizeMarginProps LoaderSizeProps'
const paths = 'BitmapShape CreateTypes GlobalOptions Options Origin PathShape Shape create shapeFromPath shapeFromText'
const states = 'ENTERED ENTERING EXITED EXITING UNMOUNTED TransitionActions TransitionChildren TransitionProps TransitionStatus'
const networks = 'Bluesky Email FacebookMessenger Facebook Farcaster Gab Hatena Instapaper Line Linkedin Livejournal Mailru OK Pinterest Reddit Telegram Threads Tumblr VK Viber Weibo Whatsapp X'
const share = inReact('share')
const [use, hooks, scroll, group] = ['react-use', 'ahooks', 'scroll', 'transition-group'].map(inReact)
/** Only the hooks that most projects take. With another one, the package stays. */
const ofUse = 'useAsync useAsyncFn useAsyncRetry useBoolean useClickAway useCopyToClipboard useCounter useCustomCompareEffect useDebounce useDeepCompareEffect useEffectOnce useEvent useFirstMountState useFullscreen useGeolocation useGetSet useHash useHover useIdle useIntersection useInterval useIsomorphicLayoutEffect useKey useKeyPress useLatest useList useLocalStorage useLocation useLockBodyScroll useLogger useMap useMeasure useMedia useMethods useMount useMountedState useMouse useNetworkState useNumber usePrevious useRafState useScroll useScrolling useSearchParam useSessionStorage useSet useSetState useShallowCompareEffect useStartTyping useStateList useThrottle useThrottleFn useTimeout useTimeoutFn useTitle useToggle useUnmount useUpdate useUpdateEffect useWindowScroll useWindowSize'
const ofHooks = 'CancelledError clearCache configResponsive isCancelledError useAsyncEffect useBoolean useClickAway useControllableValue useCountDown useCounter useCreation useDebounce useDebounceEffect useDebounceFn useDeepCompareEffect useDeepCompareLayoutEffect useDocumentVisibility useEventListener useEventTarget useFavicon useFocusWithin useFullscreen useGetState useHover useInViewport useInfiniteScroll useInterval useIsomorphicLayoutEffect useKeyPress useLatest useLocalStorageState useLockFn useLongPress useMap useMemoizedFn useMount useMouse useNetwork usePagination usePrevious useRafInterval useRafState useRafTimeout useRequest useResetState useResponsive useSafeState useScroll useSelections useSessionStorageState useSet useSetState useSize useThrottle useThrottleEffect useThrottleFn useTimeout useTitle useToggle useTrackedEffect useUnmount useUnmountedRef useUpdate useUpdateEffect useUpdateLayoutEffect useWhyDidYouUpdate createUpdateEffect'

export const partsOwn = {
  'react-error-boundary': names(inReact('error-boundary'), 'ErrorBoundary ErrorBoundaryContext ErrorBoundaryContextType ErrorBoundaryProps ErrorBoundaryPropsWithComponent ErrorBoundaryPropsWithFallback ErrorBoundaryPropsWithRender FallbackProps OnErrorCallback UseErrorBoundaryApi getErrorMessage useErrorBoundary withErrorBoundary'),
  'react-loading-skeleton': main(inReact('loading-skeleton'), 'SkeletonProps SkeletonStyleProps SkeletonTheme SkeletonThemeProps'),
  'react-loading-skeleton/dist/skeleton.css': { '': ['@tessurix/react/skeleton.css'] },
  'react-spinners': names(inReact('spinners'), loaders + ' SpinnersProvider'),
  ...each(loaders, (name) => ['', '.js'].map((end) => ['react-spinners/' + name + end, { default: [inReact('spinners'), name] }])),
  'react-spinners/helpers/props': names(inReact('spinners'), sizes),
  'react-countup': main(inReact('countup'), 'CountUpProps useCountUp'),
  'react-type-animation': names(inReact('type-animation'), 'TypeAnimation'),
  'react-fast-marquee': main(inReact('marquee'), 'MarqueeProps'),
  'react-infinite-scroll-component': main(inReact('infinite-scroll'), 'Props UseInfiniteScrollOptions UseInfiniteScrollResult useInfiniteScroll'),
  'react-otp-input': main(inReact('otp-input'), 'AllowedInputTypes InputProps OTPInputProps'),
  'react-use-measure': main(inReact('use-measure'), 'Options RectReadOnly'),
  'react-wrap-balancer': main(inReact('wrap-balancer'), 'Balancer BalancerOwnProps Provider'),
  'react-responsive': main(inReact('responsive'), 'Context MediaQuery MediaQueryAllQueryable MediaQueryFeatures MediaQueryMatchers MediaQueryType MediaQueryTypes toQuery useMediaQuery'),
  'react-idle-timer': names(inReact('idle-timer'), 'DEFAULT_EVENTS EventsType IIdleTimer IIdleTimerProps ITimers IdleTimerComponent IdleTimerConsumer IdleTimerContext IdleTimerProvider PresenceType createMocks useIdleTimer useIdleTimerContext withIdleTimer workerTimers'),
  'react-to-print': names(inReact('to-print'), 'UseReactToPrintFn UseReactToPrintOptions useReactToPrint'),
  'react-remove-scroll': names(inReact('remove-scroll'), 'RemoveScroll'),
  'focus-trap-react': main(inReact('focus-trap'), 'FocusTrap FocusTrapProps'),
  'react-modal': main(inReact('modal'), 'Aria Classes OnAfterOpenCallback OnAfterOpenCallbackOptions Props Styles'),
  'react-tooltip': names(inReact('tooltip'), 'DataAttribute IPosition ITooltip Middleware PlacesType PositionStrategy Tooltip TooltipRefProps VariantType WrapperType'),
  ...each('react-tooltip.css react-tooltip.min.css', (file) => [['react-tooltip/dist/' + file, { '': ['@tessurix/react/tooltip.css'] }]]),
  'react-transition-group': names(group, 'CSSTransition SwitchTransition Transition TransitionGroup TransitionStatus config'),
  'react-transition-group/Transition': { default: [group, 'Transition'], ...names(group, states) },
  'react-transition-group/CSSTransition': { default: [group, 'CSSTransition'], ...names(group, 'CSSTransitionClassNames CSSTransitionProps') },
  'react-transition-group/TransitionGroup': { default: [group, 'TransitionGroup'], ...names(group, 'TransitionGroupProps') },
  'react-transition-group/SwitchTransition': { default: [group, 'SwitchTransition'], ...names(group, 'SwitchTransitionProps') },
  'react-helmet-async': names(inReact('helmet'), 'Helmet HelmetData HelmetProps HelmetProvider'),
  '@uidotdev/usehooks': names(inReact('usehooks'), 'BatteryManager CustomList CustomQueue GeolocationState HistoryState LongPressFns LongPressOptions MousePosition NetworkState RenderInfo useBattery useClickAway useCopyToClipboard useCounter useDebounce useDefault useDocumentTitle useFavicon useGeolocation useHistoryState useHover useIdle useIntersectionObserver useIsClient useIsFirstRender useList useLocalStorage useLockBodyScroll useLongPress useMap useMeasure useMediaQuery useMouse useNetworkState useObjectState useOrientation usePreferredLanguage usePrevious useQueue useRenderCount useRenderInfo useScript useSessionStorage useSet useThrottle useToggle useVisibilityChange useWindowScroll useWindowSize'),
  'react-use': names(use, ofUse),
  ...each(ofUse, (name) => ['lib', 'esm'].map((folder) => [`react-use/${folder}/${name}`, { default: [use, name] }])),
  ahooks: names(hooks, ofHooks),
  ...each(ofHooks.replace(/ (CancelledError|clearCache|configResponsive|isCancelledError)\b/g, ''), (name) => ['lib', 'es'].map((folder) => [`ahooks/${folder}/${name}`, { default: [hooks, name] }])),
  'react-scroll': names(scroll, 'Button Element Events Link LinkProps ScrollElement ScrollLink ScrollLinkProps animateScroll scrollSpy scroller'),
  'react-scroll/modules/components/Link': { default: [scroll, 'Link'], ...names(scroll, 'LinkProps') },
  ...each('Button Element', (name) => [['react-scroll/modules/components/' + name, { default: [scroll, name] }]]),
  '@marsidev/react-turnstile': names(inReact('turnstile'), 'AppearanceMode CHINA_SCRIPT_URL DEFAULT_CONTAINER_ID DEFAULT_ONLOAD_NAME DEFAULT_SCRIPT_ID ExecutionMode FailureRetryMode RefreshExpiredMode RefreshTimeoutMode SCRIPT_URL Turnstile TurnstileInstance TurnstileLangCode TurnstileProps TurnstileRegion TurnstileTheme WidgetSize'),
  'react-google-recaptcha': { ...main(inReact('recaptcha'), 'ReCAPTCHAProps'), ReCAPTCHA: [inReact('recaptcha'), 'default'] },
  'react-share': {
    ...each(networks, (name) => [name + 'Icon', name + 'LegacyIcon', name + 'ShareButton', `build${name}ShareUrl`].map((name) => [name, [share]])),
    ...names(share, 'NativeShareButton NativeShareData NativeShareIcon NativeShareLegacyIcon ShareWindowOptions WindowPosition canNativeShare openShareWindow shareNative'),
  },
  'canvas-confetti': main(small('confetti'), paths),
  'react-confetti': main(inReact('confetti')),
  'react-signature-canvas': main(inReact('signature'), 'SignatureCanvas SignatureCanvasProps'),
}

/** The older versions that had other names, or another answer. */
export const partsClassics = {
  // It looks at the scroll of the page, and not at the end of the list.
  'react-infinite-scroll-component': [[/^\D*[56]\b/, main(inReact('infinite-scroll-classic'), 'Props'), inReact('infinite-scroll-classic')]],
  // The icons were other drawings, which the version 6 calls Legacy.
  'react-share': [[/^\D*[45]\b/, each(networks + ' Twitter', (name) => [[name + 'Icon', [share, name === 'Twitter' ? 'TwitterIcon' : name + 'LegacyIcon']], [name + 'ShareButton', [share]]])]],
}

/** The first version with the names of today. */
export const partsSince = { 'react-error-boundary': 4, 'react-loading-skeleton': 3, 'react-countup': 6, 'react-type-animation': 3, 'react-fast-marquee': 1, 'react-infinite-scroll-component': 5, 'react-otp-input': 3, 'react-use-measure': 2, 'react-wrap-balancer': 1, 'react-responsive': 9, 'react-idle-timer': 5, 'react-to-print': 3, 'react-remove-scroll': 2, 'focus-trap-react': 9, 'react-modal': 3, 'react-tooltip': 5, 'react-transition-group': 4, 'react-helmet-async': 3, '@uidotdev/usehooks': 2, 'react-use': 17, ahooks: 3, 'react-scroll': 1, 'react-google-recaptcha': 2, 'react-share': 4, 'canvas-confetti': 1, 'react-confetti': 6 }
export const partsWhole = wholeOfTable(partsOwn)
