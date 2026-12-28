import { loadTypescript } from './load-typescript.mjs'

/** The TypeScript that reads the code of the build. */
export default loadTypescript(import.meta.url, process.env.TESSURIX_BUILD_CACHE)
