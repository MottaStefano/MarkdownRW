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
  const cr = (text.match(/\r(?!\n)/g) || []).length
  // the most common one wins; "\r" alone is the line ending of old Mac files
  const eol = crlf > 0 && crlf >= lf && crlf >= cr ? '\r\n' : cr > lf ? '\r' : '\n'
  text = text.replace(/\r\n?/g, '\n')
  return { text, eol, bom }
}

export function denormalizeText(text, { eol = '\n', bom = false } = {}) {
  let out = eol === '\r\n' ? text.replace(/\n/g, '\r\n') : eol === '\r' ? text.replace(/\n/g, '\r') : text
  if (bom) out = '﻿' + out
  return out
}

const LETTER = /[\p{L}\p{N}]/u
const SPACE = /\s/

/**
 * Words and non-space characters of a text, in one pass (a word starts with a
 * letter or a digit and goes on with letters, digits, apostrophes, "_" and "-";
 * a Chinese or Japanese character is a word by itself).
 */
export function textStats(text) {
  let words = 0
  let chars = 0
  let inWord = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    let letter
    let space = false
    if (c < 128) {
      letter = (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)
      space = c === 32 || (c >= 9 && c <= 13)
    } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
      // a character outside the basic plane: two code units, counted once
      letter = LETTER.test(text.slice(i, i + 2))
      i++
    } else {
      const ch = text[i]
      letter = LETTER.test(ch)
      space = !letter && SPACE.test(ch)
    }
    if (!space) chars++
    if (letter && ((c >= 0x3040 && c <= 0x30ff) || (c >= 0x3400 && c <= 0x9fff) || (c >= 0xf900 && c <= 0xfaff))) {
      // Chinese and Japanese are written without spaces: as in Word, every
      // ideograph (or kana) is one word
      words++
      inWord = false
    } else if (letter) {
      if (!inWord) words++
      inWord = true
    } else if (!(inWord && (c === 39 || c === 0x2019 || c === 95 || c === 45))) {
      inWord = false
    }
  }
  return { words, chars }
}

export function countWords(text) {
  return textStats(text).words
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
