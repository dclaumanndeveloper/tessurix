# Login

`@tessurix/runtime/auth` faz o papel do NextAuth (Auth.js) no Tessurix: entrar com Google, GitHub, Microsoft e outros provedores, com senha, com passkey ou com um link por e-mail. Não instala nenhum pacote.

É um módulo diferente das contas internas de `createApp` (`/login`, `/conta` e `TESSURIX_SSO`), que servem a equipes com usuários cadastrados pelo operador. Use este quando o público cria a própria conta.

## Começar

1. Crie o segredo e guarde em `.env.local`:

   ```bash
   echo "AUTH_SECRET=$(openssl rand -base64 32)" >> .env.local
   ```

2. Crie `src/auth.server.ts`:

   ```ts
   import { createAuth, github, google } from '@tessurix/runtime/auth'

   export const { handlers, auth, signIn, signOut, updateSession } = createAuth({
     providers: [google(), github()],
   })
   ```

3. Crie `src/pages/api/auth/[...rota].server.ts`:

   ```ts
   import { handlers } from '../../../auth.server.js'

   export const { GET, POST } = handlers
   ```

4. Registre no provedor o endereço de retorno e copie o id e o segredo para `.env.local`:

   | Provedor | Função | Variáveis | Endereço de retorno |
   |---|---|---|---|
   | Google | `google()` | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | `/api/auth/callback/google` |
   | GitHub e GitHub Enterprise | `github()` | `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | `/api/auth/callback/github` |
   | Microsoft | `microsoft({ tenant })` | `AUTH_MICROSOFT_ENTRA_ID_ID`, `AUTH_MICROSOFT_ENTRA_ID_SECRET` | `/api/auth/callback/microsoft-entra-id` |
   | GitLab | `gitlab()` | `AUTH_GITLAB_ID`, `AUTH_GITLAB_SECRET` | `/api/auth/callback/gitlab` |
   | Discord | `discord()` | `AUTH_DISCORD_ID`, `AUTH_DISCORD_SECRET` | `/api/auth/callback/discord` |
   | Apple | `apple()` | [Abaixo](#apple) | `/api/auth/callback/apple` |
   | Outro com OpenID Connect | `oidc({ id, name, issuer })` | `AUTH_<ID>_ID`, `AUTH_<ID>_SECRET` | `/api/auth/callback/<id>` |
   | Outro com OAuth 2 | `oauth({ id, name, authorization, token, userinfo, profile })` | As mesmas | O mesmo |

   Em desenvolvimento o endereço começa com `http://localhost:4173`, ou a porta que você usa. Com `basePath`, ele vem antes de `/api/auth`. Em produção, defina `TESSURIX_ORIGIN` com o endereço público, como `https://site.example`.

   Há mais de 80 provedores prontos, com os mesmos ids do Auth.js: [lista](#provedores-prontos).

Abra `/api/auth/signin`: a página de entrada já funciona, também sem JavaScript.

## Provedores prontos

Cada um é uma função de `@tessurix/runtime/auth`, sem parâmetros obrigatórios. As variáveis seguem o id: `AUTH_SPOTIFY_ID` e `AUTH_SPOTIFY_SECRET`. No id, um traço vira `_` na variável: `click-up` usa `AUTH_CLICK_UP_ID`.

- **Públicos:** `apple`, `atlassian`, `bankidNo`, `bitbucket`, `box`, `clickup`, `coinbase`, `concept2`, `discord`, `dribbble`, `dropbox`, `eventbrite`, `eveonline`, `facebook`, `faceit`, `figma`, `fortyTwo`, `foursquare`, `freshbooks`, `github`, `gitlab`, `google`, `hubspot`, `huggingface`, `kakao`, `line`, `linkedin`, `mailchimp`, `mailru`, `medium`, `microsoft`, `naver`, `netlify`, `notion`, `osu`, `patreon`, `pinterest`, `pipedrive`, `reddit`, `roblox`, `salesforce`, `simplelogin`, `slack`, `spotify`, `strava`, `threads`, `tiktok`, `todoist`, `trakt`, `twitch`, `twitter`, `vipps`, `vk`, `webex`, `wechat`, `wikimedia`, `wordpress`, `workos`, `yandex`, `zoho`, `zoom`.
- **Com o endereço da sua conta**, em `issuer` ou `AUTH_<ID>_ISSUER`: `asgardeo`, `auth0`, `authentik`, `azureAdB2C`, `battlenet`, `beyondidentity`, `boxyhqSaml`, `cognito`, `descope`, `duendeIdentityServer`, `frontegg`, `fusionauth`, `identityServer4`, `keycloak`, `kinde`, `logto`, `mastodon`, `mattermost`, `nextcloud`, `okta`, `onelogin`, `oryHydra`, `pingId`, `unitedEffects`, `zitadel`.

Os testes usam um provedor simulado: Google, Apple, LinkedIn, LINE, TikTok, WeChat, Nextcloud e os casos gerais. Os outros foram escritos com os endereços do Auth.js e ainda não foram usados com uma conta real. Teste o seu antes de publicar.

Para dois do mesmo tipo, dê outro id a um deles: `{ ...okta(), id: 'okta-filial', name: 'Filial' }`.

### Apple

A Apple pede um segredo que vence. O Tessurix o assina a cada entrada, com a chave que você baixa no site dela:

```bash
AUTH_APPLE_ID=com.exemplo.site
AUTH_APPLE_TEAM_ID=ABCDE12345
AUTH_APPLE_KEY_ID=FGHIJ67890
AUTH_APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n…\n-----END PRIVATE KEY-----"
```

Se você já gera o segredo, use `AUTH_APPLE_SECRET` no lugar dos três últimos. A Apple só aceita endereços de retorno com HTTPS e um domínio, e envia o nome apenas na primeira vez que a pessoa entra. O nome vem do navegador, sem assinatura: não o use para decidir permissões.

## Quem está na página

`auth()` devolve a sessão ou `null` em páginas, layouts, handlers, ações e no middleware. Cada requisição lê a sessão uma vez:

```tsx
import { h, unauthorized } from '@tessurix/runtime'
import { auth } from '../auth.server.js'

export default async function Conta() {
  const session = await auth()
  if (!session) unauthorized()
  return <main><h1>Olá, {session.user.name}</h1></main>
}
```

Para proteger um conjunto de páginas, use `src/pages/_middleware.server.ts`. Confira também a permissão onde os dados são lidos:

```ts
import type { MiddlewareContext } from '@tessurix/runtime'
import { auth } from '../auth.server.js'

export const matcher = ['/painel/:path*']
export default async function middleware(_: Request, { path, redirect }: MiddlewareContext) {
  if (!(await auth())) return redirect('/api/auth/signin?callbackUrl=' + encodeURIComponent(path))
}
```

Uma página que lê a sessão é feita a cada requisição. Com `cacheComponents`, coloque essa parte em `Defer`.

## Entrar e sair

Em um formulário, com ou sem JavaScript:

```tsx
export const actions = {
  google: defineAction({ authorize: () => true, parse: () => null, run: () => signIn('google', {}, { redirectTo: '/painel' }) }),
  sair: defineAction({ authorize: () => true, parse: () => null, run: () => signOut() }),
}
```

`signIn` e `signOut` sempre terminam em um redirecionamento, ou em um `AuthError`. Não os coloque dentro de um `try` que engole todos os erros:

```tsx
async run(form, { invalid }) {
  try {
    await signIn('credentials', form, { redirectTo: '/painel' })
  } catch (error) {
    if (error instanceof AuthError) invalid({ senha: error.message })
    throw error
  }
}
```

No navegador, `@tessurix/runtime/session` traz `useSession`, `signIn`, `signOut` e `updateSession`. O estado é um sinal:

```tsx
import { useSession } from '@tessurix/runtime/session'

export default function Nome() {
  const sessao = useSession()
  return <p>{sessao.bind((s) => s.data?.user.name ?? 'Visitante')}</p>
}
```

Em React, os mesmos nomes vêm de `@tessurix/react/session`:

```tsx
import { SessionProvider, signIn, signOut, useSession } from '@tessurix/react/session'

function Menu() {
  const { data, status, update } = useSession()
  if (status === 'loading') return null
  return data ? <button onClick={() => signOut()}>Sair, {data.user.name}</button> : <button onClick={() => signIn('google')}>Entrar</button>
}
export default ({ session }) => <SessionProvider session={session}><Menu /></SessionProvider>
```

- Todas as ilhas da página usam a mesma sessão. Ela é lida de novo quando a pessoa volta para a aba.
- Passe a resposta de `auth()` em `session` para o primeiro HTML já ter o nome. Sem isso, o estado começa como `loading`.
- `signIn('credentials', { email, senha, redirect: false })` devolve `{ ok, error, code }` em vez de abrir a próxima página.
- `getSession()` pergunta a sessão ao servidor na hora, e `getProviders()` lista as formas de entrar do site, com `id`, `name`, `type`, `signinUrl` e `callbackUrl`.
- Se `createAuth` usa outro `path`, informe-o em `SessionProvider` ou em `startSession({ path })`.

## Senha

```ts
credentials({
  fields: { email: { label: 'E-mail', type: 'email' }, senha: { label: 'Senha', type: 'password' } },
  async authorize({ email, senha }) {
    const conta = await buscarConta(email)
    return conta && (await conferirSenha(senha, conta.hash)) ? { id: conta.id, name: conta.nome, email } : null
  },
})
```

Guarde senhas com `scrypt`, `argon2` ou `bcrypt`, nunca em texto. Depois de dez erros em um minuto com os mesmos dados e o mesmo endereço, a resposta passa a ser `TooManyAttempts`. A contagem fica na memória de cada processo: com vários servidores, ou na Vercel, acrescente um limite no seu banco ou no firewall. Para uma mensagem sua, use `throw new AuthError('CredentialsSignin', 'bloqueado')`: o segundo texto chega em `code`.

## Banco de dados

Sem banco, a sessão inteira fica em um cookie cifrado, e o id da pessoa é `provedor:conta`. Com `adapter`, usuários e contas são guardados, e a sessão pode ser encerrada na hora.

```ts
export const { handlers, auth } = createAuth({ adapter, providers: [google(), emailLink({ send })] })
```

O adaptador tem os mesmos métodos do Auth.js: `createUser`, `getUserByEmail`, `getUserByAccount`, `updateUser`, `linkAccount`, `createSession`, `getSessionAndUser`, `updateSession`, `deleteSession`, `createVerificationToken` e `useVerificationToken`. O pacote `@auth/unstorage-adapter` foi testado com o link por e-mail. Os outros adaptadores do Auth.js seguem o mesmo contrato, mas ainda não foram testados aqui.

- O banco recebe um resumo do código da sessão e do link. Quem lê o banco não consegue entrar com ele.
- `session.strategy: 'jwt'` mantém a sessão no cookie mesmo com `adapter`.
- `useVerificationToken` precisa ler e apagar em uma só operação, para o link funcionar uma vez.

### Mesmo e-mail em dois provedores

Quem já tem conta e chega por outro provedor com o mesmo e-mail recebe `AccountNotLinked`. Se a pessoa já entrou, o novo provedor é ligado à conta dela. `google({ linkByVerifiedEmail: true })` liga sozinho, mas só quando o provedor e o seu banco confirmaram o e-mail. O e-mail da Microsoft nunca conta como confirmado, porque o administrador de cada empresa escreve o que quiser nele.

### Link por e-mail

```ts
emailLink({
  async send({ to, url, expires }) {
    await meuServicoDeEmail.enviar({ para: to, assunto: 'Seu acesso', texto: 'Abra ' + url })
  },
})
```

Com um destes serviços, `send` já está pronto: `resend`, `sendgrid`, `postmark`, `mailgun`, `forwardemail` e `loops`. A chave vem de `AUTH_<SERVIÇO>_KEY`:

```ts
providers: [resend({ from: 'Loja <ola@loja.example>' })]
```

`message: ({ url, host }) => ({ subject, text, html })` troca a mensagem. Em `loops`, a mensagem é escrita no serviço, com a variável `url`: `loops({ transactionalId })`.

O link abre uma página com um botão, e só o botão o usa. Assim, os filtros de e-mail que abrem links não o gastam. Ele vale por uma hora: `maxAge` muda esse tempo.

## Passkeys

A pessoa entra com o dedo, o rosto ou o PIN do aparelho. Precisa de HTTPS, ou de `localhost`, e de um `adapter` com os métodos do Auth.js para isso: `getAuthenticator`, `createAuthenticator`, `listAuthenticatorsByUserId` e `updateAuthenticatorCounter`.

```ts
export const { handlers, auth } = createAuth({ adapter, providers: [passkey(), google()] })
```

```tsx
import { createPasskey, signInWithPasskey } from '@tessurix/react/session'

<button onClick={() => signInWithPasskey({ redirectTo: '/painel' })}>Entrar com passkey</button>
<button onClick={() => createPasskey()}>Criar uma passkey</button>
```

- `createPasskey()` acrescenta uma passkey à conta de quem já entrou. Com `{ email, name }`, cria uma conta nova. Se o e-mail já tem conta, a resposta é `AccountNotLinked`: a pessoa entra primeiro do jeito que já usa. O e-mail de uma conta nova não foi confirmado.
- As duas devolvem `{ ok, error }` com `redirect: false`. `PasskeyError` também aparece quando a pessoa desiste.
- `signInWithPasskey({ autofill: true })` sugere as passkeys em um campo com `autocomplete="username webauthn"`. Passe `signal` para cancelar a espera.
- Uma passkey vale para o domínio em que foi criada. Os mesmos nomes estão em `@tessurix/runtime/session`.
- Cada pedido vale uma vez, por cinco minutos. São conferidos o site, o domínio, a assinatura, a presença da pessoa e o contador.

## Dados a mais na sessão

```ts
declare module '@tessurix/runtime/auth' {
  interface AuthUser { papel?: string }
}

createAuth({
  providers,
  callbacks: {
    signIn: ({ user }) => user.email?.endsWith('@empresa.example') ?? false,
    jwt({ token, user, trigger, session }) {
      if (user) token.papel = 'leitor'
      return token
    },
    session({ session, token }) {
      session.user.papel = token?.papel as string
      return session
    },
  },
})
```

- `signIn` recusa com `false`, ou manda para um caminho.
- `jwt` roda na entrada, em `updateSession(dados)` e nas renovações. `null` encerra a sessão. O que chega em `session` com `trigger: 'update'` foi escrito pelo navegador: confira antes de aceitar.
- `session` escolhe o que `auth()` e `useSession()` recebem. Tudo o que ela devolve chega ao navegador. Com banco, ela recebe `user` em vez de `token`.
- `account`, em `jwt`, tem `access_token`, `refresh_token` e `expires_at`, para chamar a API do provedor.
- `events` avisa `signIn`, `signOut`, `createUser` e `linkAccount`.

Um dado que existe em toda sessão, mas não em todo usuário, vai em `interface SessionUser { papel: string }`. Dados fora de `user` vão em `interface Session`.

## Proteger várias páginas de uma vez

```ts
// src/auth.server.ts
export const { handlers, auth, signIn, signOut, middleware } = createAuth({
  providers,
  pages: { signIn: '/entrar' },
  callbacks: {
    authorized: ({ auth, request }) => !request.address.pathname.startsWith('/painel') || !!auth,
  },
})
```

```ts
// src/pages/_middleware.server.ts
export { middleware as default } from '../auth.server.js'
export const matcher = ['/((?!api|_tessurix).*)']
```

`false` leva para a página de entrada e, depois do login, de volta ao endereço pedido. `true` deixa seguir. Uma `Response` é enviada como está. A página de entrada e as rotas de login nunca são bloqueadas. Confira também na página e nas ações: o `matcher` pode deixar um endereço de fora.

Para juntar com outras regras, use `middleware()` de `@tessurix/runtime/server` e `await auth()` dentro dele.

## Páginas suas

`pages: { signIn: '/entrar', error: '/erro', verifyRequest: '/confira', newUser: '/bem-vinda' }`. A página de entrada recebe `?error=`, `?code=` e `?callbackUrl=`. O formulário dela envia para `/api/auth/signin/<provedor>` ou usa uma ação com `signIn`. Com `i18n`, escreva os endereços sem o idioma: cada página abre no idioma do visitante.

## Segurança

- State, PKCE e nonce em todas as entradas, em um cookie cifrado de dez minutos. A assinatura do ID token é conferida com as chaves do provedor, e também emissor, público e validade.
- `POST` só é aceito com um `Origin` do próprio site. O endereço final é sempre um caminho da aplicação.
- Cookies com `HttpOnly`, `SameSite=Lax` e, em HTTPS, `Secure` e `__Host-`. O código da sessão muda a cada entrada.
- Para trocar o segredo sem encerrar sessões, use `secret: [novo, antigo]`. O primeiro escreve e os outros só leem. Links de e-mail já enviados deixam de valer.
- `session: { maxAge, updateAge }` em segundos. O padrão é 30 dias, renovados uma vez por dia.
- Na estratégia `jwt`, um cookie copiado vale até vencer, mesmo depois de sair. Use `adapter` quando precisar encerrar na hora.

## Diferenças do Auth.js

| Auth.js | Tessurix |
|---|---|
| `NextAuth({ ... })` | `createAuth({ ... })` |
| `app/api/auth/[...nextauth]/route.ts` | `src/pages/api/auth/[...rota].server.ts` |
| `auth()` | `auth()` |
| `export { auth as middleware }` | `export { middleware as default }` |
| `callbacks.authorized` | O mesmo nome, com `request.address` no lugar de `request.nextUrl` |
| `auth((request) => …)` | `middleware()` ou `handler()`, com `await auth()` dentro |
| `getServerSession(authOptions)` | `auth()` |
| `declare module 'next-auth'` | `declare module '@tessurix/runtime/auth'`, com `AuthUser`, `SessionUser`, `Session` e `AuthToken` |
| `next-auth/react` | `@tessurix/react/session` ou `@tessurix/runtime/session` |
| `unstable_update` | `updateSession` |
| `Credentials({ credentials, authorize })` | `credentials({ fields, authorize })` |
| `allowDangerousEmailAccountLinking` | `linkByVerifiedEmail`, que exige e-mail confirmado dos dois lados |
| `next-auth/providers/resend` e outros serviços | `resend()`, com o mesmo nome. `sendVerificationRequest` vira `emailLink({ send })` |
| `signIn('passkey')` de `next-auth/webauthn` | `signInWithPasskey()` |
| `signIn('passkey', { action: 'register' })` | `createPasskey()` |
| `OAuthAccountNotLinked` | `AccountNotLinked` |

`tessurix migrate-next` faz essas trocas, nas versões 4 e 5: [MIGRACAO.md](MIGRACAO.md).

As sessões do Auth.js não são lidas: na troca, cada pessoa entra de novo. Não têm função pronta: Azure DevOps, Bungie, Instagram, NetSuite, Osso e Passage. Use `oauth()` ou `oidc()`. `microsoft` não busca a foto da pessoa.
