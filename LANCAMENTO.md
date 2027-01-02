# Tessurix · distribuição do alpha e critérios de beta

Repositório indicado pelo titular — https://github.com/dclaumanndeveloper/tessurix

## Alpha fechado

Distribua o ZIP validado aos testadores autorizados com os guias, limitações e canal de retorno. O ZIP usa pacotes locais em vendor. A instalação offline exige o restante das dependências já em cache. O exemplo usa pnpm como padrão. Confira os relatórios da primeira execução e das repetições antes de divulgar resultados de acessibilidade.

## Publicação automática no npm pelo GitHub Actions

O workflow [release.yml](.github/workflows/release.yml) publica somente quando o repositório original recebe uma nova tag Git `vX.Y.Z-alpha.N` correspondente à versão do projeto. Pull requests, pushes em branches e execuções manuais apenas validam. A publicação usa a tag npm `alpha` e depois move `latest` para a mesma versão, que passa a ser a principal na página do npm. Se `latest` já apontar para uma versão estável, ela é preservada.

### Configuração pelo terminal

Com Node 24 e GitHub CLI autenticado como administrador, execute os comandos na raiz do repositório. Se o npm instalado não oferecer `npm trust github --allow-publish`, o configurador usa `npm exec` para executar o npm 11.19.1 temporariamente, sem atualizar o npm global.

```sh
node tools/setup-publishing.mjs --dry-run
node tools/setup-publishing.mjs --apply
```

O primeiro comando simula os vínculos no npm. O segundo solicita login no npm quando necessário, cria o ambiente caso esteja ausente, confere a regra de tags e configura os oito pacotes. Execute diretamente no terminal, sem redirecionar a saída. Se o npm pedir autenticação de dois fatores, pressione Enter e confirme no navegador oficial. Para cada consulta interativa, digite `criar` somente se a lista estiver vazia, ou `ok` se o vínculo já corresponder ao destino exibido. Se houver divergência, digite `sair` para interromper. Enter sem resposta repete a pergunta. Não compartilhe links de autenticação ou códigos. Se houver uma configuração conflitante, revise-a antes de repetir. Nenhum comando publica pacotes. Restrinja também a criação das tags com um ruleset.

### Configuração única

