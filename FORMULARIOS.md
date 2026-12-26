# Formulários no navegador

Um formulário simples não precisa deste módulo: `Form` com `formAction` funciona até sem JavaScript e devolve os erros do servidor. Use `@tessurix/runtime/fields` quando os campos precisam responder enquanto o visitante digita, ou quando ele pode pôr e tirar linhas. O módulo não depende de nenhum pacote.

A verificação no navegador ajuda o visitante, mas não protege os dados. Confira tudo de novo no servidor, com o mesmo esquema.

## Campos e regras

```tsx
// src/pages/contato.client.tsx
import { h } from '@tessurix/runtime'
import { useForm } from '@tessurix/runtime/fields'

export default function Contato() {
  const { register, handleSubmit, error, state } = useForm({ defaultValues: { email: '', texto: '' } })
  const envia = handleSubmit(async (dados) => {
    await fetch('/api/contato', { method: 'POST', body: JSON.stringify(dados) })
  })
  return <form novalidate onSubmit={envia}>
    <input type="email" {...register('email', { required: 'Diga o e-mail' })} />
    <p>{error('email')}</p>
    <textarea {...register('texto', { minLength: { value: 10, message: 'Escreva um pouco mais' } })} />
    <p>{error('texto')}</p>
    <button disabled={state.bind(({ isSubmitting }) => isSubmitting)}>Enviar</button>
  </form>
}
```

| Regra | Aceita |
|---|---|
| `required` | O texto do erro, ou `true` |
| `min`, `max`, `minLength`, `maxLength`, `pattern` | O valor, ou `{ value, message }` |
| `validate` | Uma função, ou várias com nome. Ela devolve `true` ou o texto do erro, e pode ser assíncrona |
| `valueAsNumber`, `valueAsDate`, `setValueAs` | Como guardar o que foi digitado |
| `deps` | Outros campos para conferir junto |

`error(nome)`, `watch(nome)` e `state` são sinais: só o texto ligado a eles muda, e a página não é desenhada de novo. `state` tem `errors`, `isDirty`, `dirtyFields`, `touchedFields`, `isValid`, `isSubmitting` e `submitCount`.

`useForm` também devolve `setValue`, `getValues`, `setError`, `clearErrors`, `trigger`, `reset`, `resetField`, `setFocus` e `unregister`.

## Quando conferir

| `mode` | Primeira conferência |
|---|---|
| `onSubmit` | Ao enviar. É o padrão |
| `onBlur` | Ao sair do campo |
| `onChange` | A cada mudança |
| `onTouched` | Ao sair do campo e, depois, a cada mudança |
| `all` | Ao sair e a cada mudança |

Depois do envio vale `reValidateMode`, que é `onChange` se você não mudar.

## Zod, Valibot, Yup e outros

```ts
import { zodResolver } from '@tessurix/runtime/resolvers'

const form = useForm({ resolver: zodResolver(esquema), defaultValues: { email: '' } })
```

Há `zodResolver` para Zod 3 e 4, `yupResolver`, `valibotResolver`, `arktypeResolver`, `superstructResolver`, `joiResolver` e `standardSchemaResolver`, que serve para qualquer biblioteca com [Standard Schema](https://standardschema.dev). O esquema vem do seu projeto: o Tessurix não instala nenhuma delas.

## Linhas que o visitante põe e tira

```tsx
import { h, List } from '@tessurix/runtime'
import { useFieldArray, useForm } from '@tessurix/runtime/fields'

const form = useForm({ defaultValues: { itens: [{ nome: '' }] } })
const itens = useFieldArray({ control: form.control, name: 'itens' })

<List each={itens.fields} by={(item) => item.id}>
  {(item) => <li>
    <input {...itens.register(item, 'nome', { required: 'Dê um nome' })} />
    <span>{itens.error(item, 'nome')}</span>
  </li>}
</List>
<button type="button" onClick={() => itens.append({ nome: '' })}>Mais um</button>
```

`append`, `prepend`, `insert`, `remove`, `swap`, `move`, `update` e `replace` mudam as linhas. O que foi digitado, os erros e o cursor acompanham cada linha. Em sinais, uma lista dentro de uma linha não acompanha a linha que muda de lugar. Em React, acompanha.

## Em React

`@tessurix/react/fields` tem os nomes do React Hook Form 7: `useForm`, `Controller`, `useController`, `FormProvider`, `useFormContext`, `useFormState`, `useWatch`, `useFieldArray`, `Form`, `Watch`, `ErrorMessage` e `createFormControl`. O formulário do shadcn/ui funciona sem mudanças. Os resolvedores ficam em `@tessurix/react/resolvers`.

Diferenças do pacote original:

- `isValidating` só aparece quando a resposta demora, o que evita dois desenhos por tecla.
- `reset()` deixa `isDirty` em `false` também quando há campos sem valor inicial.
- Os valores são imutáveis: `getValues()` devolve um objeto novo depois de cada mudança. Use `setValue` em vez de escrever nele.

## Vindo do Next.js

`tessurix migrate-next` troca `react-hook-form`, `@hookform/resolvers` e `@hookform/error-message` por esses módulos. Os três pacotes continuam no projeto quando outra biblioteca precisa do React Hook Form, quando o resolvedor é de uma biblioteca sem equivalente, como Ajv ou Effect, ou com `import * as` e `require()`.
