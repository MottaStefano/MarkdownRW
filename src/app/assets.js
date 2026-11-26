// Resolution of relative paths (images, links) against the folder of the open document.

let baseUrl = null // e.g. "file:///D:/docs/" (always ends with "/")

export function setDocumentBase(filePath) {
  if (!filePath) {
    baseUrl = null
    return
  }
  const dir = filePath.replace(/[\\/][^\\/]*$/, '')
  baseUrl = pathToFileUrl(dir) + '/'
}

export function setDocumentBaseUrl(url) {
  baseUrl = url ? (url.endsWith('/') ? url : url + '/') : null
}

export function getDocumentBase() {
  return baseUrl
}

export function pathToFileUrl(p) {
  let s = p.replace(/\\/g, '/')
  if (!s.startsWith('/')) s = '/' + s
  return 'file://' + encodeURI(s).replace(/#/g, '%23').replace(/\?/g, '%3F')
}

export function fileUrlToPath(url) {
  let p = decodeURI(url.replace(/^file:\/\//, ''))
  if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1)
  return p.replace(/\//g, '\\')
}

const ABSOLUTE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/

/** URL used to *display* an asset referenced by the markdown (image src). */
export function resolveAssetUrl(src) {
  if (!src) return src
  if (/^[a-zA-Z]:[\\/]/.test(src)) return pathToFileUrl(src) // C:\path\img.png
  if (ABSOLUTE.test(src) || src.startsWith('#')) return src
  if (!baseUrl) return src
  try {
    return new URL(src, baseUrl).href
  } catch {
    return src
  }
}

/** Absolute file system path for a relative link, or null for web links. */
export function resolveLocalPath(href) {
  if (!href || href.startsWith('#')) return null
  if (/^[a-zA-Z]:[\\/]/.test(href)) return href
  if (/^file:/i.test(href)) return fileUrlToPath(href.split('#')[0])
  if (ABSOLUTE.test(href) || !baseUrl) return null
  try {
    const u = new URL(href, baseUrl)
    return fileUrlToPath(u.href.split('#')[0].split('?')[0])
  } catch {
    return null
  }
}

export function isWebUrl(href) {
  return /^(https?:|mailto:|tel:)/i.test(href || '')
}
