import {h} from '../../runtime.js'
export default function Lab({children}:{children:HTMLElement}):HTMLElement {
  return <section><nav><a href="/lab">Laboratório</a> · <a href="/lab/catalogo">Catálogo</a> · <a href="/lab/fluxo">Fluxo</a> · <a href="/lab/acao">Favoritos</a> · <a href="/lab/relatorio">Relatório</a></nav>{children}</section>
}

