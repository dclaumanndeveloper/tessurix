# Suporte e compatibilidade do Tessurix

## Prévia 0.5

A linha em validação usa Node.js 24 e pnpm 11.3.0. Durante a prévia, correções são preparadas para a versão alpha mais recente. Não há compromisso de suporte estendido, prazo de atendimento, retrocompatibilidade entre versões menores ou correção retroativa de versões anteriores. Atualize runtime, compilador, CLI, servidor e UI em conjunto.

As interfaces públicas são os exports dos pacotes, comandos documentados da CLI e convenções dos guias. O formato de .tessurix, manifests internos e protocolo entre versões do cliente e servidor podem mudar. Registre alterações incompatíveis no CHANGELOG, com procedimento de atualização e reversão. Antes de adotar uma versão, reproduza instalação em pasta limpa e valide em homologação com dados sintéticos.

## Incidentes e correções

Use o [canal privado do GitHub](https://github.com/dclaumanndeveloper/tessurix/security/advisories/new) para comunicar incidentes com a versão, ambiente, ID da requisição e impacto observado. Remova credenciais, dados pessoais, cookies e tokens. Consulte [SECURITY.md](SECURITY.md) antes de enviar um relatório.

Na triagem, registre responsável, componentes afetados, versões e mitigação. Priorize exposição de dados e comprometimento de identidade. Quando necessário, retire a versão afetada ou desative o recurso. Produza uma regressão isolada, valide a correção nas duas variantes de build e registre os resultados. Publique a orientação de atualização e o impacto após disponibilizar a correção. Revise dependências e avisos antes de cada release e acompanhe regressões na versão corrigida.

## Atualização para 0.6.0-alpha.2

Os seis pacotes passam a declarar a licença Apache-2.0. O projeto de exemplo mantém o gerenciador pnpm. O comando build:vercel gera .vercel/output a partir do projeto instalado. Projetos mais antigos podem comparar package.json, vercel.json e .gitignore com o modelo recém-gerado. O adaptador requer @vercel/functions no projeto. Use um domínio de teste, dados sintéticos e segredos separados para homologação.

## Atualização 0.4 para 0.5

1. Guarde o lockfile, os pacotes e o build atual. Atualize os cinco pacotes para a mesma versão e execute pnpm install.
2. Reserve /_tessurix/live e /_tessurix/ready. Revise os limites de 30 segundos e 1024 requisições simultâneas por processo, inclusive para streaming. Revise a configuração de logs.
3. Execute pnpm build e pnpm start. Verifique prontidão, primeira navegação, autenticação, formulários, ISR e a emissão do X-Request-Id em uma instância isolada.
4. Faça uma troca gradual de tráfego com a versão anterior disponível. Consulte FASE-4.md para drenagem e reversão. Em caso de incompatibilidade, restaure também os pacotes e lockfile anteriores.
