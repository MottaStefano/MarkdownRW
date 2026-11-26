// Line endings and BOM: the editor works with "\n"; files keep their own style.

export function normalizeText(raw) {
  let text = raw || ''
  let bom = false
  if (text.charCodeAt(0) === 0xfeff) {
    bom = true
    text = text.slice(1)
  }
  const crlf = (text.match(/\r\n/g) || []).length
  const lf = (text.match(/(^|[^\r])\n/g) || []).length
  const eol = crlf > 0 && crlf >= lf ? '\r\n' : '\n'
  text = text.replace(/\r\n?/g, '\n')
  return { text, eol, bom }
}

export function denormalizeText(text, { eol = '\n', bom = false } = {}) {
  let out = eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text
  if (bom) out = '﻿' + out
  return out
}

export function countWords(text) {
  const m = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu)
  return m ? m.length : 0
}

/** Rough plain-text version of markdown source, used for word counts in source mode. */
export function markdownToPlainText(md) {
  return md
    .replace(/^```[\s\S]*?^```/gm, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]*([#>*+-]|\d+[.)])[ \t]+/gm, '')
    .replace(/[*_~`|]/g, ' ')
}