1. Em **GitHub → Settings → Environments**, configure o ambiente `npm` para aceitar apenas tags `v*-alpha.*`. Restrinja a criação e a alteração dessas tags aos responsáveis por releases com um ruleset. Para publicação sem intervenção, deixe o ambiente sem aprovação manual.
2. Em **npm → Settings → Trusted publishing** de cada um dos oito pacotes, selecione GitHub Actions. Informe o proprietário `dclaumanndeveloper`, repositório `tessurix`, arquivo `release.yml` e ambiente `npm`. Autorize a publicação direta e marque **Allow npm dist-tag**, necessário para atualizar `latest`. O configurador do terminal não habilita essa opção. O job solicita um token OIDC temporário e envia a proveniência. Não é necessário cadastrar `NPM_TOKEN`. Consulte a [documentação do npm](https://docs.npmjs.com/trusted-publishers/).
3. Confirme que o repositório de origem é público para emitir a proveniência e que o runner usa npm 11.21.0 ou superior. Apenas o job de publicação recebe `id-token: write`.

### Nome novo no npm

O npm só vincula um pacote que já existe. Antes da primeira publicação de um nome novo, como `@tessurix/icons`, reserve-o com uma versão vazia. Em uma pasta vazia chamada `icons`, fora do repositório:

```sh
npm init -y --scope=@tessurix
npm version 0.6.0-alpha.0 --no-git-tag-version
npm publish --access public --tag alpha
```

Depois rode `node tools/setup-publishing.mjs --apply` e marque **Allow npm dist-tag** no site do npm. Sem o nome reservado, o job `publish` para antes de enviar qualquer pacote.

### Preparação da versão

Confira as versões existentes dos oito pacotes. Atualize `version` em `package.json` e `ssr/operations.mjs` para uma versão alpha inédita e superior à atual. Registre as mudanças em `CHANGELOG.md`. Para testar localmente sem publicar, execute na raiz com Node 24 e pnpm 11.3.0 em Linux.

```sh
pnpm install --frozen-lockfile
pnpm release:pack
node tools/alpha-check.mjs --stage
node --test test-publish.mjs
node tools/publish-alpha.mjs
```

Depois de integrar a versão revisada na branch principal, crie e envie a tag do commit aprovado. **O envio da tag inicia a publicação pública.**

```sh
version=$(node -p "require('./package.json').version")
git tag -a "v$version" -m "Tessurix $version"
git push origin "refs/tags/v$version"
```

### Verificação e recuperação

Após aprovação das verificações do Linux e do Windows, o job `publish` baixa os oito arquivos validados no Linux e confere os hashes SHA-256. Ele consulta o registro antes do primeiro envio, envia as sete bibliotecas e verifica a integridade SHA-512 e a tag pública de cada uma. O npm pode levar alguns minutos para disponibilizar um envio aceito, por isso a verificação aguarda até cerca de 10 minutos. O gerador `create-tessurix` sai por último, somente depois que todas as bibliotecas estiverem confirmadas.

Em caso de falha parcial, corrija a configuração e use **Re-run failed jobs** na mesma execução enquanto os artefatos estiverem disponíveis (14 dias). O job pula versões idênticas já publicadas com a tag correta e tenta atualizar `latest` novamente. Se houver divergência de conteúdo ou uma versão mais nova em `alpha`, ele interrompe o processo. Não mova a tag Git nem tente sobrescrever uma versão publicada.

### Rollback e depreciação no npm

Se uma versão publicada apresentar regressão grave, aponte as tags `alpha` e `latest` para a versão estável anterior nos oito pacotes:

```sh
prev=0.6.0-alpha.9
for pkg in @tessurix/runtime @tessurix/compiler @tessurix/server @tessurix/ui @tessurix/cli @tessurix/react @tessurix/icons create-tessurix; do
  npm dist-tag add "$pkg@$prev" alpha
  npm dist-tag add "$pkg@$prev" latest
done
```

Para sinalizar a versão problemática aos consumidores sem quebrar builds fixados, execute `npm deprecate "$pkg@$bad" "Regressão conhecida; use $prev ou superior"` nos oito pacotes.

## Alpha público

1. A licença Apache-2.0, o titular Diego Ramos Claumann e a distribuição pública com a tag alpha estão configurados. A raiz e os projetos gerados permanecem privados. O GitHub Private Vulnerability Reporting foi verificado como habilitado. Veja [SECURITY.md](SECURITY.md). Revise a atribuição de ativos de terceiros.
2. Confirmar controle de @tessurix no npm e direito de publicação de create-tessurix. O repositório GitHub e o escopo npm são independentes. Usar conta protegida por 2FA ou publicação confiável configurada. Não registrar credenciais no projeto.
3. Revisar arquivos e licenças antes de enviar código ao GitHub. Evitar credenciais, perfis de teste, relatórios com caminhos locais, artefatos e arquivos .env. A URL do repositório já consta nos oito manifestos.
4. Executar pnpm install --frozen-lockfile, pnpm test:all, pnpm alpha:check e conferir os pacotes gerados em .tessurix/packs.json. Reproduzir a instalação em diretórios limpos e nos ambientes de CI. Resolver falhas intermitentes antes de anunciar suporte. Atestar origem dos artefatos e registrar versão e hashes.
5. Com autorização, publicar os pacotes públicos @tessurix/runtime, @tessurix/compiler, @tessurix/server, @tessurix/ui, @tessurix/cli, @tessurix/react e @tessurix/icons na mesma versão. Publicar create-tessurix por último. Usar a tag alpha e conferir as tags resultantes. Não publicar a raiz. A versão de cada pacote publicada no npm é imutável.
6. Em uma pasta limpa, testar os comandos abaixo separadamente depois que a tag existir. O gerador cria o projeto e imprime os comandos de instalação. O gerenciador padrão do projeto continua sendo pnpm.

```sh
pnpm create tessurix@alpha meu-app
npm create tessurix@alpha outro-app
```

Enquanto não houver versão estável, a tag latest acompanha o alpha mais recente. Depois disso, deve apontar para a versão estável aprovada. Para executar a CLI do projeto use pnpm exec tessurix dev. O executável vem de @tessurix/cli. Não há necessidade de um pacote sem escopo chamado tessurix para o fluxo create.

Referências — [pnpm create](https://pnpm.io/cli/create), [npm init](https://docs.npmjs.com/cli/v11/commands/npm-init/), [pacotes públicos com escopo](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/).

## Ensaiar os comandos sem publicar

Após pnpm release:pack execute `node test-alpha-registry.mjs`. O teste serve o pacote create-tessurix pelo endereço de loopback e executa npm e pnpm em diretórios temporários. Confere a tag alpha, o download do arquivo, a configuração da Vercel e as versões exatas das cinco dependências geradas. O teste de instalação dos pacotes de dependência usa os tarballs locais em `pnpm test:release`. Após publicar, repita o fluxo em diretórios limpos usando o registro público.

## Beta

Validar dois projetos reais migrados, um editorial e um SaaS. Estabelecer metas de latência e peso de JavaScript, repetir medições sob carga e verificar sessões e privacidade, falhas de dependências, atualização com abas antigas, rollback e observabilidade. Homologar na Vercel com tráfego representativo. Verificar Safari e VoiceOver nativos e o NVDA em ambiente interativo. Documentar incompatibilidades de API e suporte. Os exemplos sintéticos da Fase 5 são uma etapa de preparação.
