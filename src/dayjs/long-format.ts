// The formats that each language has: L, LL, LT…
export const english: Record<string, string> = { LTS: 'h:mm:ss A', LT: 'h:mm A', L: 'MM/DD/YYYY', LL: 'MMMM D, YYYY', LLL: 'MMMM D, YYYY h:mm A', LLLL: 'dddd, MMMM D, YYYY h:mm A' }
/** MMMM is MMM in the short one. */
export const short = (format: string): string => format.replace(/(\[[^\]]+])|(MMMM|MM|DD|dddd)/g, (_, plain?: string, letters?: string) => plain || (letters as string).slice(1))
export const long = (template: string, formats: Partial<Record<string, string>> = {}): string =>
  template.replace(/(\[[^\]]+])|(LTS?|l{1,4}|L{1,4})/g, (_, plain: string | undefined, letters: string) => plain || formats[letters] || english[letters] || short(formats[letters.toUpperCase()] as string))
