import Link from 'next/link'
export default function Page(){
  return <main><h1>Laboratório</h1><Link prefetch={false} href="/lab/catalogo">Abrir catálogo</Link></main>
}
