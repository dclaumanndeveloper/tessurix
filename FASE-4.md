# Tessurix 0.5.0-alpha.1 · Operação e lançamento

Esta fase cobre operação, observabilidade, resiliência e preparação para lançamento. O contrato continua em prévia. Os exemplos de SEO e formulário ficam em /seo/pt-BR e /phase. Use Node 24 e pnpm 11.3.0.

## Instrumentação padrão

O servidor atribui X-Request-Id antes do middleware. Para rastrear uma falha, obtenha esse ID na resposta e procure o evento JSON correspondente nos logs. Cada evento inclui a versão do framework, uma impressão do build (release), método, padrão da rota, status, duração em milissegundos e, quando disponíveis, cache e categoria da falha. Os eventos não contêm URL bruta, parâmetros, cookies, corpo, mensagem da exceção nem stack. A mensagem e o stack vão separadamente para stderr, com o mesmo ID. Use `TESSURIX_ERRORS=off` para desativar essa saída. APIs recebem requestId no segundo argumento. Em respostas já iniciadas, uma falha de streaming pode aparecer como status 200 com failure. Encerramento pelo cliente aparece como 499 na telemetria.

Por padrão são emitidas falhas. Defina TESSURIX_LOG=all para registrar todas as respostas que passam pelo Node. Para integrar um coletor, configure o módulo src/pages/_routes.server.ts.

```ts
export const monitoring = {
  maxActive: 1024,
  timeoutMs: 30000,
  logger(event: object) { console.log(JSON.stringify(event)) }
}
```

createApp aceita monitoring com precedência sobre o arquivo. logger false desabilita emissão. O coletor pode devolver uma Promise. Falhas do coletor incrementam dropped. Encaminhe eventos com fila limitada e faça o envio fora da requisição. O servidor não garante persistência do log assíncrono no encerramento de uma função.

server.metrics() fornece uma cópia dos contadores locais por padrão de rota, códigos HTTP, estados de cache, erros, histograma de duração, requisições ativas, tempo de processo, RSS em bytes e CPU acumulada em microssegundos. p50, p95 e p99 são limites superiores dos intervalos em milissegundos. Acima do último limite aparece >15000. Os dados reiniciam com o processo. Agregue os histogramas de todas as instâncias antes de calcular percentis globais. O framework não expõe métricas detalhadas por HTTP público.

## Runbook

1. Use GET /_tessurix/live para verificar o processo e GET /_tessurix/ready para receber 200 quando apto ou 503 durante drenagem ou quando o cliente Redis configurado não estiver pronto. A prontidão usa o estado da conexão. Monitore latência e erros reais do Redis separadamente.
2. Em picos de 503, compare active com maxActive, examine a prontidão e os erros do armazenamento. Excesso de requisições retorna Retry-After de um segundo. Em 504, examine p95 e p99 por rota e imponha prazos nas dependências. Após o envio de cabeçalhos o prazo encerra a conexão. O prazo HTTP não desfaz efeitos de uma ação nem cancela automaticamente todas as Promises da aplicação.
3. Ao atualizar, inicie a nova versão, confira prontidão e rotas representativas e transfira o tráfego. No processo anterior, envie SIGTERM ou chame await server.drain(15000). O servidor deixa de aceitar conexões, aguarda as existentes e força o encerramento ao esgotar o prazo. Configure o orquestrador com tempo superior a esse limite. A Vercel controla o ciclo das funções.
4. Para reverter um projeto criado pela CLI, execute pnpm rollback e reinicie com pnpm start. A reversão local troca o manifesto. Preserve a versão anterior e seus arquivos. Planeje migrações de banco retrocompatíveis. Em hospedagem gerenciada restaure o deployment anterior e verifique novamente os indicadores.
5. Em falhas após implantação, correlacione release, id e route. Separe erros de renderização, de slots, de streaming e de infraestrutura. Preserve apenas dados necessários ao diagnóstico. Valide o comportamento com Redis indisponível em ambiente isolado.

## Verificação

No repositório, pnpm test:phase4 executa os testes focados. pnpm test:all executa a matriz e compara nove respostas de referência do Rust com o build portátil. A comparação inclui status, tipo e hash do corpo após normalizar IDs de módulos e timestamp do exemplo ISR. O teste do adaptador local confere módulos estáticos com hash e a função Node. O comportamento da CDN, as quotas, o roteamento da plataforma e a implantação sem indisponibilidade ainda requerem homologação real.

A relação em tools/shadcn-catalog.json representa a seção All Components de https://ui.shadcn.com/docs/components. Ao revisar uma versão, compare novamente a lista com o site e atualize a referência. O teste verifica a lista da CLI, módulos e exports. A suíte da UI também instala os arquivos e verifica o TypeScript. Componentes adicionais do ecossistema AI Elements e registries de terceiros têm escopos próprios. A presença de um componente não garante equivalência de API, aparência, atalhos ou comportamento com o original.

## Critérios de promoção

Antes da publicação pública, confirme titularidade e licença, revisão das dependências, matriz de CI nos sistemas de destino e canal de suporte. Para beta, valide a migração de uma aplicação de conteúdo e de um SaaS, incluindo dados privados, falha do Redis, rollback e medições comparáveis. Para estável, valide atualizações sem indisponibilidade e execute acessibilidade nativa nos sistemas alvo. A demonstração avançada ainda usa Recharts 2.15.4 descontinuado. A versão 3.11.3 trouxe erros nas declarações do Redux Toolkit 2.16.0 e 2.8.2 sob as verificações estritas atuais. O pacote @tessurix/ui usa Chart.js. O override de Redux foi removido.
