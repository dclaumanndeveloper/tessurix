// userAgent(): what the User-Agent header says about the visitor. It can be forged, so never use it for security.
const bots =
  /bot\b|bot[/ ;)]|crawl|spider|slurp|archiver|facebookexternalhit|facebookcatalog|meta-external|embedly|quora link|pinterest\/|whatsapp|vkshare|w3c_validator|lighthouse|google-inspectiontool|google page speed|mediapartners-google|adsbot|headlesschrome|chatgpt-user|claude-user|perplexity-user|bingpreview|ia_archiver|telegrambot/i
const first = (text, list) => {
  for (const [name, test] of list) {
    const found = test.exec(text)
    if (found) return { name, version: found[1]?.replaceAll('_', '.') }
  }
  return { name: undefined, version: undefined }
}
// The order matters: most browsers also say that they are Chrome and Safari.
const browsers = [
  ['Edge', /(?:Edg|EdgA|EdgiOS|Edge)\/([\d.]+)/],
  ['Opera', /(?:OPR|OPiOS|Opera)[/ ]([\d.]+)/],
  ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
  ['Yandex', /YaBrowser\/([\d.]+)/],
  ['Vivaldi', /Vivaldi\/([\d.]+)/],
  ['DuckDuckGo', /(?:DuckDuckGo|Ddg)\/([\d.]+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
  ['Chrome Headless', /HeadlessChrome\/([\d.]+)/],
  ['Chrome WebView', /; wv\).*Chrome\/([\d.]+)/],
  ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
  ['Mobile Safari', /Version\/([\d.]+).*Mobile\/\w+ Safari/],
  ['Safari', /Version\/([\d.]+).*Safari/],
  ['IE', /(?:MSIE |Trident.*rv:)([\d.]+)/],
]
const engines = [
  ['EdgeHTML', /Edge\/([\d.]+)/],
  ['Blink', /Chrome\/([\d.]+)/],
  ['Trident', /Trident\/([\d.]+)/],
  ['Presto', /Presto\/([\d.]+)/],
  ['WebKit', /AppleWebKit\/([\d.]+)/],
  ['Gecko', /rv:([\d.]+)\) Gecko/],
]
const systems = [
  ['Windows Phone', /Windows Phone(?: OS)? ([\d.]+)/],
  ['Xbox', /(Xbox)/],
  ['PlayStation', /PlayStation ([\d.]+)/],
  ['Windows', /Windows NT ([\d.]+)/],
  ['iOS', /(?:iPhone|iPad|iPod).* OS ([\d_]+)/],
  ['Tizen', /Tizen ([\d.]+)/],
  ['webOS', /(?:Web0S|webOS)[/ ]?([\d.]+)?/i],
  ['Android', /Android(?: ([\d.]+))?/],
  ['Chrome OS', /CrOS \w+ ([\d.]+)/],
  ['macOS', /Mac OS X ([\d_.]+)/],
  ['Ubuntu', /Ubuntu(?:\/([\d.]+))?/],
  ['Linux', /Linux()/],
]
const processors = [
  ['arm64', /aarch64|arm64|armv8/i],
  ['armhf', /armv7/i],
  ['arm', /\barm/i],
  ['amd64', /x86_64|x64|win64|wow64|amd64/i],
  ['ia32', /i[3-6]86|ia32/i],
]
function device(ua) {
  const none = { type: undefined, vendor: undefined, model: undefined }
  const apple = /\b(iPhone|iPad|iPod)\b/.exec(ua)
  if (apple) return { type: apple[1] === 'iPad' ? 'tablet' : 'mobile', vendor: 'Apple', model: apple[1] }
  if (/PlayStation|Xbox|Nintendo/.test(ua)) {
    const [name] = /PlayStation(?: \d| Vita| Portable)?|Xbox(?: \w+)?|Nintendo \w+/.exec(ua)
    return { type: 'console', vendor: { P: 'Sony', X: 'Microsoft', N: 'Nintendo' }[name[0]], model: name }
  }
  if (/smart-?tv|SMART-TV|GoogleTV|AppleTV|Apple TV|BRAVIA|AFT[A-Z]|Web0S|HbbTV|CrKey|Roku/i.test(ua)) return { ...none, type: 'smarttv' }
  if (/Watch|Wear OS/i.test(ua)) return { ...none, type: 'wearable' }
  if (/Macintosh/.test(ua)) return { ...none, vendor: 'Apple', model: 'Macintosh' }
  if (!/Android|Mobile|Tablet/i.test(ua)) return none
  // Chrome reports "K" instead of the model. Firefox only says Mobile or Tablet.
  const model = /Android[^;)]*; (?!Mobile|Tablet|K[;)]|wv)(?:[a-z]{2}-[a-z]{2}; )?([^;)]+?)(?: Build\/[^;)]*)?[;)]/i.exec(ua)?.[1]
  const vendor =
    model &&
    [
      ['Samsung', /^(SM-|GT-|SAMSUNG)/i],
      ['Google', /^(Pixel|Nexus)/],
      ['Xiaomi', /^(Redmi|Mi |POCO|M\d{4}|2\d{6,})/i],
      ['Motorola', /^(moto|XT\d)/i],
      ['Huawei', /^(HUAWEI|[A-Z]{3}-[AL]\w\d)/],
      ['LG', /^LG|^LM-/],
      ['Sony', /^(Sony|XQ-)/],
      ['OnePlus', /^(ONEPLUS|CPH2)/i],
    ].find(([, test]) => test.test(model))?.[0]
  return { type: /Mobile/.test(ua) && !/Tablet/.test(ua) ? 'mobile' : 'tablet', vendor: vendor || undefined, model }
}
export function parseAgent(value) {
  const ua = String(value ?? '').slice(0, 1024)
  return {
    ua,
    isBot: bots.test(ua),
    browser: first(ua, browsers),
    device: device(ua),
    engine: first(ua, engines),
    os: first(ua, systems),
    cpu: { architecture: processors.find(([, test]) => test.test(ua))?.[0] },
  }
}
