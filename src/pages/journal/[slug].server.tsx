import { h } from '../../runtime.js'
const articles = [
  {
    slug: 'cache',
    title: 'Cache de páginas',
    body: 'Use páginas públicas para conteúdo compartilhado. Mantenha respostas pessoais fora do cache.',
  },
  {
    slug: 'rotas',
    title: 'Rotas por arquivos',
    body: 'Cada página tem um endereço estável para navegação e compartilhamento.',
  },
]
export const revalidate = 60
export const dynamicParams = false
export function generateStaticParams() {
  return articles.map(({ slug }) => ({ slug }))
}
type Props = { params: { slug: string } }
export const sitemap = true
export function generateMetadata({ params }: Props) {
  return { title: articles.find((a) => a.slug === params.slug)?.title }
}
export default function Article({ params }: Props) {
  const article = articles.find((a) => a.slug === params.slug)!
  return (
    <main>
      <h1>{article.title}</h1>
      <p>{article.body}</p>
      <nav aria-label="Outras leituras">
        {articles
          .filter((x) => x.slug !== article.slug)
          .map((x) => (
            <a href={'/journal/' + x.slug}>{x.title}</a>
          ))}
      </nav>
    </main>
  )
}
