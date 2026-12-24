# Tessurix 0.6.0-alpha.2 · decisão de lançamento

**Registro histórico da validação local.** Para as próximas versões, siga o [fluxo automático de publicação](LANCAMENTO.md#publicação-automática-no-npm-pelo-github-actions). O escopo proposto é uma prévia para avaliação com Node 24 e pnpm 11.3.0. Não há compromisso de uso em produção ou compatibilidade direta com Next.js, React e shadcn/ui.

## Evidências locais

- A execução completa de pnpm test:all teve 26 etapas aprovadas, nenhuma falha e uma indisponível (Safari no Windows). Resultados em test-results.json no ambiente de teste.
- NVDA em português, 31 de 31 em cada navegador, Firefox e Edge. A versão anterior apresentou falhas intermitentes. O ensaio passou após conferir foco e visibilidade antes das ações e aguardar a estabilização dos controles. Isso não identifica uma causa única nem substitui avaliação humana.
- Edge, Firefox e WebKit tiveram 45 verificações axe nas galerias, sem violações detectadas. Guidepup percorreu 67 exemplos. Safari nativo e VoiceOver continuam sem validação.
- Os 66 componentes do catálogo principal consultado e Sonner foram verificados nos módulos, na CLI e no pacote instalado. Em 52 componentes a amostra de imports do shadcn/ui contém nomes que não existem como exports homônimos no Tessurix. Veja UI-PARIDADE.md.
- A licença Apache-2.0 e o titular Diego Ramos Claumann constam nos seis pacotes. A ferramenta alpha:check valida arquivos, executáveis, exports e hashes. O repositório indicado é https://github.com/dclaumanndeveloper/tessurix e o canal privado de segurança foi confirmado como habilitado.
- npm create tessurix@alpha e pnpm create tessurix@alpha geraram projetos no ensaio com registro temporário local. A instalação das dependências foi verificada separadamente com arquivos .tgz. O ZIP passou no build:vercel com 16 rotas. O projeto mínimo foi validado com um servidor HTTP usando a função empacotada. Não houve implantação na nuvem.
- O repositório de desenvolvimento ainda usa o Recharts 2.15.4 descontinuado na demonstração avançada. A aplicação gerada usa Chart.js. As referências de migração são sintéticas.

## Pendências para anunciar a prévia

1. Rever a seleção de arquivos, criar o primeiro commit, enviar para main e confirmar os testes no GitHub Actions. Durante a revisão a branch local ainda não tinha commit e não havia branches remotas.
2. Autenticar o publicador do npm. A consulta local retornou ENEEDAUTH. Confirmar permissão de publicação no escopo @tessurix e disponibilidade de create-tessurix. Uma resposta pública 404 não reserva nomes.
3. Conferir versão, hashes, permissões e tag. Publicar primeiro os cinco pacotes de dependências e por último o gerador com acesso público e tag alpha. Validar os comandos em uma máquina limpa usando o registro público. Ver LANCAMENTO.md.
4. Publicar notas com limites conhecidos e instruções de feedback. Para anunciar suporte à Vercel, homologar o projeto em um preview real. Antes de anunciar Safari e VoiceOver, concluir os testes no macOS.

Um site próprio é opcional para o alpha. A documentação no GitHub, um canal para falhas e instruções reproduzíveis de instalação podem atender a primeira rodada.
