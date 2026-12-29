// The CSS of a component that has no file of its own. It goes to the page when the component first shows.
import { useInsertionEffect } from 'react'

export function useSheet(id: string, css: () => string, given?: string): void {
  useInsertionEffect(() => {
    if (document.getElementById(id)) return
    const sheet = document.createElement('style')
    sheet.id = id
    // A page with a Content-Security-Policy accepts only what has the number of its own scripts.
    const nonce = given ?? document.querySelector<HTMLElement>('script[nonce]')?.nonce
    if (nonce) sheet.nonce = nonce
    sheet.textContent = css()
    document.head.append(sheet)
  }, [])
}
