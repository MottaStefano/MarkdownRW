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

/**
 * Plain-text version of markdown source, close to the text shown in the visual
 * editor, so that word counts match in all views.
 */
export function markdownToPlainText(md) {
  return md
    .replace(/^(---|\+\+\+)[ \t]*\n[\s\S]*?\n(---|\.\.\.|\+\+\+)[ \t]*(\n|$)/, ' ')
    .replace(/^[ \t]*(`{3,}|~{3,}).*$/gm, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$`[^`\n]*`\$|\$[^\s$][^$\n]*?\$/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(sup|sub|ins|u|mark|b|i|s|del|strike|strong|em|kbd|span|small|code)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]*\[\^[^\]]+\]:.*$/gm, ' ')
    .replace(/\[\^[^\]]+\]/g, ' ')
    .replace(/^[ \t>]*([-*+]|\d{1,9}[.)])[ \t]+\[[ xX]\][ \t]+/gm, '')
    .replace(/^[ \t]*(>[ \t]?)+/gm, '')
    .replace(/^[ \t]*(#{1,6}|[-*+]|\d{1,9}[.)])[ \t]+/gm, '')
    .replace(/^[ \t]*\|?[ \t]*:?-{1,}:?[ \t]*(\|[ \t]*:?-{1,}:?[ \t]*)+\|?[ \t]*$/gm, ' ')
    .replace(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/gim, ' ')
    .replace(/[*_~`|\\]/g, ' ')
}
