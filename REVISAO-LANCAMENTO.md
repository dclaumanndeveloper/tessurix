# Tessurix · revisão de lançamento

> **Nota histórica:** Este documento é um registro de pré-alfa anterior à criação do histórico Git, do CI, da licença Apache-2.0 e da distribuição em 8 pacotes. Para o estado atual de lançamento e suporte, consulte [LANCAMENTO.md](LANCAMENTO.md) e [SUPORTE.md](SUPORTE.md).

## Decisão

Recomendo manter como prévia de desenvolvimento. O objetivo inicial viável é oferecer uma alternativa para novas aplicações TypeScript com SSR. Migrar projetos do App Router sem reescrever componentes ou rotas exigiria compatibilidade adicional. A revisão considera o diretório local sem histórico Git. A autoria das diferenças não pode ser determinada por timestamps.

## Achados por prioridade

### P0 · Distribuição e reprodução do build

- [package.json](package.json) contém private true, sem versão ou exports públicos. A [CLI](tools/tessurix.mjs) instala componentes em um projeto Tessurix que já existe. O script dev compila uma vez e abre o servidor. O build local depende de Cargo e ferramentas em devDependencies. Não encontrei licença de distribuição, changelog ou fluxo de CI nesta raiz.
- [application.mjs](application.mjs) registra pedidos de demonstração. [ssr/build.mjs](ssr/build.mjs) trata login.tsx e conta.tsx pelos nomes. [tessurix-server.mjs](tessurix-server.mjs) pressupõe arquivos de exemplo. Separar pacotes runtime, servidor, compilador, CLI, UI e aplicação de exemplo. Declarar dependências de consumo e manter Next e ferramentas de benchmark fora do pacote distribuído.
- Aceite para uma primeira prévia pública: gerar pacote versionado com licença definida pelo titular, instalar em diretório limpo sem copiar o repositório, criar app com pnpm, desenvolver com recarga, compilar e iniciar em Windows e Linux. Validar o conteúdo empacotado e excluir credenciais e artefatos de teste.

### P0 · Versões de aplicações durante deploy

- [ssr/build.mjs](ssr/build.mjs) deriva IDs da ordem das rotas. [ssr/routes.mjs](ssr/routes.mjs) usa esses IDs como URL de módulo. [ssr/navigation.mjs](ssr/navigation.mjs) importa a URL diretamente. Inserir uma rota pode associar um módulo diferente à mesma URL numa aba antiga. O navegador também pode reutilizar o módulo já importado na aba. O risco foi identificado por leitura do código, sem simular dois deploys.
- Adotar manifesto por build, URLs com hash de conteúdo e retenção da versão anterior. Testar navegação A → B com aba antiga, rollback e falha na hidratação. Separar cache de assets imutáveis do HTML personalizado. O servidor local hoje define no-store inclusive para scripts.
- [compiler/src/main.rs](compiler/src/main.rs) percorre os arquivos presentes sem coletar saídas órfãs de fontes excluídas. Criar build limpo em diretório temporário e promover atomicamente. Testar remoção de um módulo ainda importado e comparar saídas incrementais com builds limpos.

### P0 · Contrato de execução e rotas

