// Comments of the document (<!-- … -->) beside the text, as in a word processor.
//
// Markdown has no comments of its own: an HTML comment is the usual way to
// leave a note that GitHub, the PDF and the print do not show. A comment inside
// a paragraph ("…[@Smith_2020]<!--L29-36-->…") is an inline node of the editor
// (htmlInline); a comment on lines of its own is a protected block (mdRaw, kind
// "comment"). With the comments in the margin the text keeps only a small mark
// where each one is, and the comments are shown in a column on the right, at
// the height of their mark: one line each, the whole text with a click, where
// they can be changed or removed. New comments are written there too.
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { t, kbd } from '../i18n/i18n.js'
import { icon } from '../ui/icons.js'

const COMMENT = /^\s*<!--([\s\S]*?)-->\s*$/
const GAP = 6 // px between two comments of the column

/** The text of an HTML comment ("<!-- a -->" → "a"), or null if it is not one. */
export function commentText(html) {
  const m = COMMENT.exec(html || '')
  return m ? m[1].trim() : null
}

/**
 * The HTML comment for a text. A comment ends at the first "-->": those in the
 * text are kept apart by a space. A comment inside a paragraph stays on one
 * line (a new line inside a paragraph could start a list or a heading).
 * @param {string} text
 * @param {{ inline?: boolean, original?: string }} [o] the comment it replaces,
 *   whose spacing ("<!--a-->" or "<!-- a -->") is kept
 * @returns {string} '' for an empty text
 */
export function writeComment(text, { inline = false, original = '' } = {}) {
  let body = String(text || '').replace(/\r\n?/g, '\n')
  if (inline) body = body.replace(/\s*\n\s*/g, ' ')
  body = body.trim().replace(/--(!?)>/g, '--$1 >')
  if (!body) return ''
  if (body.includes('\n')) return `<!--\n${body}\n-->`
  const tight = /^<!--\S/.test(original.trim()) && /\S-->$/.test(original.trim()) && /^[^>-]/.test(body) && !/-$/.test(body)
  return tight ? `<!--${body}-->` : `<!-- ${body} -->`
}

/** The comments of a document, in order: { pos, inline, text, source }. */
export function collectComments(doc) {
  const out = []
  doc.descendants((node, pos) => {
    const name = node.type.name
    if (name === 'htmlInline') {
      const text = commentText(node.attrs.html)
      if (text != null) out.push({ pos, inline: true, text, source: node.attrs.html || '' })
      return false
    }
    if (name === 'mdRaw') {
      const text = node.attrs.kind === 'comment' ? commentText(node.attrs.source) : null
      // (an empty comment between two lists only keeps them apart: not a note)
      if (text) out.push({ pos, inline: false, text, source: node.attrs.source || '' })
      return false
    }
    return !node.isLeaf
  })
  return out
}

/**
 * Where a new comment goes, for a selection: after the selected text, in the
 * paragraph (an inline comment), unless it would start a line of the file — a
 * line that starts with "<!--" is a block of HTML, which would take the rest of
 * the line with it. At the start of a paragraph of the document the comment is
 * a block before it; in a list, a quote or after a line break it goes after
 * the first word. In a block of code, or with a block selected, it is a block
 * after it.
 * @returns {{ pos: number, inline: boolean }}
 */
