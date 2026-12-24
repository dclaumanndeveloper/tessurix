# Tessurix 0.2.0-alpha.1

## Experimentar a distribuição local

Use Node 24 e pnpm 11.3.0. Na raiz do código-fonte, Rust também é necessário para produzir os pacotes. Execute apenas o primeiro bloco na raiz.

~~~sh
pnpm install --frozen-lockfile
pnpm release:pack
pnpm create:local meu-app
~~~

Os pacotes ficam em diretórios isolados sob .tessurix, identificados por [.tessurix/packs.json](.tessurix/packs.json). A criação local copia os cinco pacotes de execução e desenvolvimento para vendor no aplicativo e instala com pnpm. O projeto pode sair da pasta do repositório levando vendor e o lockfile. Para desenvolver e iniciar a versão compilada, execute os comandos no aplicativo.

~~~sh
cd meu-app
pnpm dev
~~~

Depois de encerrar o servidor de desenvolvimento, compile e inicie o aplicativo.

~~~sh
pnpm build
pnpm start
~~~

Para atualizar um projeto local, gere os pacotes novamente na raiz e execute `pnpm create:local meu-app --update`. A atualização altera as referências de dependências e executa pnpm install. Não substitui o código da aplicação. O script de atualização por registro requer que os pacotes estejam disponíveis no registro configurado. Não houve publicação pública.

## Contratos

| Pacote | Uso |
| --- | --- |
| create-tessurix | Cria o esqueleto TSX, folhas do Tailwind, configuração e scripts |
| @tessurix/runtime | Renderização, sinais e assinaturas |
| @tessurix/ui | Catálogo, CLI tessurix-ui e imports por componente como @tessurix/ui/button |
| @tessurix/compiler | Pipeline portátil de compilação e fontes do compilador Rust |
| @tessurix/server | Servidor HTTP, SSR, roteador, ações, autenticação e armazenamento |
| @tessurix/cli | Comandos dev, build, start e rollback |

A CLI monta uma versão isolada a partir dos pacotes presentes em node_modules. Mantenha os pacotes na mesma versão. A aplicação padrão não requer arquivos da demonstração. Os pacotes são gerados com lista explícita de entradas e licença Apache-2.0 a partir de 0.6.0-alpha.2. O pacote raiz é privado e continua hospedando as demonstrações e os benchmarks.

## Atualização e recuperação

O servidor de desenvolvimento observa src. Após a compilação e inicialização de um novo processo, passa a enviar requisições a ele. O navegador consulta a versão periodicamente. Mudanças de CSS substituem a folha de estilo preservando estado. Mudanças de TSX retomam a navegação no mesmo documento e remontam a página. A [Fase 6](FASE-6.md) descreve quais sinais locais são restaurados e quando voltam ao valor inicial. O modo dev usa o compilador portátil esbuild e executa verificação TypeScript. A compilação local do repositório usa Rust. Não há recarga granular de cada componente.

No aplicativo gerado, cada build usa um diretório novo em .tessurix-releases. O manifesto current.json é substituído por renomeação após o build. Para voltar à versão anterior, execute `pnpm rollback` e reinicie o servidor. Os módulos JS de página e os blocos de código separados possuem nomes pelo conteúdo. O servidor local conserva acesso aos módulos da versão imediatamente anterior. O CSS e o carregador de navegação mantêm URLs estáveis. Builds antigos ficam no disco. A retenção de versões na Vercel depende do ambiente de hospedagem.

## Validação

- `pnpm test:all` executa os testes de compilação, arquitetura, servidor, autenticação, ISR, Redis, interface, CLI, navegador, leitores disponíveis, pacotes e adaptador local da Vercel. Consulte [test-results.json](test-results.json). O script registra plataformas indisponíveis separadamente.
- `pnpm test:architecture` verifica o hash dos módulos, as referências a blocos separados, o limite de 8 KiB gzip para o contador e a ausência de referências específicas da demonstração em módulos selecionados.
- `pnpm test:release` instala pacotes em uma aplicação temporária. Requer uma execução prévia de `pnpm release:pack`. Verifica build inválido, publicação local, recuperação, CSS, TSX e atualização de dependências.
- O fluxo [release.yml](.github/workflows/release.yml) prepara verificações em Windows e Linux. Tags v seguidas da versão exata produzem artefatos privados. A publicação em registro e o deploy são etapas separadas.


## Evidência desta versão

O build da home passou de 337.415 para 4.467 bytes de JavaScript e de 111.975 para 2.219 bytes em gzip. A medição é do módulo de entrada local do contador. Não inclui CSS, navegação e HTML.

Na segunda execução em lote no Windows, 17 etapas passaram, o NVDA falhou e o Safari foi marcado como indisponível. Após ajustar o título inicial e o foco da janela, a execução isolada de node test-nvda.mjs passou nos 62 passos. O relatório conserva a execução em lote e a repetição em isolatedRerun. As 45 varreduras do axe registraram zero violações. O ZIP foi extraído em diretório temporário e compilado após instalação offline com lockfile congelado e cache local preenchido.

Os testes locais incluem o adaptador Vercel. Não foi realizado deploy. O workflow remoto, Linux, Safari e VoiceOver ainda precisam de validação nos respectivos ambientes.
