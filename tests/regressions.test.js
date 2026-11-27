// Bugs found by the stress tests (tests/stress): each case is a text that used
// to be saved in a way that changed its meaning when the file was reopened.
import { describe, it, expect } from 'vitest'
import { getSchema } from '@tiptap/core'
import { createExtensions } from '../src/editor/extensions.js'
import { markdownToDoc } from '../src/markdown/parse.js'
import { docToMarkdown } from '../src/markdown/serialize.js'
import { fingerprint } from '../src/markdown/fingerprint.js'
import { meaningDiff } from './stress/helpers.js'

const schema = getSchema(createExtensions())
const parse = (text) => markdownToDoc(text, schema)
// (an address is the same text with or without its link: GitHub links it anyway)
const opts = { dropListSeparators: true, ignoreSelfLinks: true }

/** Parses, writes everything again and checks that it is read back as the same document. */
function rewritten(text) {
  const { doc } = parse(text)
  const out = docToMarkdown(doc, null)
  expect(fingerprint(parse(out).doc, opts), out).toBe(fingerprint(doc, opts))
  expect(meaningDiff(text, out), out).toBe(null)
  return out
}

/** Builds a document from JSON nodes, writes it and reads it back. */
function written(...content) {
  const doc = schema.nodeFromJSON({ type: 'doc', content })
  const out = docToMarkdown(doc, null)
  const back = parse(out).doc
  expect(fingerprint(back, opts), out).toBe(fingerprint(doc, opts))
  return out
}

const p = (...content) => ({ type: 'paragraph', content })
const t = (text, ...marks) => (marks.length ? { type: 'text', text, marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) } : { type: 'text', text })
const link = (href, title = null) => ({ type: 'link', attrs: { href, title } })
const hr = { type: 'horizontalRule', attrs: { markup: '---' } }
const br = { type: 'hardBreak' }
const quote = (alert, ...content) => ({ type: 'blockquote', attrs: { alert }, content })
const table = { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] }] }] }
const li = (...content) => ({ type: 'listItem', content })
const ul = (...items) => ({ type: 'bulletList', attrs: { tight: true, bullet: '-' }, content: items })

describe('text that looks like markdown', () => {
  it('keeps __init__ and snake_case as text', () => {
    expect(rewritten('add \\_\\_lt\\_\\_ to x and snake_case_name\n')).toBe('add \\_\\_lt\\_\\_ to x and snake_case_name\n')
    expect(written(p(t('__proto__ e a__b')))).toContain('\\_\\_proto\\_\\_')
  })

  it('keeps non-breaking spaces, also alone in a paragraph', () => {
    expect(rewritten('a&nbsp;b\n\n&nbsp;\n\nend\n')).toBe('a&nbsp;b\n\n&nbsp;\n\nend\n')
  })

  it('does not turn typed text into emoji, task boxes or alerts', () => {
    expect(written(p(t(':smile: e :+1:')))).toBe('\\:smile: e \\:+1:\n')
    written(ul(li(p(t('[x] non è una casella')))))
    written({ type: 'blockquote', attrs: { alert: null }, content: [p(t('[!NOTE]'), { type: 'hardBreak' }, t('testo'))] })
  })

  it('escapes what would start a list, a heading or a front matter', () => {
    written(p(t('= ' ), t('x', 'italic')))
    written(p(t('+++')), p(t('a')), p(t('+++')))
    const out = written({ type: 'horizontalRule', attrs: { markup: '---' } }, p(t('titolo: x')), { type: 'horizontalRule', attrs: { markup: '---' } })
    expect(out.startsWith('***')).toBe(true)
  })

  it('escapes "$" when two of them could be read as a formula', () => {
    expect(written(p(t('costa 5$')))).toBe('costa 5$\n')
    written(p(t('$a'), t('b', 'bold'), t('c$')))
    written(p(t('Errore$a'), t('$ $b$ h', 'code'), t('andling')))
    written(p(t('prezzo $5 e '), { type: 'mathInline', attrs: { latex: 'x', syntax: '$' } }))
  })

  it('writes a "<" at the end of a piece of text so that it cannot open a tag', () => {
    written(p(t('<'), t('shest', 'italic'), t('ak.irina@gmail.com>')))
  })
})

