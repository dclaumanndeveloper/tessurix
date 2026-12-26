# Tessurix 0.4.0-alpha.1 · SEO e desempenho

Com Node 24 e pnpm 11.3.0, execute `pnpm install --frozen-lockfile` e `pnpm dev`. Abra [/seo/pt-BR](http://127.0.0.1:4173/seo/pt-BR). Selecione English, volte pelo histórico e clique em +. Sem JavaScript, as páginas continuam disponíveis por links normais. O contador requer JavaScript.

## Configuração do site

Em `src/pages/_routes.server.ts`, exporte `site`. Substitua a origem fictícia pela origem pública sem barra final. O servidor ignora o host recebido ao montar os endereços. Sem origem, os endereços permanecem relativos e o sitemap automático fica desativado.

```ts
import { localFont } from '../runtime.js'
export const site = {
  origin: 'https://tessurix.example',
  defaultLocale: 'pt-BR',
  locales: ['pt-BR', 'en'],
  fonts: [localFont({ family: 'Inter', src: '/fonts/inter.woff2', preload: false })],
  disallow: ['/interno']
}
```

Use `[locale]` na rota para selecionar um idioma pela URL. A lista de idiomas aceita identificadores BCP 47 canônicos. Um idioma fora da lista retorna 404. O parâmetro `locale` também chega à página e a `generateMetadata`. O helper `createTranslator` interpola campos como `{name}` e aceita um idioma de reserva. Use Intl para datas, números e pluralização. A escolha de idioma é explícita. Não há redirecionamento automático por geolocalização.

O exemplo em `src/pages/seo/[locale].server.tsx` gera duas páginas estáticas. Para SSR por requisição, omita `generateStaticParams` e `cdn`. Declare `metadata` ou implemente `generateMetadata(props)` assíncrona. As propriedades dinâmicas têm precedência sobre as da página e do site. São aceitos title, description, robots, canonical, dir e openGraph com title, description, type e image. Use caminhos locais para canonical e image. O streaming aguarda os metadados antes do primeiro bloco. A SPA sincroniza título, idioma, direção, canonical, alternates e metadados gerenciados.

O sitemap lista caminhos fixos e parâmetros pré-gerados. Páginas com metadata dinâmica precisam optar por `export const sitemap = true`. Use `sitemap = false` para omitir uma página. As exclusões incluem identidade, robots estático com noindex, protectedPaths da configuração e site.disallow. Confira /robots.txt e /sitemap.xml. Exclusão de índice não controla acesso.

## Imagens, fontes e links

```tsx
import { h, Image, Link } from '../../runtime.js'
export default function Page() {
  return <main>
    <Image src="/banner.png" alt="" width={960} height={320} sizes="100vw" priority />
    <Link href="/seo/en" prefetch="intent">English</Link>
  </main>
}
```

Coloque somente arquivos públicos em `public/`. Qualquer nome funciona, também com espaços, acentos e `@`. O build ignora os arquivos ocultos, menos a pasta `.well-known`, e rejeita links simbólicos. Uma extensão desconhecida é enviada como `application/octet-stream`. PNG, JPEG, WebP e AVIF estáticos recebem versões WebP até 2560 px sem ampliação. O original é o fallback. O limite de entrada é 40 milhões de pixels. A otimização ocorre no build com sharp e aumenta o tempo de compilação e o tamanho da distribuição. Não há proxy de imagens remotas. Image exige dimensões e alt, usa lazy por padrão e aceita priority para a imagem principal.

Fontes WOFF e WOFF2 usam CSS local com font-display swap. Aplique o nome da família pelo CSS ou Tailwind. O preload é padrão e pode ser desativado. A licença do exemplo acompanha public/fonts/inter-LICENSE.txt.

Link aceita intent, visible e none. A pré-busca é limitada a oito entradas por até cinco segundos e respeita economia de dados e conexões 2G quando o navegador expõe esses sinais. Não envia credenciais. Somente uma resposta HTML pública elegível é reaproveitada. Nas páginas de servidor, módulos .client.tsx aceitam `export const hydrateOn = 'visible'`, 'idle', 'interaction' ou 'eager' (padrão). A interação usa foco e clique. Para componentes que precisam capturar digitação, arraste ou outros eventos desde o início, use eager.

## Cache e operação

`export const cdn = 30` permite cache compartilhado por até 30 segundos em páginas estáticas públicas. O intervalo deve ser inteiro entre 1 e 86400 e respeitar revalidate. A política é conservadora para cookies, autenticação, parâmetros de consulta e middleware. Respostas STALE ou BYPASS não recebem essa autorização. O servidor aceita If-None-Match e responde 304 quando aplicável. A invalidação do ISR no servidor não purga a CDN externa. Escolha um prazo que comporte essa defasagem ou desative cdn.

Recompile o projeto depois de atualizar os pacotes. Para reverter, restaure o conjunto anterior de pacotes e lockfile e reconstrua os artefatos juntos. O servidor precisa do manifesto assets.json da mesma versão.

## Verificação no repositório

Use `pnpm test:phase3` para HTTP, SEO, imagem, cache, pré-busca e interação em Edge, Firefox e WebKit. Use `pnpm test:all` para a matriz completa do ambiente. O teste de arquitetura limita o JavaScript da home e impede que o catálogo da imagem de exemplo entre nessa rota. A verificação da Vercel executa a função empacotada em servidor local. Para Safari nativo é necessário macOS.
