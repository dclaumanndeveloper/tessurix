# Suporte e compatibilidade do Tessurix

## Versões

O Tessurix segue o versionamento semântico, com regras próprias enquanto estiver antes da 1.0:

| Linha | O que pode mudar |
|---|---|
| `0.x.0-alpha.N` | Qualquer interface, sempre registrada no [CHANGELOG](CHANGELOG.md) |
| `0.x.0-beta.N` | Mudança incompatível somente para corrigir um defeito ou uma falha de segurança |
| `0.x.Y` | Correções. Mudança incompatível só ao trocar o `x` |
| `1.0.0` em diante | Mudança incompatível só em versão principal |

A linha atual é alpha. Todos os pacotes `@tessurix/*` e o `create-tessurix` saem com o mesmo número e devem ser atualizados juntos.

São públicos os exports dos pacotes, os comandos documentados da CLI e as convenções dos guias. O formato de `.tessurix`, os manifests e o protocolo entre navegador e servidor são internos e podem mudar em qualquer versão.

## Depreciação

A partir da beta, uma interface pública só é removida depois de aparecer como depreciada no CHANGELOG, com a alternativa, em pelo menos uma versão menor anterior. Correções de segurança podem encurtar esse prazo. No alpha, a remoção pode ser direta, com o procedimento de atualização no CHANGELOG.

## Correções

Somente a versão mais recente recebe correções. Não há prazo de atendimento nem suporte estendido.

## Ambientes

| Ambiente | Situação |
|---|---|
| Node 24 | Bateria completa em Linux e Windows |
| Node 22.18 ou mais novo e Node 26 | Aplicativo instalado, em Linux |
| Node 20, 23 e 25 | Sem suporte |
| Vercel | Funções em Node 24 |
| Chromium, Firefox e WebKit | Testes automáticos |
| Safari nativo (macOS) | Testes automáticos via SafariDriver no CI (VoiceOver requer verificação manual) |

Uma versão do Node deixa de ser aceita na primeira versão menor do Tessurix após o fim do suporte dela. Use pnpm 11.3.0.

## Requisitos para a beta

- guia de migração validado por pessoas de fora do projeto;
- ao menos um site e um SaaS reais em uso;
- Safari e VoiceOver verificados;
- nenhuma falha de segurança conhecida em aberto.

Antes de adotar uma versão, instale em pasta limpa e valide em homologação com dados sintéticos.

## Incidentes e correções

Use o [canal privado do GitHub](https://github.com/dclaumanndeveloper/tessurix/security/advisories/new) para comunicar incidentes com a versão, ambiente, ID da requisição e impacto observado. Remova credenciais, dados pessoais, cookies e tokens. Consulte [SECURITY.md](SECURITY.md) antes de enviar um relatório.

Na triagem, registre responsável, componentes afetados, versões e mitigação. Priorize exposição de dados e comprometimento de identidade. Quando necessário, retire a versão afetada ou desative o recurso. Produza uma regressão isolada, valide a correção nas duas variantes de build e registre os resultados. Publique a orientação de atualização e o impacto após disponibilizar a correção. Revise dependências e avisos antes de cada release e acompanhe regressões na versão corrigida.

## Atualização para 0.6.0-alpha.2

Os seis pacotes passam a declarar a licença Apache-2.0. O projeto de exemplo mantém o gerenciador pnpm. O comando build:vercel gera .vercel/output a partir do projeto instalado. Projetos mais antigos podem comparar package.json, vercel.json e .gitignore com o modelo recém-gerado. O adaptador requer @vercel/functions no projeto até a 0.6.0-alpha.5. Use um domínio de teste, dados sintéticos e segredos separados para homologação.

## Atualização 0.4 para 0.5

1. Guarde o lockfile, os pacotes e o build atual. Atualize os cinco pacotes para a mesma versão e execute pnpm install.
2. Reserve /_tessurix/live e /_tessurix/ready. Revise os limites de 30 segundos e 1024 requisições simultâneas por processo, inclusive para streaming. Revise a configuração de logs.
3. Execute pnpm build e pnpm start. Verifique prontidão, primeira navegação, autenticação, formulários, ISR e a emissão do X-Request-Id em uma instância isolada.
4. Faça uma troca gradual de tráfego com a versão anterior disponível. Consulte FASE-4.md para drenagem e reversão. Em caso de incompatibilidade, restaure também os pacotes e lockfile anteriores.