export function placeComment(state) {
  const sel = state.selection
  if (sel instanceof NodeSelection && !sel.node.isInline) return { pos: sel.to, inline: false }
  let pos = sel.to
  const $pos = state.doc.resolve(pos)
  const parent = $pos.parent
  if (!parent.isTextblock) return { pos, inline: false }
  if (parent.type.spec.code) return { pos: $pos.after(), inline: false }
  let inCell = false
  for (let d = $pos.depth - 1; d > 0; d--) if (/^table(Cell|Header)$/.test($pos.node(d).type.name)) inCell = true
  if (inCell || parent.type.name !== 'paragraph') return { pos, inline: true }
  const before = $pos.nodeBefore
  const lineStart = $pos.parentOffset === 0 || (before && /^(hardBreak|softBreak)$/.test(before.type.name))
  // a cursor inside a word: the comment goes after the word
  if (!lineStart && sel.empty) {
    const letter = /[\p{L}\p{N}_'’-]/u
    const prev = $pos.parent.textBetween(Math.max(0, $pos.parentOffset - 1), $pos.parentOffset, '\n', '￼')
    if (letter.test(prev)) {
      const rest = $pos.parent.textBetween($pos.parentOffset, $pos.parent.content.size, '\n', '￼')
      pos += /^[\p{L}\p{N}_'’-]*/u.exec(rest)[0].length
    }
  }
  if (!lineStart) return { pos, inline: true }
  // an empty paragraph, or the start of one at the top of the document: a block before it
  if ($pos.depth === 1 && ($pos.parentOffset === 0 || !parent.content.size)) return { pos: $pos.before(), inline: false }
  if (!parent.content.size) return { pos: $pos.before(), inline: false }
  const rest = parent.textBetween($pos.parentOffset, parent.content.size, '\n', (leaf) =>
    /^(hardBreak|softBreak)$/.test(leaf.type.name) ? '\n' : '￼',
  )
  return { pos: pos + /^\S*/.exec(rest)[0].length, inline: true }
}

/** Inserts a comment as placeComment() says; returns the transaction, or null. */
export function insertComment(state, place, text) {
  const { schema } = state
  try {
    if (place.inline) {
      const html = writeComment(text, { inline: true })
      if (!html) return null
      return state.tr.insert(place.pos, schema.nodes.htmlInline.create({ html }))
    }
    const source = writeComment(text)
    if (!source) return null
    return state.tr.insert(place.pos, schema.nodes.mdRaw.create({ source, kind: 'comment' }))
  } catch {
    return null
  }
}

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

// ---------------------------------------------------------------- the column

export class CommentRail {
  /**
   * @param {object} p
   * @param {HTMLElement} p.pane the scrolling pane of the visual editor
   * @param {import('@tiptap/core').Editor} p.editor
   * @param {import('./pages.js').PageView} p.pages
   * @param {() => boolean} [p.readOnly]
   * @param {(message: string) => void} [p.notify]
   */
  constructor({ pane, editor, pages, readOnly, notify, onInput }) {
    this.pane = pane
    this.editor = editor
    this.pages = pages
    this.readOnly = readOnly || (() => false)
    this.notify = notify || (() => {})
    this.onInput = onInput || (() => {})
    this.enabled = false
    this.visible = false // shown now (enabled, visual editor, some comments)
    this.entries = []
    this.cards = []
    this.editing = null // { pos, inline, source, card, input } or, for a new one, { draft: true, place, … }
    this.hover = -1
    this.frame = 0
    this.rail = el('aside', 'comment-rail')
    this.rail.setAttribute('aria-label', t('Commenti'))
    this.rail.hidden = true
    pane.appendChild(this.rail)
    this.observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.schedule()) : null
    editor.on('transaction', ({ transaction }) => {
      // a comment being written follows the text that changes around it
      if (transaction.docChanged && this.editing) {
        const e = this.editing
        if (e.draft) e.place = { ...e.place, pos: transaction.mapping.map(e.place.pos) }
        else {
          const r = transaction.mapping.mapResult(e.pos)
          if (r.deleted) this.finish(false)
          else e.pos = r.pos
        }
      }
      if (this.enabled) this.schedule()
    })
    const dom = editor.view.dom
    dom.addEventListener('mouseover', (e) => this.hoverAnchor(e.target))
    dom.addEventListener('mouseleave', () => this.setHover(null))
    this.hoverCard = null
    this.hoverAnchorEl = null
  }

  /** Comments in the margin on or off (off: they are shown in the text, as written). */
  setEnabled(on) {
    if (on === this.enabled) return
    this.enabled = on
    this.pane.classList.toggle('comments-in-margin', on)
    if (this.observer) {
      if (on) {
        this.observer.observe(this.pane)
        this.observer.observe(this.editor.view.dom)
      } else this.observer.disconnect()
    }
    if (!on) this.finish(true)
    this.update()
  }

  // at the next frame (or soon, when frames are slowed down: a window in the background)
  schedule() {
    if (this.frame) return
    const run = () => {
      cancelAnimationFrame(this.frame)
      clearTimeout(this.timer)
      this.frame = 0
      this.update()
    }
    this.frame = requestAnimationFrame(run)
    this.timer = setTimeout(run, 150)
  }

  /** Writes into the document the comment being edited (before saving, a change of view…). */
  commit() {
    if (this.editing) this.finish(true)
  }

  /** Another document is in the editor: what was being written belonged to the old one. */
  reset() {
    this.editing = null
    this.schedule()
  }

  hasPending() {
    return !!this.editing && this.editing.input.value.trim() !== (this.editing.draft ? '' : this.editing.text)
  }

  // ------------------------------------------------------------ commands

  /** A new comment at the cursor (after the selected text). */
  create() {
    if (!this.enabled || this.readOnly()) return false
    this.commit()
    const place = placeComment(this.editor.state)
    this.editing = { draft: true, place, inline: place.inline, text: '' }
    this.update()
    this.editing?.input?.focus()
    return true
  }

  /** Opens the comment at a position of the document for editing. */
  edit(pos) {
    if (!this.enabled || this.readOnly()) return false
    const entry = this.entries.find((x) => x.pos === pos)
    if (!entry) return false
    this.commit()
    this.select(entry.pos)
    this.editing = { pos: entry.pos, inline: entry.inline, source: entry.source, text: entry.text }
    this.update()
    const input = this.editing?.input
    if (input) {
      input.focus()
      input.setSelectionRange(input.value.length, input.value.length)
    }
    return true
  }

  remove(pos) {
    if (this.readOnly()) return
    const { state, view } = this.editor
    const node = state.doc.nodeAt(pos)
    if (!node) return
    const tr = state.tr.delete(pos, pos + node.nodeSize)
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size))))
    view.dispatch(tr)
    view.focus()
  }

  /** Selects a comment's mark in the text (the column shows it open). */
  select(pos) {
    const { state, view } = this.editor
    try {
      view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)))
    } catch {
      /* not selectable */
    }
  }

  finish(apply) {
    const e = this.editing
    if (!e) return
    this.editing = null
    const value = e.input ? e.input.value : e.text
    const { state, view } = this.editor
    if (apply && !this.readOnly()) {
      if (e.draft) {
        const tr = insertComment(state, e.place, value)
        if (tr) {
          // the cursor goes back to the text, after the new comment
          const after = e.place.pos + tr.doc.nodeAt(e.place.pos).nodeSize
          view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(after))).scrollIntoView())
        } else if (value.trim()) this.notify(t('Qui non si può aggiungere un commento.'))
      } else if (value.trim() !== e.text) {
        const node = state.doc.nodeAt(e.pos)
        if (node) {
          if (!value.trim()) view.dispatch(state.tr.delete(e.pos, e.pos + node.nodeSize))
          else if (e.inline) view.dispatch(state.tr.setNodeMarkup(e.pos, undefined, { ...node.attrs, html: writeComment(value, { inline: true, original: e.source }) }))
          else view.dispatch(state.tr.setNodeMarkup(e.pos, undefined, { ...node.attrs, source: writeComment(value, { original: e.source }) }))
        }
      }
    }
    this.update()
    if (!this.pane.hidden) view.focus()
  }

  // ------------------------------------------------------------ hover

  // the mark in the text and the card of the same comment light up together
  hoverAnchor(target) {
    if (!this.visible) return
    const anchor = target.closest && target.closest('.md-html-inline[data-tag="comment"], .md-raw[data-kind="comment"]')
    if (!anchor) return this.setHover(null)
    this.setHover(this.cards.find((c) => c.mdEntry && this.anchorDom(c.mdEntry) === anchor) || null)
  }

  setHover(card) {
    if (card === this.hoverCard) return
    if (this.hoverCard) this.hoverCard.classList.remove('is-hover')
    if (this.hoverAnchorEl) this.hoverAnchorEl.classList.remove('is-comment-hover')
    this.hoverCard = card
    this.hoverAnchorEl = card && card.mdEntry ? this.anchorDom(card.mdEntry) : null
    if (card) card.classList.add('is-hover')
    if (this.hoverAnchorEl) this.hoverAnchorEl.classList.add('is-comment-hover')
  }

  anchorDom(entry) {
    if (!entry) return null
    try {
      const dom = this.editor.view.nodeDOM(entry.pos)
      return dom && dom.nodeType === 1 ? dom : null
    } catch {
      return null
    }
  }

  // ------------------------------------------------------------ layout

  railWidth() {
    return Math.round(Math.max(200, Math.min(300, this.pane.clientWidth * 0.26)))
  }

  update() {
    const view = this.editor.view
    if (!view || view.isDestroyed) return
    this.entries = this.enabled ? collectComments(view.state.doc) : []
    const draft = this.editing && this.editing.draft ? this.editing : null
    const shown = this.enabled && !!this.pane.clientWidth && (this.entries.length > 0 || !!draft)
    if (shown !== this.visible) {
      this.visible = shown
      this.rail.hidden = !shown
      this.pane.classList.toggle('has-comment-rail', shown)
    }
    this.setHover(null)
    const width = shown ? this.railWidth() : 0
    if (shown) this.pane.style.setProperty('--rail-w', width + 'px')
    else this.pane.style.removeProperty('--rail-w')
    this.pages.setReserve?.(width)
    if (!shown) {
      this.rail.replaceChildren()
      this.cards = []
      return
    }
    this.render(draft)
    this.position(draft)
  }

  // the cards, one per comment (the one being written keeps its own)
  render(draft) {
    const sel = this.editor.state.selection
    const selected = sel instanceof NodeSelection ? sel.from : -1
    const readOnly = this.readOnly()
    const items = this.entries.map((entry) => ({ entry }))
    if (draft) {
      // the new comment, among the others in the order of the text
      let i = items.findIndex((x) => x.entry.pos >= draft.place.pos)
      if (i < 0) i = items.length
      items.splice(i, 0, { draft })
    }
    const cards = []
    for (const item of items) {
      const editing = item.draft || (this.editing && !this.editing.draft && this.editing.pos === item.entry.pos ? this.editing : null)
      let card
      if (editing) {
        card = editing.card || this.editorCard(editing)
      } else {
        card = this.cards.find((c) => c.mdEntry && !c.mdUsed && c.mdEntry.text === item.entry.text && c.mdEntry.inline === item.entry.inline) || el('div', 'cm-card')
        if (!card.mdBuilt) this.buildCard(card)
        card.mdUsed = true
        card.mdEntry = item.entry
        card.querySelector('.cm-text').textContent = item.entry.text
        card.classList.toggle('is-active', item.entry.pos === selected)
        card.classList.toggle('is-block', !item.entry.inline)
        card.querySelector('.cm-actions').hidden = readOnly
      }
      cards.push(card)
    }
    for (const c of cards) c.mdUsed = false
    this.cards = cards
    // (the cards already in place stay: a card moved in the page loses its focus)
    const kids = this.rail.children
    if (kids.length !== cards.length || cards.some((c, i) => kids[i] !== c)) this.rail.replaceChildren(...cards)
  }

  buildCard(card) {
    card.mdBuilt = true
    const text = el('div', 'cm-text')
    const actions = el('div', 'cm-actions')
    const edit = el('button', 'cm-btn')
    edit.type = 'button'
    edit.title = t('Modifica commento')
    edit.innerHTML = icon('pencil', 14)
    const del = el('button', 'cm-btn')
    del.type = 'button'
    del.title = t('Elimina commento')
    del.innerHTML = icon('trash', 14)
    actions.append(edit, del)
    card.append(text, actions)
    card.addEventListener('mousedown', (e) => {
      if (!e.target.closest('button')) e.preventDefault()
    })
    card.addEventListener('click', (e) => {
      const entry = card.mdEntry
      if (!entry) return
      if (e.target.closest('.cm-btn') === edit) return this.edit(entry.pos)
      if (e.target.closest('.cm-btn') === del) return this.remove(entry.pos)
      this.select(entry.pos)
    })
    card.addEventListener('dblclick', () => card.mdEntry && this.edit(card.mdEntry.pos))
    card.addEventListener('mouseenter', () => this.setHover(card))
    card.addEventListener('mouseleave', () => this.setHover(null))
  }

  editorCard(editing) {
    const card = el('div', 'cm-card is-active is-editing')
    const input = el('textarea', 'cm-input')
    input.value = editing.text || ''
    input.placeholder = t('Scrivi un commento…')
    input.rows = 3
    input.spellcheck = true
    const bar = el('div', 'cm-bar')
    const hint = el('span', 'cm-hint', t('{apply} per applicare, {cancel} per annullare', { apply: kbd('Ctrl+Invio'), cancel: kbd('Esc') }))
    const cancel = el('button', 'btn small', t('Annulla'))
    const ok = el('button', 'btn small btn-primary', t('Applica'))
    cancel.type = ok.type = 'button'
    bar.append(hint, cancel, ok)
    card.append(input, bar)
    const fit = () => {
      input.style.height = 'auto'
      input.style.height = Math.min(input.scrollHeight + 2, 320) + 'px'
      this.schedule()
    }
    input.addEventListener('input', () => {
      fit()
      this.onInput()
    })
    requestAnimationFrame(fit)
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        this.finish(false)
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (editing.inline && !e.shiftKey))) {
        // a comment inside a paragraph is one line: Enter applies it
        e.preventDefault()
        this.finish(true)
      }
    })
    ok.addEventListener('click', () => this.finish(true))
    cancel.addEventListener('click', () => this.finish(false))
    editing.card = card
    editing.input = input
    return card
  }

  // the height of each card: that of its mark in the text, or lower when the
  // card above takes the room; the card that is open stays at its mark
  position(draft) {
    const paneRect = this.pane.getBoundingClientRect()
    const scrollTop = this.pane.scrollTop
    const top = (y) => y - paneRect.top + scrollTop
    const wanted = []
    let active = -1
    this.cards.forEach((card, i) => {
      let y = null
      if (card === draft?.card) {
        y = this.coordsTop(draft.place.pos)
        active = i
      } else {
        const entry = card.mdEntry || (this.editing && !this.editing.draft && card === this.editing.card ? { pos: this.editing.pos } : null)
        if (entry) y = this.anchorTop(entry.pos)
        if (card.classList.contains('is-active')) active = i
      }
      wanted.push(y == null ? (wanted.length ? wanted[wanted.length - 1] : 0) : top(y))
    })
    const heights = this.cards.map((c) => c.offsetHeight)
    const tops = wanted.slice()
    const down = (from) => {
      for (let i = Math.max(1, from); i < tops.length; i++) tops[i] = Math.max(wanted[i], tops[i - 1] + heights[i - 1] + GAP)
    }
    if (active >= 0) {
      tops[active] = wanted[active]
      for (let i = active + 1; i < tops.length; i++) tops[i] = Math.max(wanted[i], tops[i - 1] + heights[i - 1] + GAP)
      for (let i = active - 1; i >= 0; i--) tops[i] = Math.min(wanted[i], tops[i + 1] - heights[i] - GAP)
      if (tops[0] < 0) {
        tops[0] = Math.max(0, wanted[0])
        down(1)
      }
    } else {
      tops[0] = Math.max(0, tops[0] ?? 0)
      down(1)
    }
    this.cards.forEach((card, i) => (card.style.top = Math.round(tops[i]) + 'px'))
    // the column, right of the text (of the sheet in the page view)
    const page = this.pane.classList.contains('is-paged') ? this.pane.querySelector('.page-holder') : this.pane.querySelector('.page')
    const right = page ? page.getBoundingClientRect().right - paneRect.left + this.pane.scrollLeft : 0
    const inset = this.pane.classList.contains('is-paged') ? 12 : -24
    this.rail.style.left = Math.round(right + inset) + 'px'
    this.rail.style.width = this.railWidth() - 16 + 'px'
  }

  // top of the mark of a comment, on screen; null when it is not laid out
  anchorTop(pos) {
    const dom = this.anchorDom({ pos })
    if (dom) {
      const r = dom.getBoundingClientRect()
      if (r.width || r.height || r.top) return r.top
    }
    return this.coordsTop(pos)
  }

  coordsTop(pos) {
    const view = this.editor.view
    for (const p of [pos, pos + 1]) {
      try {
        const c = view.coordsAtPos(Math.min(p, view.state.doc.content.size))
        if (c && (c.top || c.bottom)) return c.top
      } catch {
        /* outside the document */
      }
    }
    return null
  }
}
