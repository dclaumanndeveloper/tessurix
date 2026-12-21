**Plano histórico anterior ao Tessurix UI. Consulte a seção Tessurix UI do README para a cobertura atual.**

# Tessurix UI — plano de implementação

Hoje a biblioteca em src/ui.tsx exporta Button, Card e Badge. O runtime oferece sinais, montagem, descarte e listas com chave e virtualização. A página de contador já demonstra a composição. As etapas abaixo são propostas, ainda não implementadas.

## 1. Contrato comum entre navegador, SSR e hidratação

- Centralizar a lista de propriedades HTML permitidas. Cobrir id, for, aria-*, data-*, tabindex, value, checked, required, readonly e atributos booleanos. Manter as restrições de URLs e eventos.
- Tipar eventos de input, change, foco, teclado e ponteiro. Garantir descarte dos listeners na desmontagem e evitar duplicação após hidratação.
- Permitir referência ao elemento, identificadores estáveis entre servidor e cliente e restauração de foco. Preservar edições feitas antes da hidratação.
- Definir tokens de cor, foco, espaçamento, raio e tipografia com variáveis CSS. Documentar variantes, alto contraste e movimento reduzido.

## 2. Primeira entrega utilizável

Criar uma tela de cadastro com Label, Input, Textarea, Checkbox, Select nativo, Field, Button e Alert. Usar mensagens de erro associadas ao campo, ações no servidor com validação e estados de envio, sucesso e falha. Demonstrar também campos controlados e não controlados.

Critério de aceite — preencher sem mouse, submeter com erro, localizar e corrigir o campo, navegar para outra rota e voltar sem perder o foco esperado nem duplicar o envio. Testar com JS desabilitado onde houver envio HTML nativo.

## 3. Interações e dados

- Dialog e AlertDialog com foco inicial, contenção, Escape, retorno ao acionador e fundo inerte. Priorizar o elemento dialog nativo.
- Popover, DropdownMenu, Tabs e Accordion com navegação de teclado e estados acessíveis. Combobox exige testes específicos de composição de texto.
- Table, Pagination e DataTable com ordenação, filtros, seleção e paginação no servidor. Virtualização opcional para listas longas, com preservação de foco e alternativa paginada.
- Toast, Skeleton, Progress, Tooltip e estados vazios.

## 4. Distribuição

- Catálogo com exemplos interativos, API, dependências e snippets TSX.
- CLI de instalação via pnpm que copie arquivos editáveis, resolva dependências, mostre diferenças antes de sobrescrever e permita atualização seletiva.
- Testes por componente em Chromium, Firefox e WebKit, auditoria automática e checagem manual com leitor de tela. Medir JS e CSS por componente em produção.

## Outras prioridades para produção

Validar uma implantação permanente com Redis externo, sessões e SSO. Cobrir recuperação de conta e MFA, papéis e revogação. Implementar limites de erro por rota, observabilidade e rollback. Validar a equivalência dos builds Rust e esbuild e publicar uma política de versões e migrações.

