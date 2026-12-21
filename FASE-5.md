# Tessurix 0.6.0-alpha.1 · Migração de aplicações de referência

O relatório REVISAO-LANCAMENTO.md define critérios de beta sem numerar uma quinta fase. Esta entrega usa esses critérios como escopo de engenharia. As duas referências são pequenas aplicações sintéticas criadas neste repositório. A validação de aplicações reais com dados e integrações próprias continua pendente.

## Executar o projeto

Use Node.js 24 e pnpm 11.3.0. Na pasta extraída, execute `pnpm install --frozen-lockfile` e `pnpm dev`. A origem de exemplo em src/pages/_routes.server.ts deve ser substituída antes de publicar. Abra /journal/cache para testar os artigos e /workspace para o formulário de orçamento. Sem uma sessão autenticada, a API de orçamentos retorna 401. Não há usuários nem senhas embutidos no pacote.

## Inventário do Next.js

Execute `pnpm exec tessurix migrate-next ../meu-projeto` no projeto instalado. No repositório, use `node tools/project.mjs migrate-next bench-next`. O comando lê app ou src/app, ignora diretórios privados e links simbólicos encontrados durante a varredura e devolve JSON com origem, sugestão de destino e pontos a revisar. Não grava na aplicação. Analisa convenções de nomes e padrões de texto, sem resolver todo o grafo de imports. Confirme cada item antes da migração. Grupos e rotas paralelas exigem decisão manual. Mova handlers fora de /api para o prefixo aceito ou configure uma reescrita.

| Origem em bench-next/app | Destino em src/pages | Contrato exercitado |
| --- | --- | --- |
| journal/[slug]/page.jsx | journal/[slug].server.tsx | Duas páginas por generateStaticParams, títulos, links, 404 e ISR de 60 s |
| workspace/page.jsx e layout.jsx | workspace/index.tsx | Formulário com quantidade, resultado e erro, título e noindex |
| api/workspace/route.js | api/workspace.server.ts | GET e POST autenticados, resposta privada, quantidade inválida e isolamento por conta |

O inventário pode sugerir [slug]/index.server.tsx. O exemplo usa a forma curta equivalente. Para converter uma página, substitua hooks por sinais, retire as chaves React desnecessárias de listas estáticas, passe os parâmetros diretamente à página e declare protectedPaths para cada recurso privado. A API usa exclusivamente o usuário da sessão no cálculo. A página pública contém o formulário vazio. O exemplo não persiste pedidos nem implementa faturamento.

## Validação no repositório

`pnpm test:phase5` compila o Tessurix, cria um Redis temporário e compila a referência Next.js em produção. Requer o binário de teste Redis ou Docker e Edge ou Chromium do Playwright. A integração também faz parte de `pnpm test:all`. O arquivo phase5-results.json registra as versões, hardware, medições e verificações do axe. Os exemplos Next ficam no repositório e não integram o ZIP da aplicação Tessurix.

Os dois servidores usam portas de loopback e a mesma implementação de sessão Redis. O Tessurix emite as sessões com MFA para duas contas sintéticas e ambos consultam essas sessões. A comparação inclui acesso anônimo, troca de identidade enviada no corpo, quantidade inválida, logout, 404, navegação e preenchimento pelo navegador. Não mede duas implementações independentes de login. Os testes de indisponibilidade do Redis e reversão da CLI são etapas separadas da suíte Tessurix.

Cada rota recebe 10 aquecimentos e 100 amostras sequenciais por framework. A latência inclui o corpo HTTP inteiro, sem compressão, em milissegundos. O teste usa os servidores na mesma máquina e mede um de cada vez. O JavaScript corresponde à soma de transferSize de recursos .js em contexto novo de navegador após networkidle, incluindo cabeçalhos. Scripts inline no HTML ficam fora da conta. A medição não representa tráfego externo, uma CDN ou carga sustentada. Os percentis de cauda são sensíveis à carga local e ao tamanho da amostra.

## Antes da promoção

Leve o inventário a duas aplicações reais. Compare fluxos autenticados, operações de gravação e isolamento de dados com usuários de teste, incluindo expiração, falha do armazenamento, restauração e rollback. Execute a matriz nos dispositivos de destino e repita o benchmark com distribuição de tráfego representativa. Mantenha a versão anterior disponível e defina o critério de reversão antes de alternar tráfego.
## Ensaio local da versão 0.6.0-alpha.1

Node 24.22.1, Intel Core i5-1334U, Next.js 16.5.3, Edge e dois servidores locais. Os valores abaixo são da execução registrada em phase5-results.json no repositório.

| Rota e framework | p50 ms | p95 ms | p99 ms |
| --- | ---: | ---: | ---: |
| Artigo Tessurix | 6,566 | 21,324 | 23,963 |
| Artigo Next.js | 5,976 | 9,932 | 11,199 |
| API privada Tessurix | 6,531 | 14,559 | 17,316 |
| API privada Next.js | 7,794 | 10,904 | 13,407 |

O primeiro acesso ao artigo, anterior ao aquecimento, encontrou STALE no Tessurix e HIT no Next.js. Não há classificação de cache para cada amostra. Os arquivos .js transferidos no artigo somaram 7.102 bytes no Tessurix e 135.808 no Next.js. No formulário, 11.068 e 136.790 bytes respectivamente. O Next.js teve p95 e p99 menores em ambas as rotas. O Tessurix teve p50 menor na API. Nenhuma violação foi encontrada pelo axe nas quatro páginas no estado inicial e nas regras selecionadas. Consulte UI-PARIDADE.md para o levantamento de componentes.
