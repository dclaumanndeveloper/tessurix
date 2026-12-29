// How long a text takes to read. The names of the reading-time package.
export interface Options {
  wordBound?: (char: string) => boolean
  wordsPerMinute?: number
}
export interface ReadTimeResults {
  text: string
  time: number
  words: number
  minutes: number
}
export type IOptions = Options
export type IReadTimeResults = ReadTimeResults

export default function readingTime(text: string, options: Options = {}): ReadTimeResults {
  const isSpace = options.wordBound ?? ((char: string) => ' \n\r\t'.includes(char))
  // In Chinese, Japanese and Korean, each sign is one word.
  const isSign = (char: string | undefined) => char !== undefined && /[\u3040-\u309f\u4e00-\u9fff\uac00-\ud7a3]/.test(char)
  let start = 0
  let end = text.length - 1
  while (isSpace(text[start] as string)) start++
  while (isSpace(text[end] as string)) end--
  let words = 0
  const at = (index: number) => (index === text.length ? '\n' : text[index]) as string
  for (let index = start; index <= end; index++) {
    const sign = isSign(at(index))
    if (sign || (!isSpace(at(index)) && (isSpace(at(index + 1)) || isSign(at(index + 1))))) words++
    // What comes after a sign is not another word.
    if (sign) while (index <= end && (/[!-/:-@[-`{-~\u3000-\u303f\uff00-\uffef]/.test(at(index + 1) ?? '') || isSpace(at(index + 1)))) index++
  }
  const minutes = words / (options.wordsPerMinute || 200)
  return { text: `${Math.ceil(Number(minutes.toFixed(2)))} min read`, minutes, time: Math.round(minutes * 60000), words }
}
