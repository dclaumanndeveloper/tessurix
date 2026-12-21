import { localFont } from '../runtime.js'
export const redirects = { '/phase/old': '/phase' }
export const rewrites = { '/phase/home': '/phase' }
export const actions = {
  preference: {
    authorize: () => true,
    form: (fields: URLSearchParams) => ({ color: fields.get('color') }),
    validate: (input: { color?: string } | null) => input?.color === 'azul' || input?.color === 'verde',
    success: '/phase',
    run: (
      { color }: { color: string },
      _req: unknown,
      res: { setHeader(name: string, value: string): void },
    ) => {
      res.setHeader('Set-Cookie', 'phaseColor=' + color + '; Path=/; HttpOnly; SameSite=Strict')
      return { color }
    },
  },
}

export const site = {
  origin: 'https://tessurix.example',
  defaultLocale: 'pt-BR',
  locales: ['pt-BR', 'en'],
  fonts: [localFont({ family: 'Inter', src: '/fonts/inter.woff2', preload: false })],
}
export const protectedPaths = ['/api/workspace']
