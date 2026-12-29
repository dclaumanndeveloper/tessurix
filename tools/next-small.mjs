// The packages with one function each. The code of each one is a module of small/, with the names of its package.
export const small = (name) => '@tessurix/runtime/small/' + name
export const inReact = (name) => '@tessurix/react/small/' + name
export const names = (place, list) => Object.fromEntries(list.split(' ').map((name) => [name, [place]]))
/** What the package gives without a name, and the names that go with it. */
export const main = (place, list) => ({ default: [place], ...(list && names(place, list)) })
export const each = (list, make) => Object.fromEntries(list.split(' ').flatMap(make))

const classes = 'Argument ArgumentArray Mapping ReadonlyArgumentArray Value'
const cases = 'camelCase capitalCase constantCase dotCase kebabCase noCase pascalCase pathCase sentenceCase snakeCase trainCase'
const cookies = 'Cookies ParseOptions SerializeOptions SetCookie StringifyOptions parse parseCookie parseSetCookie serialize stringifyCookie stringifySetCookie'
const typesOfQuery = 'ParseOptions ParsedQuery ParsedUrl Stringifiable StringifiableRecord StringifyOptions UrlObject'
const query = typesOfQuery + ' exclude extract parse parseUrl pick stringify stringifyUrl'
const read = 'IOptions IReadTimeResults Options ReadTimeResults'
const plainCookies = 'deleteCookie getCookie getCookies hasCookie setCookie'
const typesOfCookies = 'CookieValueTypes CookiesFn HttpContext NextContext NextCookies OptionsType TmpCookiesObj'
const hooksOfCookies = 'CookiesNextProvider useCookiesNext useDeleteCookie useGetCookie useGetCookies useHasCookie useReactiveCookiesNext useReactiveDeleteCookie useReactiveGetCookie useReactiveGetCookies useReactiveHasCookie useReactiveSetCookie useSetCookie'
const languages = 'an ar be bg bn_IN ca cs da de el en_US en_short eo es eu fa fi fr gl he hi_IN hu id_ID is it ja ka ko ku ml ms my nb_NO ne nl nn_NO oc pl pt_BR pt_PT ro ru sk sq sr sv sw ta th tk tr uk vi zh_CN zh_TW'
const strings = 'af ar az-short az be bg bs ca cs cy da de-short de dv el en-fuzzy-short en-fuzzy en-short en es-short es et eu fa-short fa fi fr-short fr gl he hi hr hu hy id is it-short it ja jv ka-short ka ko ky lt lv mk nl no oc pl pt-br-short pt-br pt-short pt ro rs ru rw si sk sl so sr sv ta th tr-short tr uk uz vi zh-CN zh-TW'
const agoInReact = inReact('timeago')
/** Some projects write the folder and the .js, others do not. */
const inFolders = (path, table) => ['', 'lib/', 'es6/'].flatMap((folder) => ['', '.js'].map((end) => ['react-timeago/' + folder + path + end, table]))

