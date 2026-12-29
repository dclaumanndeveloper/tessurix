// Saves a file from the page. The names of the file-saver package.
export interface FileSaverOptions {
  /** Without effect, as in the package: the browsers that save a file by its link never needed it. */
  autoBom: boolean
}
const click = (link: HTMLAnchorElement) => link.dispatchEvent(new MouseEvent('click'))

/** Another site must allow it. Then the file comes here, and it gets the name that you want. */
async function fetchFile(url: string): Promise<Blob | undefined> {
  try {
    const response = await fetch(url)
    return response.ok ? await response.blob() : undefined
  } catch {
    return
  }
}
function saveAs(data: Blob | string, filename?: string, _options?: FileSaverOptions | boolean): void {
  // A server has nothing to click.
  if (typeof window !== 'object') return
  const link = document.createElement('a')
  link.download = filename || (data as File).name || 'download'
  link.rel = 'noopener'
  if (typeof data !== 'string') {
    const url = URL.createObjectURL(data)
    link.href = url
    setTimeout(() => URL.revokeObjectURL(url), 40000)
    setTimeout(() => click(link))
    return
  }
  link.href = data
  if (link.origin === location.origin) {
    click(link)
    return
  }
  fetchFile(link.href).then((file) => {
    if (file) saveAs(file, filename)
    else {
      link.target = '_blank'
      click(link)
    }
  })
}
const all: typeof saveAs & { saveAs: typeof saveAs } = /* @__PURE__ */ Object.assign(saveAs, { saveAs })
export { all as saveAs }
export default all
