/** For import('package').catch(absent): the packages that only some projects install. */
export function absent(error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
}
export const missing = (name, use) => Error(use + ' precisa do pacote ' + name + '. Execute pnpm add ' + name)
