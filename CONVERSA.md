# Conversa com IA

`@tessurix/runtime/chat` liga uma tela a um modelo: a resposta aparece enquanto chega, com ferramentas, dados e anexos. São duas partes, e cada uma funciona sem a outra:

- `useChat`, `useCompletion` e `useObject`, no navegador, com sinais.
- `chatResponse`, na rota do servidor.

O modelo é o que você escolher. Nenhum pacote entra no projeto.

## A rota

```ts
// src/pages/api/chat.server.ts
import { chatResponse, type UIMessage } from '@tessurix/runtime/chat'

export const POST = async (request: Request) => {
  const { messages } = (await request.json()) as { messages: UIMessage[] }
  return chatResponse(
    async (chat) => {
      for await (const piece of modelo(messages, { signal: chat.signal })) chat.text(piece)
    },
    { messages, onFinish: ({ messages }) => salva(messages) },
  )
}
```

`modelo` e `salva` são do seu projeto. `chat.signal` para o modelo quando a pessoa aperta parar ou sai da página. `onFinish` recebe a conversa inteira também nesses casos.

| Em `chat` | O que faz |
| --- | --- |
| `text(pedaço)` e `reasoning(pedaço)` | Somam ao texto e ao raciocínio |
| `tool(nome, entrada, função)` | Mostra a ferramenta, roda a função e devolve o resultado |
| `data(nome, valor, { id, transient })` | Manda dados seus. O mesmo `id` troca o anterior. `transient` só chega em `onData` |
| `metadata({ … })` | Junta aos metadados da mensagem |
| `merge(fluxo)` | Repassa outro fluxo, de textos ou de pedaços do protocolo |

Um erro mostra só o texto de `onError`. O erro em si fica no servidor.

## A tela

```tsx
// src/pages/conversa.client.tsx
import { h, List } from '@tessurix/runtime'
import { useChat } from '@tessurix/runtime/chat'

export default function Conversa() {
  const chat = useChat({ api: '/api/chat' })
  return (
    <section>
      <ol>
        <List each={chat.rows} by={(row) => row.id}>
          {(row) => <li class={row.role}>{row.text}</li>}
        </List>
      </ol>
      <form onSubmit={chat.submit}>
        <input value={chat.input} onInput={(event) => chat.input.set((event.target as HTMLInputElement).value)} />
        <button disabled={chat.busy}>Enviar</button>
      </form>
    </section>
  )
}
```

`chat.rows` mantém o elemento de cada mensagem: a cada pedaço, só o texto novo muda. Use `row.parts` em outra `List` para mostrar ferramentas, arquivos e dados. `chat.messages` tem as mensagens como dados.

Também em `chat`: `status`, `error`, `stop()`, `regenerate()`, `sendMessage({ text, files })`, `setMessages()`, `addToolOutput()` e `addToolApprovalResponse()`.

- **Ferramenta no navegador**: responda em `onToolCall` com `addToolOutput`. Com `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls`, a conversa segue sozinha.
- **Fila**: com `queue: true`, o que a pessoa manda durante uma resposta espera a vez. Veja em `chat.queued`.
- **Conversa que continua entre páginas**: crie `new Chat({ … })` fora do componente e passe em `useChat({ chat })`.
- **Resposta interrompida**: `resume: true` procura em `GET /api/chat/<id>/stream` uma resposta que ainda está em andamento. Guardar o fluxo no servidor é com o seu projeto.

## Um texto ou um objeto

```ts
const resumo = useCompletion({ api: '/api/resumo' }) // resumo.complete('…'), resumo.completion
const receita = useObject({ api: '/api/receita', schema }) // receita.submit({ … }), receita.object
```

`useCompletion` lê a mesma `chatResponse`, ou texto puro com `streamProtocol: 'text'`. `useObject` lê um JSON que chega aos poucos e mostra o que já veio. `schema` é qualquer um no formato Standard Schema, como o Zod.

## Com o AI SDK

O protocolo é o mesmo. A rota pode usar `streamText` com `toUIMessageStreamResponse()`, e a tela pode ser esta.

Em componentes React, `@tessurix/react/chat` tem os nomes de `@ai-sdk/react`, das versões 2 a 4. `migrate-next` faz a troca. O pacote `ai` continua nas rotas, porque é ele que fala com os modelos. Se o projeto só o usa na tela, ele também sai.

`experimental_useRealtime` e `MCPAppRenderer` não têm equivalente: um projeto com eles mantém `@ai-sdk/react`.
