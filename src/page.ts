export type PageProps = {
  params: Readonly<Record<string, string>>
  ssoEnabled?: boolean
  user?: string | null
  query: URLSearchParams
}