describe('emphasis', () => {
  it('survives next to letters, punctuation and other emphasis', () => {
    rewritten('Michele Invernizzi<sup>_†_</sup> and **d**<sup>_ij_</sup> is\n')
    rewritten('**18.42**_†_\n')
    written(p(t('Bussi'), t('∗', 'italic', 'superscript'), t(' and')))
    written(p(t('a', 'italic'), t('b', 'bold'), t('c')))
    written(p(t('foo'), t('"bar"', 'bold'), t('baz')))
    written(p(t('x'), t(' spazi dentro ', 'italic'), t('y')))
  })

  it('does not let the start of italic be read as the end of the bold around it', () => {
    written(p(t('prima', 'bold', 'italic'), { type: 'hardBreak', attrs: { html: '<br>' }, marks: [{ type: 'bold' }] }, t('; dopo', 'bold', 'italic')))
    written(p(t('a', 'bold'), t('(b)', 'bold', 'italic'), t('c', 'bold')))
  })

  it('falls back to HTML tags only where markdown cannot do it', () => {
    expect(written(p(t('Bussi'), t('†', 'italic'), t('x')))).toBe('Bussi<em>†</em>x\n')
    expect(written(p(t('normale '), t('corsivo', 'italic'), t(' normale')))).toBe('normale *corsivo* normale\n')
  })

  it('reads emphasis nested in itself as text that can be edited', () => {
    const { doc } = parse('_Note: Since _object_ is an _unordered_ collection._\n')
    expect(doc.firstChild.type.name).toBe('paragraph')
  })

  it('keeps the underscores of the source', () => {
    const { doc } = parse('Testo _corsivo_ e __grassetto__.\n')
    expect(docToMarkdown(doc, null)).toBe('Testo _corsivo_ e __grassetto__.\n')
  })

  it('does not lose the lines after the first one', () => {
    const out = written(p(t('const a = 1\nconst b = 2\nfine', 'italic')))
    expect(out).toContain('const b = 2')
    expect(out).toContain('fine')
  })
})

describe('inline elements', () => {
  it('keeps an empty HTML pair', () => {
    expect(rewritten('<a name="2.0.1"></a>\n\n## Title\n')).toBe('<a name="2.0.1"></a>\n\n## Title\n')
  })

  it('keeps the spaces at the ends of inline code', () => {
    written(p(t('a '), t(' **  % ', 'code'), t(' b')))
    written(p(t('x', 'code'), t('`y`', 'code')))
  })

  it('writes addresses so that they are read back as they were', () => {
    rewritten('we (add that)[https://docs.github.com/en/adding-a-collaborator].\n')
    rewritten('E-mail: bhakat@wustl.edu/altro@gmail.com\n')
    written(p(t('vedi http://a.b/c_d_e&#10; e '), t('x', 'bold')))
    written(p(t('?http://a.b/c_d_e &x')))
  })

  it('keeps a link whose text holds an address and a bracket', () => {
    written(p(t('W522–W525. '), t('https://doi.org/10.1093😀] 1. /nar/gkm276', link('https://doi.org/10.1093/nar/gkm276'))))
    written(p(t('Testo lungo prima '), { type: 'image', attrs: { src: 'i.png', alt: 'http://a.b/c_d_e] x', title: null } }, t(' dopo')))
  })

  it('does not let an address take in what follows it', () => {
    written(p(t('https://doi.org/10.52'), t('81/zenodo.591637', link('https://doi.org/10.5281/zenodo.591637'))))
    written(p(t('https://doi.o'), t('rg/10.1038/s415', 'code'), t('86-020-2649-2')))
    written(p(t('vedi https://doi.org/1'), br, t('0.5281/zenodo.7689946')))
    written(p(t('ski, P. https://doi.org/10.1093/nar/gkm276', 'strike'), t(' dopo')))
    written(p(t('prima', 'bold'), t('http://x.y/?q=1&r=2'), t('e-URL strings.', 'bold')))
    written({ type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [p(t('http://a.b/c_d_e', 'strike'))] }] }] })
    // followed by a non-breaking space, which is written "&nbsp;"
    const nbsp = String.fromCharCode(0xa0)
    written(p(t('vedi http://x.y/?q=1&r=2' + nbsp + ' ___')))
    written(p(t('vedi '), t('http://x.y/?q=1', link('http://x.y/?q=1')), t(nbsp + 'dopo')))
  })

  it('keeps every mark when three or more are combined with code', () => {
    written({ type: 'heading', attrs: { level: 2 }, content: [t('Diagr', 'underline', 'superscript', 'strike', 'code'), t('Titolo', 'strike', 'code')] })
    written(p(t('10.1', link('http://w.x/y'), 'subscript', 'highlight', 'code'), t('😀', 'highlight', 'code'), t('w', link('http://w.x/z'), 'highlight', 'code')))
  })

  it('keeps special characters in the address and description of links and images', () => {
    written(p(t('testo', link('file with <angle>.md'))))
    written(p(t('testo', link('C:\\cartella\\file (1).md', 'con "virgolette"'))))
    written(p({ type: 'image', attrs: { src: 'C:\\foto\\b (2).jpg', alt: 'a ] b * c | d', title: null } }))
    written(p({ type: 'image', attrs: { src: 'a)b.png', alt: 'http://a.b/c_d_e] `` ` ``', title: 'tit "olo"' } }))
  })

  it('writes formulas that are still formulas', () => {
    const math = (latex) => ({ type: 'mathInline', attrs: { latex, syntax: '$' } })
    written(p(math('x'), t('2 volte')))
    written(p(t('a '), math('`t`'), t(' b')))
    written(p(t('a '), math('5 $ 6'), t(' b')))
    // an empty formula cannot be written: it is left out
    expect(docToMarkdown(schema.nodeFromJSON({ type: 'doc', content: [p(t('a'), math(''), t('b'))] }), null)).toBe('ab\n')
  })
})

