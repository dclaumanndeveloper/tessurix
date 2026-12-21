export const revalidate=60
export default function Page(){
  return <main><h1>Catálogo</h1><p>{new Date().toISOString()}</p></main>
}
