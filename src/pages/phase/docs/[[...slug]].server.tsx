import { h } from '../../../runtime.js'
export const prerender = true
export const dynamicParams = false
export const generateStaticParams = () => [{}, { slug: ['guia', 'início'] }]
export default function Docs({ params }: { params: { slug?: string[] } }) {
  return <main>{params.slug?.join(' / ') ?? 'Documentação'}</main>
}