describe('headings, quotes and items that start with something else', () => {
  it('keeps a heading that is or ends with "#"', () => {
    written({ type: 'heading', attrs: { level: 3 }, content: [t(' # ')] })
    written({ type: 'heading', attrs: { level: 2 }, content: [t('C #')] })
    written(quote(null, { type: 'heading', attrs: { level: 4 } }), p(t('dopo')))
  })

  it('keeps an alert whose first block is not text', () => {
    written(quote('warning', hr, p(t('testo'))))
    written(quote('tip', ul(li(p()))))
    written(quote('note', { type: 'heading', attrs: { level: 2 }, content: [t('Titolo')] }))
    expect(written(quote('note', p(t('testo'))))).toBe('> [!NOTE]\n> testo\n')
  })

  it('keeps an empty task box followed by a rule', () => {
    written({ type: 'taskList', attrs: { tight: true, bullet: '-' }, content: [{ type: 'taskItem', attrs: { checked: false }, content: [p(), hr, p(t('dopo'))] }] })
  })

  it('does not read "<br>" or "<sub>" at the start of a paragraph as an HTML block', () => {
    written(p({ type: 'hardBreak', attrs: { html: '<br>' } }, t('Size', 'bold'), t(' 210 bytes')))
    written(ul(li(p(t('a')), p({ type: 'softBreak', marks: [{ type: 'subscript' }] }, t('con seconda riga', 'subscript')))))
  })

  it('keeps a table right under the text of an item, in a tight list', () => {
    const text = '* voce:\n  | a | b |\n  |---|---|\n  | 1 | 2 |\n* altra\n'
    expect(parse(text).doc.firstChild.attrs.tight).toBe(true)
    expect(parse(docToMarkdown(parse(text).doc, null)).doc.firstChild.attrs.tight).toBe(true)
    written(ul(li(p(t('voce:')), table), li(p(t('altra')))))
  })

  it('keeps two nested lists with different markers tight', () => {
    expect(rewritten('- a\n  - b\n  * c\n  - d\n- e\n')).toBe('- a\n  - b\n  * c\n  - d\n- e\n')
  })
})

describe('line breaks', () => {
  it('does not turn two spaces before a soft break into a hard break', () => {
    written(p(t('uno  '), { type: 'softBreak' }, t('due')))
    written(p(t('uno  ', 'italic'), { type: 'softBreak' }, t('due')))
  })

  it('keeps a line break between two pieces of code', () => {
    written(p(t(' 1.  .', 'code'), br, t(' ', 'code')))
  })

  it('does not leave a backslash at the end of a paragraph', () => {
    expect(written(p(t('fine'), { type: 'hardBreak' }, t(' ')))).toBe('fine\n')
    expect(written(p(t('fine', 'bold'), { type: 'hardBreak', marks: [{ type: 'bold' }] }))).toBe('**fine**\n')
  })
})

