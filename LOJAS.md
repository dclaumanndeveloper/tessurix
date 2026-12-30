# Lojas e dados

Redux Toolkit, `react-redux`, Jotai, Immer, superjson e lodash com código próprio, os mesmos nomes e os mesmos tipos. Só o que você importa vai para a página. `migrate-next` faz a troca.

Em um projeto novo, comece pelos [signals e pelas lojas](ESTADO.md) do Tessurix, que são menores. Estes módulos servem para quem já conhece os pacotes ou traz um projeto do Next.js.

```ts
import { configureStore, createSlice } from '@tessurix/runtime/small/redux-toolkit'
import { Provider, useSelector } from '@tessurix/react/small/react-redux'
import { debounce, groupBy } from '@tessurix/runtime/small/lodash'
```

## Os pacotes

Tamanho sem o React, comprimido com gzip:

| Pacote | Versões | No Tessurix | O que foi medido | Pacote | Tessurix |
|---|---|---|---|---|---|
| `@reduxjs/toolkit` | 2 | `runtime/small/redux-toolkit`, e `react/small/redux-toolkit` no lugar de `/react` | Loja, `createSlice`, `createAsyncThunk`, `createEntityAdapter` e `createSelector` | 13,9 KB | 12,7 KB |
| `react-redux` | 9 | `react/small/react-redux` | `Provider`, `useSelector` e `useDispatch` | 1,5 KB | 1,1 KB |
| | | | Com `connect` | 4,3 KB | 2,6 KB |
| `redux`, `redux-thunk` | 5 e 3 | `runtime/small/redux` | `createStore` | 0,9 KB | 1,3 KB |
| `reselect` | 5 | `runtime/small/reselect` | `createSelector` | 1,9 KB | 1,9 KB |
| `jotai` | 2 e 3 | `react/small/jotai` e `react/small/jotai-utils`. Sem React, `runtime/small/jotai` e `runtime/small/jotai-utils` | Átomos e hooks | 3,5 KB | 2,8 KB |
| `immer` | 9 a 11 | `runtime/small/immer` | `produce` | 4,9 KB | 3,7 KB |
| `use-immer` | 0 | `react/small/use-immer` | | | |
| `superjson` | 2 | `runtime/small/superjson` | Tudo | 5,3 KB | 3,7 KB |
| `lodash`, `lodash-es`, `lodash.debounce` e os outros com uma função | 4 | `runtime/small/lodash` | Cinco funções | 9,7 KB | 4,4 KB |
| | | | Tudo | 26,8 KB | 16,9 KB |

`redux` sozinho fica maior porque os erros têm o texto inteiro também em produção. O original mostra só um número e um link.

`zustand/middleware/immer` também existe, em `runtime/small/zustand-immer`, para as [lojas](ESTADO.md).

## lodash

`import _ from 'lodash'` leva o pacote inteiro para a página, porque todas as funções ficam em um objeto só. Aqui cada função é um nome do módulo, e a página recebe só as que usa, mesmo com `_.debounce`:

```ts
import * as _ from '@tessurix/runtime/small/lodash'
```

## Em um projeto do Next.js

`migrate-next` troca os imports e tira os pacotes do `package.json`, com os seus `@types`. `import _ from 'lodash'` vira `import * as _`. O pacote fica quando:

- o projeto usa um nome que não está aqui, `require()` ou uma versão mais antiga do que as da tabela;
- o projeto usa **RTK Query** (`@reduxjs/toolkit/query`), que ainda não tem código próprio;
- o projeto usa `_(lista)`, `_.chain`, `_.mixin` ou `lodash/fp`;
- outro pacote do projeto precisa dele, como `jotai-tanstack-query` ou `redux-persist`.

`@reduxjs/toolkit`, `redux`, `redux-thunk`, `reselect`, `react-redux`, `immer` e `use-immer` são trocados juntos ou ficam todos.

## O que muda

Cada módulo foi comparado com o original em milhares de sequências sorteadas de chamadas, e os de React, em telas sorteadas, no servidor e no navegador. As respostas são iguais, menos nestes casos:

- Em produção, os erros de Redux, Redux Toolkit e Immer têm o texto inteiro, e não só um número.
- Jotai não mostra avisos de desenvolvimento e não tem `INTERNAL_overrideCreateStore`, `jotai/vanilla/internals` nem os plugins de Babel. `atomFamily` e `loadable`, que saíram na versão 3, continuam aqui.
- Immer não tem `enableES5` nem `setUseProxies`, da versão 9.
- lodash: mudar um objeto congelado dá erro, como em `lodash-es`. Em `lodash`, a mudança se perde sem aviso.