export const smallOwn = {
  classnames: main(small('classnames'), classes),
  'classnames/bind': main(small('classnames-bind'), classes + ' Binding'),
  'classnames/dedupe': main(small('classnames-dedupe'), classes),
  'tiny-invariant': main(small('tiny-invariant')),
  'fast-deep-equal': main(small('fast-deep-equal')),
  'fast-deep-equal/es6': { default: [small('fast-deep-equal'), 'equalCollections'] },
  'fast-deep-equal/react': { default: [small('fast-deep-equal'), 'equalElements'] },
  'fast-deep-equal/es6/react': { default: [small('fast-deep-equal'), 'equalAll'] },
  'react-fast-compare': main(small('react-fast-compare')),
  mitt: main(small('mitt'), 'Emitter EventHandlerList EventHandlerMap EventType Handler WildCardEventHandlerList WildcardHandler'),
  eventemitter3: main(small('eventemitter3'), 'EventEmitter'),
  'p-limit': main(small('p-limit'), 'LimitFunction Options limitFunction'),
  'p-retry': main(small('p-retry'), 'AbortError Options RetryContext makeRetriable'),
  'change-case': names(small('change-case'), cases + ' Locale Options PascalCaseOptions pascalSnakeCase split splitSeparateNumbers'),
  'change-case/keys': names(small('change-case-keys'), cases),
  'pretty-bytes': main(small('pretty-bytes'), 'Options'),
  filesize: names(small('filesize'), 'FilesizeArray FilesizeObject FilesizeOptions FilesizeReturn filesize partial'),
  'idb-keyval': names(small('idb-keyval'), 'UseStore clear createStore del delMany entries get getMany keys promisifyRequest set setMany update values'),
  ulid: names(small('ulid'), 'MAX_ULID MIN_ULID PRNG TIME_LEN TIME_MAX ULID ULIDError ULIDErrorCode ULIDFactory UUID decodeTime encodeTime fixULIDBase32 incrementBase32 isValid monotonicFactory ulid ulidToUUID uuidToULID'),
  '@paralleldrive/cuid2': names(small('cuid2'), 'createId getConstants init isCuid'),
  cookie: main(small('cookie'), cookies),
  nookies: main(small('nookies'), 'destroyCookie parseCookies setCookie'),
  'cookies-next': { ...names(small('cookies-next'), plainCookies + ' ' + typesOfCookies), ...names(inReact('cookies-next'), hooksOfCookies) },
  'cookies-next/client': { ...names(small('cookies-next-client'), plainCookies + ' revalidateCookies ' + typesOfCookies), ...names(inReact('cookies-next'), hooksOfCookies + ' useCookiesPolling useRevalidateCookiesState') },
  'cookies-next/server': names(small('cookies-next-server'), plainCookies + ' ' + typesOfCookies),
  'universal-cookie': main(small('universal-cookie'), 'Cookie CookieChangeListener CookieChangeOptions CookieGetOptions CookieSetOptions'),
  'react-cookie': names(inReact('cookies'), 'Cookies CookiesProvider ReactCookieProps useCookies withCookies'),
  'query-string': main(small('query-string'), query),
  'query-string/base': names(small('query-string'), query),
  qs: main(small('qs'), 'BooleanOptional IParseBaseOptions IParseDynamicOptions IParseOptions IStringifyBaseOptions IStringifyDynamicOptions IStringifyOptions ParsedQs defaultDecoder defaultEncoder formats parse stringify'),
  'copy-to-clipboard': main(small('copy-to-clipboard'), 'Options'),
  'react-copy-to-clipboard': main(inReact('copy-to-clipboard'), 'CopyToClipboard Options Props'),
  'file-saver': main(small('file-saver'), 'FileSaverOptions saveAs'),
  'reading-time': { ...main(small('reading-time'), read), ...names(small('reading-time-stream'), 'readingTimeStream') },
  'reading-time/lib/reading-time': main(small('reading-time'), read),
  'reading-time/lib/stream': main(small('reading-time-stream')),
  'timeago.js': names(small('timeago'), 'LocaleFunc LocaleMap Opts TDate TimerPool cancel format register render'),
  ...each('lib esm', (folder) => [
    [`timeago.js/${folder}/lang`, names(small('timeago-languages'), languages)],
    [`timeago.js/${folder}/interface`, names(small('timeago'), 'LocaleFunc LocaleMap Opts TDate TimerPool')],
    ...languages.split(' ').map((name) => [`timeago.js/${folder}/lang/${name}`, { default: [small('timeago-languages'), name] }]),
  ]),
  'react-timeago': main(agoInReact, 'Formatter Props Suffix Unit'),
  ...Object.fromEntries([
    ...inFolders('dateParser', { default: [agoInReact, 'dateParser'] }),
    ...inFolders('defaultFormatter', { default: [agoInReact, 'defaultFormatter'], ...names(agoInReact, 'IntlFormatterOptions makeIntlFormatter') }),
    ...inFolders('formatters/buildFormatter', { default: [agoInReact, 'buildFormatter'], ...names(agoInReact, 'L10nsStrings') }),
    ...strings.split(' ').flatMap((name) => inFolders('language-strings/' + name, { default: [agoInReact + '-strings', name.replaceAll('-', '_')] })),
  ]),
  'currency.js': main(small('currency'), 'Any Constructor Format Options'),
  ...each('lru-cache lru-cache/raw', (name) => [[name, { ...main(small('lru-cache'), 'BackgroundFetch LRUCache'), Perf: [small('lru-cache')] }]]),
  'node-cache': main(small('node-cache'), 'Key Options Stats'),
  tinycolor2: main(small('tinycolor'), 'ColorFormats ColorInput ColorInputWithoutInstance Constructor ConstructorOptions Instance MostReadableArgs WCAG2Options'),
}