describe('lists', () => {
  it('does not turn the text above an empty nested item into a heading', () => {
    written(ul(li(p(t('Livello 2')), ul(li(p(t('  ')))))))
  })

  it('puts a blank line before what cannot follow the text of an item', () => {
    const table = { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [p(t('a'))] }] }] }
    written(ul(li(p(t('testo')), { type: 'horizontalRule', attrs: { markup: '---' } }, p(t('dopo')))))
    written(ul(li(p(t('testo')), table, p(t('dopo')))))
    written(ul(li(p(t('testo')), { type: 'mdRaw', attrs: { source: '<div>x</div>', kind: 'html' } }, table)))
    written(ul(li(p(t('testo')), { type: 'orderedList', attrs: { start: 2, tight: true, delimiter: '.' }, content: [li(p(t('due')))] })))
  })

  it('keeps tight what was tight', () => {
    expect(rewritten('- a\n  - b\n- c\n  ```\n  code\n  ```\n')).toBe('- a\n  - b\n- c\n  ```\n  code\n  ```\n')
  })

  it('reads items that start with another block', () => {
    const { doc, meta } = parse('- - Added\n- # Titolo\n')
    expect(meta.fallbacks).toEqual([])
    expect(doc.firstChild.type.name).toBe('bulletList')
    rewritten('- - Added\n- # Titolo\n')
  })

  it('keeps apart two lists, also inside a quote and next to a protected list', () => {
    const quote = (...content) => ({ type: 'blockquote', attrs: { alert: null }, content })
    written(quote(ul(li(p(t('a')))), ul(li(p(t('b'))))))
    written(quote(ul(li(p(t('a')))), p(), ul(li(p(t('b'))))))
    written(ul(li(p(t('a')))), { type: 'mdRaw', attrs: { source: '- [ ] b\n- c', kind: 'unknown' } })
  })
})

describe('blocks whose source depends on their neighbours', () => {
  const serialize = (text, change) => {
    const { doc, meta } = parse(text)
    const out = docToMarkdown(change(doc), meta)
    return { out, back: parse(out).doc }
  }
  const without = (index) => (doc) => {
    const nodes = []
    doc.forEach((n, _o, i) => i !== index && nodes.push(n))
    return doc.copy(doc.content.constructor.fromArray(nodes))
  }
  const withParagraphAtEnd = (doc) => doc.copy(doc.content.addToEnd(schema.nodes.paragraph.create(null, schema.text('nuovo'))))

  it('closes a code block that only the end of the file closed', () => {
    const { out, back } = serialize('testo\n\n```js\nconst a = 1\n', withParagraphAtEnd)
    expect(out).toContain('```\n\nnuovo')
    expect(back.lastChild.textContent).toBe('nuovo')
  })

  it('closes a comment that only the end of the file closed', () => {
    const { back } = serialize('testo\n\n<!-- nota\n', withParagraphAtEnd)
    expect(back.lastChild.textContent).toBe('nuovo')
  })

  it('does not let a list swallow an indented block that followed something else', () => {
    const { back } = serialize('- voce\n\n# Titolo\n\n    codice\n', without(1))
    expect(back.childCount).toBe(2)
    expect(back.lastChild.type.name).toBe('codeBlock')
  })

  it('writes reference links in full when their definition is removed', () => {
    const { out, back } = serialize('Vedi [la guida][g] e [altro].\n\n[g]: https://example.com/guida\n[altro]: https://example.com/a\n', without(1))
    expect(out).toContain('(https://example.com/guida)')
    const hrefs = []
    back.descendants((n) => n.marks.forEach((m) => m.type.name === 'link' && hrefs.push(m.attrs.href)))
    expect(new Set(hrefs)).toEqual(new Set(['https://example.com/guida', 'https://example.com/a']))
  })

  it('protects a list that holds a link definition', () => {
    const text = '- voce [con link][r]\n\n  [r]: https://example.com\n\nDopo [r].\n'
    const { doc, meta } = parse(text)
    expect(doc.firstChild.type.name).toBe('mdRaw')
    expect(docToMarkdown(doc, meta)).toBe(text)
  })
})
