const rules = Array.from({ length: 50 }, (_, i) => ({ source: '/regra-' + i + '/:path*', destination: '/artigo/:path*', permanent: true }))
export default {
  poweredByHeader: false,
  devIndicators: false,
  redirects: async () => [...rules, { source: '/velho/:slug', destination: '/artigo/:slug', permanent: true }],
  rewrites: async () => [
    { source: '/noticia/:slug', destination: '/artigo/:slug' },
    { source: '/antigo/:path*', destination: process.env.PARITY_LEGACY + '/:path*' },
  ],
  headers: async () => [{ source: '/:path*', headers: [{ key: 'X-Site', value: 'um' }] }],
}
