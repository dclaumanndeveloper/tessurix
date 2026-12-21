# Tessurix · distribuição do alpha e critérios de beta

Repositório indicado pelo titular — https://github.com/dclaumanndeveloper/tessurix

## Alpha fechado

Distribua o ZIP validado aos testadores autorizados com os guias, limitações e canal de retorno. O ZIP usa pacotes locais em vendor. A instalação offline exige o restante das dependências já em cache. O exemplo usa pnpm como padrão. Confira os relatórios da primeira execução e das repetições antes de divulgar resultados de acessibilidade.

## Alpha público

1. A licença Apache-2.0, o titular Diego Ramos Claumann e a distribuição pública com a tag alpha estão configurados. A raiz e os projetos gerados permanecem privados. O GitHub Private Vulnerability Reporting foi verificado como habilitado. Veja [SECURITY.md](SECURITY.md). Revise a atribuição de ativos de terceiros.
2. Confirmar controle de @tessurix no npm e direito de publicação de create-tessurix. O repositório GitHub e o escopo npm são independentes. Usar conta protegida por 2FA ou publicação confiável configurada. Não registrar credenciais no projeto.
3. Revisar arquivos e licenças antes de enviar código ao GitHub. Evitar credenciais, perfis de teste, relatórios com caminhos locais, artefatos e arquivos .env. A URL do repositório já consta nos seis manifestos.
4. Executar pnpm install --frozen-lockfile, pnpm test:all, pnpm alpha:check e conferir os pacotes gerados em .tessurix/packs.json. Reproduzir a instalação em diretórios limpos e nos ambientes de CI. Resolver falhas intermitentes antes de anunciar suporte. Atestar origem dos artefatos e registrar versão e hashes.
5. Com autorização, publicar os pacotes públicos @tessurix/runtime, @tessurix/compiler, @tessurix/server, @tessurix/ui e @tessurix/cli na mesma versão. Publicar create-tessurix por último. Usar a tag alpha e conferir as tags resultantes. Não publicar a raiz. A versão de cada pacote publicada no npm é imutável.
6. Em uma pasta limpa, testar os comandos abaixo separadamente depois que a tag existir. O gerador cria o projeto e imprime os comandos de instalação. O gerenciador padrão do projeto continua sendo pnpm.

```sh
pnpm create tessurix@alpha meu-app
npm create tessurix@alpha outro-app
```

A tag latest deve apontar para uma versão aprovada para uso por padrão. Para executar a CLI do projeto use pnpm exec tessurix dev. O executável vem de @tessurix/cli. Não há necessidade de um pacote sem escopo chamado tessurix para o fluxo create.

Referências — [pnpm create](https://pnpm.io/cli/create), [npm init](https://docs.npmjs.com/cli/v11/commands/npm-init/), [pacotes públicos com escopo](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/).

## Ensaiar os comandos sem publicar

Após pnpm release:pack execute `node test-alpha-registry.mjs`. O teste serve o pacote create-tessurix pelo endereço de loopback e executa npm e pnpm em diretórios temporários. Confere a tag alpha, o download do arquivo, a configuração da Vercel e as versões exatas das cinco dependências geradas. O teste de instalação dos pacotes de dependência usa os tarballs locais em `pnpm test:release`. Após publicar, repita o fluxo em diretórios limpos usando o registro público.

## Beta

Validar dois projetos reais migrados, um editorial e um SaaS. Estabelecer metas de latência e peso de JavaScript, repetir medições sob carga e verificar sessões e privacidade, falhas de dependências, atualização com abas antigas, rollback e observabilidade. Homologar na Vercel com tráfego representativo. Verificar Safari e VoiceOver nativos e o NVDA em ambiente interativo. Documentar incompatibilidades de API e suporte. Os exemplos sintéticos da Fase 5 são uma etapa de preparação.
