import { plugin } from '../index.js'
declare module '../index.js' {
  interface DayjsFactory {
    updateLocale(localeName: string, customConfig: Record<string, unknown>): Record<string, unknown>
  }
}
const isGroup = (value: unknown) => !!value && typeof value === 'object'
export default plugin((_, dayjs) => {
  Object.assign(dayjs, {
    updateLocale(name: string, changes?: Record<string, unknown>) {
      const words = dayjs.Ls[name] as unknown as Record<string, unknown> | undefined
      if (words) for (const [key, value] of Object.entries(changes ?? {})) words[key] = isGroup(words[key]) && isGroup(value) && !Array.isArray(words[key]) ? { ...(words[key] as object), ...(value as object) } : value
      return words
    },
  })
})
