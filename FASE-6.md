# Fase 6 · Navegação progressiva

## Painéis interativos

Execute `pnpm dev`, abra [/phase](http://127.0.0.1:4173/phase) e clique em **Carregar painéis**. O resumo e a visão geral chegam em blocos independentes. A página mantém o contador do resumo quando a visão geral chega.

O servidor envia a estrutura da página com os layouts e os metadados. Cada painel ou bloco de um gerador assíncrono deve produzir uma árvore HTML completa. A navegação hidrata cada bloco antes de inseri-lo e remove o indicador de carregamento no fim da resposta. Ao trocar de página, o cliente cancela a leitura e libera os componentes da página anterior.

A requisição interna usa `Accept: application/x-tessurix-stream`. A resposta contém uma string JSON por linha e termina com uma linha `null`. Um intermediário deve preservar o cabeçalho Accept e encaminhar os dados sem acumular toda a resposta para que o usuário veja os blocos antecipadamente. Acesso direto, navegadores sem TextDecoderStream e destinos com interceptação continuam recebendo HTML. Uma resposta interrompida durante a navegação ativa faz o navegador tentar abrir a URL diretamente.

## Um modal com várias origens

Em uma página de destino, exporte uma string ou uma lista de caminhos locais.

```tsx
export const interceptFrom = ['/phase', '/phase/parallel', '/phase/optional/[[name]]']
```

O roteador aplica as mesmas convenções de parâmetros das páginas. A comparação usa o caminho da origem, sem consulta ou fragmento. Em `/phase/optional/Renata`, clique em **Detalhes**. Escape e Voltar fecham o diálogo e preservam o conteúdo da origem. Avançar reabre o diálogo. Ao abrir `/phase/details` diretamente, o navegador exibe a página inteira.

A interceptação controla a apresentação. O servidor continua responsável pela autorização. Há suporte para um diálogo por vez. Os painéis compartilham a URL da página e ainda não têm históricos independentes.

## Pré-renderização parcial com `staticShell`

Em uma página `.server.tsx`, exporte `staticShell` para renderizar uma parte pública durante o build. Abra `/phase`, salve uma cor e clique em **Abrir preferências** para testar [o exemplo](src/pages/phase/partial/%5Bid%5D.server.tsx). O cabeçalho e o contador vêm do build. O servidor lê a cor e o identificador do painel a cada acesso.

```tsx
import { h, type ServerProps } from '../../../runtime.js'

export function staticShell() {
  return <header><h1>Preferências</h1></header>
}

export default function Page({ cookies }: ServerProps) {
  return <main>{cookies.get('phaseColor') ?? 'sem preferência'}</main>
}
```

A função pode ser assíncrona e não recebe argumentos. O build guarda o HTML gerado no manifesto de rotas. Todos os visitantes, idiomas e parâmetros de uma mesma rota compartilham esse trecho até o próximo build. Use apenas dados públicos, inclusive nas propriedades dos componentes interativos. Variáveis de ambiente e dados consultados durante o build também podem conter segredos.

O servidor resolve a rota, verifica o acesso e calcula os metadados antes de enviar o primeiro bloco. A parte dinâmica vem depois do trecho público. Na navegação SPA, o navegador hidrata os componentes desse trecho enquanto aguarda os próximos blocos. No acesso direto, o navegador recebe HTML progressivamente e ativa os componentes após ler o documento.

O build rejeita a combinação com `prerender` ativo, `generateStaticParams`, `revalidate` ou `cdn`. A resposta completa usa `Cache-Control: no-store`. Para atualizar o trecho público, gere outro build. A API atual cria um único trecho inicial por rota. Ela ainda não permite intercalar várias regiões estáticas e dinâmicas na árvore.

## Preservação de sinais em desenvolvimento

Inicie `pnpm dev`, clique em **Aumentar** na página inicial e edite o texto do título em `src/pages/index.tsx`. O novo título deve aparecer com o contador no valor anterior. Altere `signal(0)` para `signal(5)` e o contador passará a iniciar em 5.

O navegador guarda os valores em memória durante a troca de versão. Depois de hidratar o HTML novo, aplica os valores aos sinais novos. A restauração depende do arquivo da página ou do componente, das propriedades, do painel e da sequência de valores iniciais. Instâncias idênticas na captura anterior são descartadas para evitar a troca de estado entre elas. Navegações comuns e recargas completas iniciam o estado novamente.

A captura cobre sinais criados de forma síncrona durante a montagem. Todos os sinais da instância precisam ter valores iniciais simples (números, textos ou booleanos) e preservar seus tipos. Alterar o número de sinais ou seus valores iniciais reinicia a instância. Se dois sinais começarem com o mesmo valor, trocar a ordem deles pode trocar seus estados. Recarregue a página após uma mudança desse tipo. Objetos, efeitos externos e campos sem vínculo com sinais não têm garantia de preservação.

O teste `pnpm release:pack && pnpm test:release` instala os pacotes em um projeto temporário, edita CSS e TSX com o servidor ativo e verifica os contadores da página e de duas instâncias de um componente cliente.

## Testes

Execute `pnpm test:phase2` e `pnpm test:phase3` com os navegadores do Playwright instalados. Defina `BROWSER_CHANNEL=chromium` para usar Chromium no lugar do Edge. A fase 2 bloqueia o painel principal até confirmar que o primeiro contador funciona, verifica a preservação do valor e testa a saída durante uma resposta incompleta. A fase 3 cobre SEO, prefetch e hidratação.
