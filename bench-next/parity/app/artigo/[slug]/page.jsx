export default async function Artigo({ params, searchParams }) {
  const { slug } = await params
  await searchParams
  return (
    <main>
      <h1>{slug}</h1>
    </main>
  )
}