- [tessurix-server.mjs](tessurix-server.mjs#L47) limita APIs comuns a GET e HEAD após tratar ações. [ssr/routes.mjs](ssr/routes.mjs#L34) limita SSG e ISR a rotas públicas fixas exclusivas de servidor. O streaming exige página de servidor. Parâmetros dinâmicos aceitam apenas letras ASCII, números, hífen e sublinhado. O SSR aceita uma lista curta de tags, incluindo links locais, sem suporte geral a img ou video em [ssr/renderer.mjs](ssr/renderer.mjs).
- Para migrar aplicações reais, oferecer handlers por arquivo e método, corpo e resposta em fluxo, cookies e redirecionamentos, parâmetros opcionais e catch-all, geração de parâmetros estáticos, invalidação por caminho e tag, estados de carregamento, erro e 404 por segmento. Manter validação segura de URLs ao ampliar HTML.
- [src/interop.ts](src/interop.ts) cria uma raiz React no cliente. Não há mecanismo equivalente ao protocolo React Server Components para transferir árvores mistas e preservar estado no cliente. Documentar a fronteira e testar uma página com dados de servidor e dois componentes interativos independentes. Definir se o produto promete migração com adaptações ou compatibilidade de API.

### P1 · Falha confirmada na DataTable remota

- [src/ui-kit/data-table.tsx](src/ui-kit/data-table.tsx#L40) aceita nós DOM, texto e listas no appendDomChild. Na hidratação o TSX representa elementos como objetos do adaptador SSR. Esses objetos são descartados ao renderizar células remotas. A falha afeta inclusive conteúdo acessível.
- Reprodução local em JSDOM com a substituição de runtime usada no build, DataTable com columns=['nome'], rows=[['Ana']], renderCell retornando um strong e remote retornando [['Bia']]. Antes da hidratação obtive `<td><strong>Ana</strong></td>`. Depois da resposta obtive `<td></td>`. Esperado `<td><strong>Bia</strong></td>`.
- Usar a montagem do runtime no conteúdo dinâmico, descartando efeitos ao trocar de página ou desmontar. Acrescentar regressão com texto, TSX, sinal e botão interativo. Confirmar restauração de foco e resposta fora de ordem.
- Durante paginação pendente o campo antigo ainda permite edição e dispara onEdit por índice. Em JSDOM confirmei aria-busy=true com campo habilitado e callback da linha 0. Separar página exibida e solicitada, adicionar chave estável de linha e definir comportamento de erro e edição concorrente.

### P1 · Custo de JavaScript medido

- O artefato local da home contém 337.415 bytes, 111.975 bytes em gzip. A página /ui-advanced contém 1.101.428 bytes, 335.071 em gzip. São tamanhos do JS da rota, sem CSS, navegação ou HTML.
- Ensaio em memória com esbuild, bundle ESM minificado e jsxFactory h, lendo [src/pages/index.tsx](src/pages/index.tsx). Importar Button, Card e Badge do índice da UI gerou 335.379 bytes e 111.135 em gzip. Alterar somente esses imports para os três módulos diretos gerou 3.516 bytes e 1.737 em gzip. O metafile mostrou Chart.js e o núcleo da tabela na primeira versão. O ensaio isola o empacotamento, sem medir latência ou comparar com Next.js.
- Oferecer subcaminhos públicos, eliminar inicializações desnecessárias, dividir módulos de gráficos e criar teste automático de tamanho por rota. Não marcar todos os módulos livres de efeitos sem verificação.

### P1 · Operação e experiência de desenvolvimento

- [ssr/routes.mjs](ssr/routes.mjs#L16) fixa o idioma pt-BR e gera título simples. [ssr/navigation.mjs](ssr/navigation.mjs) transfere título e folha de estilos, sem sincronização geral de metadados. Adicionar API para idioma, canonical, descrição, compartilhamento, robots e sitemap, além de imagens, fontes e arquivos públicos.
- [tools/build-vercel.mjs](tools/build-vercel.mjs) usa esbuild no ambiente Vercel e pode usar Rust fora dele. Executar os mesmos projetos de referência nos dois caminhos em CI. [tools/package-vercel.mjs](tools/package-vercel.mjs) encaminha todas as rotas para uma função. Testar entrega estática, limites de streaming, cache entre instâncias, perda do Redis, métricas e reversão. Não houve deploy nesta revisão.
- Adicionar logs estruturados ligados ao ID de requisição, rastreamento de erros por rota e versão, testes de falha e política de suporte. Rever dependências antes do lançamento. O lockfile marca Recharts 2.15.4 como descontinuado. O override de Redux Toolkit foi introduzido na tentativa anterior de migrar para v3 e deve ser reavaliado. Não trocar a versão sem testar o adaptador e o gráfico.

## Evidência e limites

TypeScript sem emissão passou. Cargo em modo offline passou no único teste do compilador. A verificação pnpm offline limitada ao lockfile retornou sucesso, sem provar instalação limpa. Os ensaios de bundle e JSDOM foram locais. A matriz gravada em [ui-a11y-results.json](ui-a11y-results.json) contém 45 varreduras sem violações registradas e 31 verificações do NVDA por navegador em Edge e Firefox. Resultados anteriores não validam a revisão atual. Safari e VoiceOver continuam sem execução registrada. Não houve nova suíte completa, auditoria de segurança, benchmark de uma hora ou teste em produção.

## Critério para recomendação pública

1. Prévia instalável com CI, exemplos isolados e documentação de limites.
2. Beta com uma aplicação de conteúdo e um SaaS migrados de Next.js. Comparar rotas, formulários, autenticação, acessibilidade, cache, comportamento em falhas, JS transferido e latências p50/p95/p99 em hardware equivalente.
3. Estável após validar atualizações sem indisponibilidade, rollback, identidade e dados privados, contratos versionados, política de correções de segurança e roteiro de migração.

Referências para escopo: [produção](https://nextjs.org/docs/app/guides/production-checklist), [handlers HTTP](https://nextjs.org/docs/app/getting-started/route-handlers), [componentes de servidor e cliente](https://nextjs.org/docs/app/getting-started/server-and-client-components) e [hospedagem própria](https://nextjs.org/docs/app/guides/self-hosting).

