import {h} from '../../../runtime.js'
export const title='Catálogo'
export const revalidate=60
export const stylesheet=false
export default function Catalog():HTMLElement{
  return <main><h1>Catálogo</h1><p>{new Date().toISOString()}</p></main>
}
