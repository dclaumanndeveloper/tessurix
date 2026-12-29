// The same cases for the keys of an object: change-case/keys.
import * as cases from './change-case.js'

function keysWith<Of extends cases.Options>(change: (name: string, options?: Of) => string) {
  /** depth: how many objects inside each other. */
  return function changeKeys(object: unknown, depth = 1, options?: Of): unknown {
    if (!depth || object === null || typeof object !== 'object') return object
    if (Array.isArray(object)) return object.map((item) => changeKeys(item, depth - 1, options))
    const result = Object.create(Object.getPrototypeOf(object))
    for (const [name, value] of Object.entries(object)) result[change(name, options)] = changeKeys(value, depth - 1, options)
    return result
  }
}
export const camelCase = /* @__PURE__ */ keysWith(cases.camelCase)
export const capitalCase = /* @__PURE__ */ keysWith(cases.capitalCase)
export const constantCase = /* @__PURE__ */ keysWith(cases.constantCase)
export const dotCase = /* @__PURE__ */ keysWith(cases.dotCase)
export const kebabCase = /* @__PURE__ */ keysWith(cases.kebabCase)
export const noCase = /* @__PURE__ */ keysWith(cases.noCase)
export const pascalCase = /* @__PURE__ */ keysWith(cases.pascalCase)
export const pathCase = /* @__PURE__ */ keysWith(cases.pathCase)
export const sentenceCase = /* @__PURE__ */ keysWith(cases.sentenceCase)
export const snakeCase = /* @__PURE__ */ keysWith(cases.snakeCase)
export const trainCase = /* @__PURE__ */ keysWith(cases.trainCase)
