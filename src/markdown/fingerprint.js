// Canonical description of a document node: two nodes with the same fingerprint
// look the same to the reader. Details that markdown cannot store (spaces at the
// ends of a block, marks on spaces, empty paragraphs, list tightness, the
// characters used for bullets and fences…) are ignored.
//
// The serializer uses it to check that what it wrote is read back as the same
// block; the stress tests use it to compare documents.

const IGNORED_ATTRS = new Set(['tight', 'fence', 'info', 'auto', 'markup', 'bullet', 'delimiter', 'html', 'tag', 'syntax', 'colwidth'])

const isSpace = (ch) => ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r'

function attrsKey(attrs) {
  if (!attrs) return ''
  const keys = Object.keys(attrs)
    .filter(
      (k) =>
        !IGNORED_ATTRS.has(k) &&
        attrs[k] != null &&
        attrs[k] !== '' &&
        !(k === 'colspan' && attrs[k] === 1) &&
        !(k === 'rowspan' && attrs[k] === 1),
    )
    .sort()
  return keys.length ? '{' + keys.map((k) => k + '=' + JSON.stringify(attrs[k])).join(',') + '}' : ''
}

function markKey(m) {
  const n = m.type.name
  if (n === 'link') return 'link(' + (m.attrs.href || '') + '|' + (m.attrs.title || '') + ')'
  if (n === 'htmlMark') return 'html(' + m.attrs.tag + ')'
  return n
}

const collapse = (s) => String(s || '').split(/[ \t\r\n]+/).filter(Boolean).join(' ')

function atomKey(node) {
  const name = node.type.name
  if (name === 'image') return 'image' + attrsKey({ ...node.attrs, alt: collapse(node.attrs.alt) })
  if (name === 'mathInline') return 'math{' + String(node.attrs.latex || '').replace(/\s+/g, ' ').trim() + '}'
  return name + attrsKey(node.attrs)
}

// A link whose text is its own address ("https://x.y", "a@b.c"): markdown
// reads such text as a link whether it was marked as one or not.
function selfLinks(node) {
  const out = new Set()
  let i = 0
  while (i < node.childCount) {
    const link = node.child(i).marks.find((m) => m.type.name === 'link')
    if (!link) {
      i++
      continue
    }
    let j = i
    let text = ''
    while (j < node.childCount && link.isInSet(node.child(j).marks)) text += node.child(j++).textContent
    const href = link.attrs.href || ''
    text = text.trim()
    if (!link.attrs.title && (href === text || href === 'mailto:' + text || href === 'http://' + text || href === 'https://' + text)) {
      for (let k = i; k < j; k++) out.add(k)
    }
    i = j
  }
  return out
}

function inlineFingerprint(node, opts = {}) {
  // sequence of tokens: characters with their marks, atoms
  const toks = []
  const plain = opts.ignoreSelfLinks ? selfLinks(node) : null
  node.forEach((child, _offset, index) => {
    const list = plain && plain.has(index) ? child.marks.filter((m) => m.type.name !== 'link') : child.marks
    const marks = list.map(markKey).sort().join('+')
    if (child.isText) {
      // the marks of an invisible space (non-breaking, em space…) do not count
      for (const ch of child.text) toks.push({ ch, marks: ch.trim() ? marks : '' })
    } else if (child.type.name === 'softBreak') {
      toks.push({ ch: ' ', marks: '' })
    } else if (child.type.name === 'hardBreak') {
      toks.push({ atom: 'BR', marks: '' })
    } else if (opts.footnotesAsText && child.type.name === 'footnoteRef') {
      for (const ch of '[^' + child.attrs.label + ']') toks.push({ ch, marks })
    } else {
      toks.push({ atom: atomKey(child), marks })
    }
  })
  // collapse white space and ignore the marks it carries
  const out = []
  let pendingSpace = false
  for (const t of toks) {
    if (t.ch !== undefined && isSpace(t.ch)) {
      pendingSpace = true
      continue
    }
    // spaces around a line break are not stored
    const atBreak = t.atom === 'BR' || (out.length && out[out.length - 1].atom === 'BR')
    if (pendingSpace && out.length && !atBreak) out.push({ sp: true })
    pendingSpace = false
    out.push(t)
  }
  // line breaks at the end of a block are not stored
  while (out.length && (out[out.length - 1].sp || out[out.length - 1].atom === 'BR')) out.pop()
  // group consecutive characters with the same marks
  let s = ''
  let cur = null
  const close = () => {
    if (cur !== null) s += ']'
    cur = null
  }
  for (const o of out) {
    if (o.sp) {
      s += ' '
    } else if (o.ch !== undefined) {
      if (o.marks) {
        if (cur !== o.marks) {
          close()
          s += '[' + o.marks + ':'
          cur = o.marks
        }
      } else close()
      s += o.ch
    } else {
      close()
      s += '<' + o.atom + (o.marks ? '|' + o.marks : '') + '>'
    }
  }
  close()
  return s
}

/**
 * @param {import('prosemirror-model').Node} node
 * @param {{ dropListSeparators?: boolean, ignoreSelfLinks?: boolean }} [opts]
 *   dropListSeparators: ignore the empty comments written between two adjacent lists;
 *   ignoreSelfLinks: an address is the same text with or without its link;
 *   footnotesAsText: a reference to a note is the same as its text "[^1]"
 *   (that is what it becomes when the note is deleted)
 */
export function fingerprint(node, opts = {}) {
  const name = node.type.name
  if (node.isTextblock) {
    if (node.type.spec.code) return name + attrsKey({ language: node.attrs.language }) + '⟦' + node.textContent + '⟧'
    return name + attrsKey(node.attrs) + '⟨' + inlineFingerprint(node, opts) + '⟩'
  }
  if (node.isLeaf) {
    if (name === 'mdRaw') return 'mdRaw⟦' + String(node.attrs.source || '').trim() + '⟧'
    if (name === 'mathBlock') return 'mathBlock⟦' + String(node.attrs.latex || '').trim() + '⟧'
    return name + attrsKey(node.attrs)
  }
  const kids = []
  node.forEach((child) => {
    // empty paragraphs are not stored (except as the only content of a container)
    if (child.type.name === 'paragraph' && (name === 'doc' || node.childCount > 1) && !inlineFingerprint(child)) return
    if (opts.dropListSeparators && child.type.name === 'mdRaw' && String(child.attrs.source).trim() === '<!-- -->') return
    kids.push(fingerprint(child, opts))
  })
  // (a list item or a quote with nothing but empty paragraphs holds one)
  if (!kids.length && name !== 'doc' && node.childCount) kids.push('paragraph⟨⟩')
  return name + attrsKey(node.attrs) + '(' + kids.join(' ¦ ') + ')'
}
