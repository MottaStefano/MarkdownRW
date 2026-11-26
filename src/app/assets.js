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
  let p = url.replace(/^file:\/\//i, '')
  // decode each segment: decodeURI() would leave %23 (#) and %3F (?) encoded
  p = p
    .split('/')
    .map((seg) => {
      try {
        return decodeURIComponent(seg)
      } catch {
        return seg
      }
    })
    .join('/')
  if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1)
  return p.replace(/\//g, '\\')
}

const ABSOLUTE = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/
// \\server\share or //server/share: opening them would make Windows contact a
// network host (and send the user's credentials), so they are never loaded.
const NETWORK = /^(?:\\\\|\/\/|file:\/\/(?!\/))/i

/** URL used to *display* an asset referenced by the markdown (image src); '' = blocked. */
export function resolveAssetUrl(src) {
  if (!src) return src
  const s = src.trim()
  if (NETWORK.test(s)) return ''
  if (/^[a-zA-Z]:[\\/]/.test(s)) return pathToFileUrl(s) // C:\path\img.png
  if (ABSOLUTE.test(s) || s.startsWith('#')) return s
  if (!baseUrl) return s
  try {
    const u = new URL(s, baseUrl)
    return u.protocol === 'file:' && u.host ? '' : u.href
  } catch {
    return s
  }
}

/** Absolute file system path for a relative link, or null for web/network links. */
export function resolveLocalPath(href) {
  if (!href || href.startsWith('#')) return null
  if (NETWORK.test(href)) return null
  if (/^[a-zA-Z]:[\\/]/.test(href)) return href
  if (/^file:/i.test(href)) return fileUrlToPath(href.split('#')[0].split('?')[0])
  if (ABSOLUTE.test(href) || !baseUrl) return null
  try {
    const u = new URL(href, baseUrl)
    if (u.protocol !== 'file:' || u.host) return null
    return fileUrlToPath(u.href.split('#')[0].split('?')[0])
  } catch {
    return null
  }
}

export function isWebUrl(href) {
  return /^(https?:|mailto:|tel:)/i.test(href || '')
}
