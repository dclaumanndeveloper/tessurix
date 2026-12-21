import Link from 'next/link'
export default function Lab({children}){
  return <section><nav>
    <Link prefetch={false} href="/lab">Laboratório</Link> · <Link prefetch={false} href="/lab/catalogo">Catálogo</Link> · <Link prefetch={false} href="/lab/fluxo">Fluxo</Link> · <Link prefetch={false} href="/lab/acao">Favoritos</Link> · <Link prefetch={false} href="/lab/relatorio">Relatório</Link>
  </nav>{children}</section>
}
