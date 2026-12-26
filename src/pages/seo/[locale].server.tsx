import { h, Image, Link, createTranslator } from '../../runtime.js'
import Vote from './vote.client.js'
export const cdn = 30
export const sitemap = true
export const dynamicParams = false
export const generateStaticParams = () => [{ locale: 'pt-BR' }, { locale: 'en' }]
const t = createTranslator(
  { en: { title: 'Explore {name}' }, 'pt-BR': { title: 'Conheça o {name}' } },
  'pt-BR',
)
const copy = (locale: string) => t(locale, 'title', { name: 'Tessurix' })
export async function generateMetadata({ locale }: { locale: string }) {
  return {
    title: copy(locale),
    description: copy(locale) + ' & SEO',
    openGraph: { image: '/banner.png' },
  }
}
export default function Page({ locale }: { locale: string }) {
  return (
    <main class="p-6 grid gap-4 font-[Inter]">
      <h1>{copy(locale)}</h1>
      <Image
        src="/banner.png"
        alt=""
        width={960}
        height={320}
        sizes="(max-width: 960px) 100vw, 960px"
        priority
      />
      <Link href={locale === 'en' ? '/seo/pt-BR' : '/seo/en'}>
        {locale === 'en' ? 'Português' : 'English'}
      </Link>
      <Vote />
    </main>
  )
}
