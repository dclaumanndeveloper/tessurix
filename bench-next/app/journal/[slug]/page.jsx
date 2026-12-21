import { notFound } from 'next/navigation'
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
export async function generateMetadata({ params }) {
  const { slug } = await params
  return { title: articles.find((a) => a.slug === slug)?.title }
}
export default async function Article({ params }) {
  const { slug } = await params
  const article = articles.find((a) => a.slug === slug)
  if (!article) notFound()
  return (
    <main>
      <h1>{article.title}</h1>
      <p>{article.body}</p>
      <nav aria-label="Outras leituras">
        {articles
          .filter((x) => x.slug !== article.slug)
          .map((x) => (
            <a key={x.slug} href={'/journal/' + x.slug}>
              {x.title}
            </a>
          ))}
      </nav>
    </main>
  )
}
