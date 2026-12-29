// The time to read a text that comes in parts: readingTimeStream, of the reading-time package. Only for the server.
import { Transform } from 'node:stream'
import readingTime, { type Options, type ReadTimeResults } from './reading-time.js'

export interface ReadingTimeStream extends Transform {
  stats: ReadTimeResults
  options: Options
}
interface Make {
  (options?: Options): ReadingTimeStream
  new (options?: Options): ReadingTimeStream
}
/** Gives one object at the end, with the sum of the parts. */
export const readingTimeStream = function readingTimeStream(options: Options = {}): ReadingTimeStream {
  const stats: ReadTimeResults = { minutes: 0, time: 0, words: 0, text: '' }
  const stream = new Transform({
    objectMode: true,
    transform(chunk, encoding, done) {
      const part = readingTime(chunk.toString(encoding), options)
      stats.minutes += part.minutes
      stats.time += part.time
      stats.words += part.words
      done()
    },
    flush(done) {
      stats.text = `${Math.ceil(Number(stats.minutes.toFixed(2)))} min read`
      this.push(stats)
      done()
    },
  })
  return Object.assign(stream, { stats, options })
} as unknown as Make
export default readingTimeStream