/** The older versions that had other names, or another answer. */
export const smallClassics = {
  'p-retry': [[/^\D*[456]\b/, main(small('p-retry-classic'), 'AbortError FailedAttemptError Options'), small('p-retry-classic')]],
  cookie: [[/^\D*0\b/, main(small('cookie-classic'), 'CookieParseOptions CookieSerializeOptions parse serialize'), small('cookie-classic')]],
  'cookies-next': [[/^\D*[234]\b/, names(small('cookies-next-classic'), plainCookies + ' CookieValueTypes'), small('cookies-next-classic')]],
  'copy-to-clipboard': [[/^\D*3\b/, main(small('copy-to-clipboard-classic'), 'Options'), small('copy-to-clipboard-classic')]],
  'pretty-bytes': [
    [/^\D*5\b/, main(small('pretty-bytes-classic'), 'Options'), small('pretty-bytes-classic')],
    [/^\D*6\b/, { default: [small('pretty-bytes-classic'), 'prettyBytes6'], ...names(small('pretty-bytes-classic'), 'Options') }],
  ],
  filesize: [[/^\D*10\b/, names(small('filesize-classic'), 'FileSizeOptionStringOrBase FileSizeOptions FileSizeOptionsArray FileSizeOptionsBase FileSizeOptionsExponent FileSizeOptionsObject FileSizeOptionsString FileSizeReturnArray FileSizeReturnObject FileSizeReturnType filesize partial'), small('filesize-classic')]],
  'query-string': [
    [/^\D*7\b/, main(small('query-string-classic'), query), small('query-string-classic')],
    ...[8, 9].map((version) => [new RegExp(`^\\D*${version}\\b`), { default: [small('query-string-classic'), 'queryString' + version], ...names(small('query-string-classic'), typesOfQuery) }]),
  ],
  'lru-cache': [
    [/^\D*7\b/, main(small('lru-cache-7'), 'LRUCache'), small('lru-cache-7')],
    [/^\D*[456]\b/, main(small('lru-cache-classic')), small('lru-cache-classic')],
  ],
}

/** For import('…'): the packages with all of their names in one place. */
export const wholeOfTable = (table) =>
  Object.fromEntries(
    Object.entries(table).flatMap(([spec, table]) => {
      const [place, ...others] = new Set(Object.values(table).map(([place, name]) => (name ? undefined : place)))
      return others.length || !place ? [] : [[spec, place]]
    }),
  )
export const smallWhole = wholeOfTable(smallOwn)

/** The first version with the names of today. */
export const smallSince = { classnames: 2, 'tiny-invariant': 1, 'fast-deep-equal': 3, 'react-fast-compare': 3, mitt: 3, eventemitter3: 4, 'p-limit': 3, 'p-retry': 4, 'change-case': 5, 'pretty-bytes': 5, filesize: 10, 'idb-keyval': 5, ulid: 2, '@paralleldrive/cuid2': 2, nookies: 2, 'cookies-next': 2, 'universal-cookie': 7, 'react-cookie': 7, 'query-string': 7, qs: 6, 'copy-to-clipboard': 3, 'react-copy-to-clipboard': 5, 'file-saver': 2, 'reading-time': 1, 'timeago.js': 4, 'react-timeago': 7, 'currency.js': 2, 'lru-cache': 4, 'node-cache': 5, tinycolor2: 1 }
