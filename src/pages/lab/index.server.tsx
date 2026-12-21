import {h} from '../../runtime.js'
export const title='Laboratório'
export const prerender=true
export const stylesheet=false
export default function Lab():HTMLElement {
  return <main><h1>Laboratório</h1><a href="/lab/catalogo">Abrir catálogo</a></main>
}
