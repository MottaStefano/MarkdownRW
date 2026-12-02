// "Page view" of the visual editor: the document on sheets of the size chosen
// for the PDF, one under the other, with the same page breaks as the print.
//
// The pages are not computed here. In this view the editor is laid out by the
// browser as one column of fixed height that goes on in a new row when it is
// full (CSS multi-column with column-wrap): the engine that divides the pages
// of the PDF is the one that decides where each page ends on screen. This
// module gives it the sizes, draws the sheets behind the text, keeps the count
// and scales down the tables that are wider than the page (as the print does).
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { resolvePdfGeometry, DEFAULT_PDF_OPTIONS, PAGE_SIZES } from '../ui/dialogs.js'
import { fitWide, innerWidth } from '../print/fit.js'
import { pdfPageBox } from '../print/geometry.js'
import { renderMarkdown, enhance } from '../markdown/render.js'
import { t } from '../i18n/i18n.js'

export const SHEET_GAP = 16 // px between two sheets, at 100%
// The sheet is drawn on the grid of the layout engine (1/64 px), so that its
// edges and those of the text stay aligned on any number of pages.
const grid = (px) => Math.floor(px * 64) / 64

const SHEET_VARS = ['--sheet-w', '--sheet-h', '--sheet-top', '--sheet-right', '--sheet-bottom', '--sheet-left', '--sheet-content-h', '--sheet-row-gap', '--sheet-font-size']

/**
 * Sizes of the sheet in CSS pixels, from the options of the PDF export: the
 * text area is the one the PDF really has (print/geometry.js).
 * @param {object} [options] as DEFAULT_PDF_OPTIONS
 */
export function sheetGeometry(options) {
  const o = { ...DEFAULT_PDF_OPTIONS, ...(options || {}) }
  const box = pdfPageBox(resolvePdfGeometry(o))
  const width = grid(box.width)
  const height = grid(box.height)
  const { top, left, contentWidth, contentHeight } = box
  const right = Math.max(0, width - left - contentWidth)
  const bottom = Math.max(0, height - top - contentHeight)
  const size = PAGE_SIZES.find((s) => s.id === o.pageSize) || PAGE_SIZES[0]
  const sizeName = size.id === 'custom' ? t('Personalizzato') : size.label.replace(/\s*\(.*$/, '')
  return {
    width,
    height,
    top,
    right,
    bottom,
    left,
    contentWidth,
    contentHeight,
    rowGap: bottom + SHEET_GAP + top, // from the last line of a page to the first of the next
    pitch: height + SHEET_GAP, // from the top of a sheet to the top of the next
    fontSize: Number(o.fontSize) || 11,
    serif: o.font === 'serif',
    numbers: !!o.pageNumbers,
    title: !!o.headerTitle,
    frontMatter: !!o.frontMatter,
    label: o.landscape ? t('{size} orizzontale', { size: sizeName }) : sizeName,
  }
}

/** Number of pages of a column of the given height. */
export function pageCount(columnHeight, geometry) {
  const row = geometry.contentHeight + geometry.rowGap
  return Math.max(1, Math.round((columnHeight + geometry.rowGap) / row))
}

// ---------------------------------------------------------------- decorations (scaled tables)

export const pagesKey = new PluginKey('mdPages')

const NONE = { set: DecorationSet.empty, key: '' }

export const PageDecorations = Extension.create({
  name: 'mdPages',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: pagesKey,
        state: {
          init: () => NONE,
          apply(tr, value) {
            const meta = tr.getMeta(pagesKey)
            if (meta) return meta
            return tr.docChanged && value.set !== DecorationSet.empty ? { set: value.set.map(tr.mapping, tr.doc), key: value.key } : value
          },
        },
        props: {
          decorations(state) {
            const { set } = pagesKey.getState(state)
            // The block that holds the cursor shows what the paper does not: the
            // code of a diagram, the empty paragraph the editor keeps at the end
            // of the document, the empty line after a line break at the end of a
            // paragraph (styles/pages.css). Elsewhere they take no room.
            const $head = state.selection.$head
            if ($head.depth < 1 || !$head.parent.isTextblock) return set
            const pos = $head.before($head.depth)
            return set.add(state.doc, [Decoration.node(pos, pos + $head.parent.nodeSize, { class: 'has-cursor' })])
          },
        },
      }),
    ]
  },
})

// On paper two spaces in a row are one (the editor shows them all, so that the
// cursor can stand between them): the page view takes the room of the others
// away, or a line could end elsewhere. Spaces inside `code` are kept, as in the
// print; a tag that is not shown between two spaces does not keep them apart.
const HIDDEN_TAG = '\u0001'

export function extraSpaces(doc) {
  const ranges = []
  const key = []
  let block = 0
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    block++
    if (node.type.spec.code || !node.childCount) return false
    let text = ''
    node.forEach((child) => {
      if (child.isText) text += child.marks.some((m) => m.type.name === 'code') ? 'x'.repeat(child.text.length) : child.text
      else if (child.type.name === 'htmlInline' && !/^<(br|img)\b/i.test(String(child.attrs.html || '').trim())) text += HIDDEN_TAG
      else text += '￼'.repeat(child.nodeSize)
    })
    if (text.indexOf(' ') < 0) return false
    const run = / (?:\u0001* )+/g
    let m
    while ((m = run.exec(text))) {
      // every space of the run but the first
      for (let i = 1; i < m[0].length; i++) {
        if (m[0][i] !== ' ') continue
        const from = pos + 1 + m.index + i
        const last = ranges[ranges.length - 1]
        if (last && last[1] === from) last[1] = from + 1
        else ranges.push([from, from + 1])
        key.push(block + ':' + (m.index + i))
      }
    }
    return false
  })
  return { ranges, key: key.join(' ') }
}

// ---------------------------------------------------------------- the view

export class PageView {
  /**
   * @param {object} p
   * @param {HTMLElement} p.pane the scrolling pane of the visual editor
   * @param {import('@tiptap/core').Editor} p.editor
   * @param {() => void} [p.onChange] the number of pages or the scale changed
   */
  constructor({ pane, editor, onChange }) {
    this.pane = pane
    this.holder = pane.querySelector('.page-holder')
    this.sheets = pane.querySelector('.page-sheets')
    this.editor = editor
    this.onChange = onChange
    this.geometry = null
    this.zoom = 1
    this.title = ''
    this.count = 0
    this.scale = 1
    this.frame = 0
    this.fitTimer = null
    this.sheetsKey = ''
    this.fitContext = ''
    this.dpr = 0
    this.notesSource = null
    this.notesHtml = ''
    this.notesKey = ''
    this.notesVersion = 0
    this.fits = new WeakMap() // table node or element → its scale (false: it fits as it is)
    this.reserve = 0
    this.observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.schedule()) : null
    this.onLoad = () => {
      // an image arrived: the tables that hold one may be wider now
      this.fits = new WeakMap()
      this.scheduleFit(60)
    }
  }

  get enabled() {
    return !!this.geometry
  }

  /** Room kept free on the right of the sheet (the column of the comments), in px. */
  setReserve(px) {
    if (px === this.reserve) return
    this.reserve = px
    this.schedule()
  }

  /**
   * @param {object|null} options options of the PDF export; null turns the page view off
   * @param {{ zoom?: number, title?: string }} [more] zoom chosen by the user (1 = real size), title of the document
   */
  configure(options, { zoom = 1, title = '' } = {}) {
    const was = this.enabled
    const g = (this.geometry = options ? sheetGeometry(options) : null)
    this.zoom = zoom || 1
    this.title = title
    const dom = this.editor.view.dom
    const style = this.pane.style
    this.pane.classList.toggle('is-paged', !!g)
    this.pane.classList.toggle('font-serif', !!g && g.serif)
    this.pane.classList.toggle('prints-frontmatter', !!g && g.frontMatter)
    if (!g) {
      for (const name of [...SHEET_VARS, '--sheet-zoom', '--sheet-scale', '--holder-w', '--holder-h']) style.removeProperty(name)
      this.dpr = 0
      if (was) {
        if (this.observer) this.observer.disconnect()
        dom.removeEventListener('load', this.onLoad, true)
      }
      cancelAnimationFrame(this.frame)
      clearTimeout(this.fitTimer)
      this.frame = 0
      this.count = 0
      this.scale = 1
      this.sheetsKey = ''
      this.sheets.textContent = ''
      this.fits = new WeakMap()
      this.fitContext = ''
      this.clearDirectFits()
      this.setDecorations(NONE)
      if (was) this.onChange?.()
      return
    }
    const values = [g.width, g.height, g.top, g.right, g.bottom, g.left, g.contentHeight, g.rowGap]
    SHEET_VARS.forEach((name, i) => style.setProperty(name, i < values.length ? values[i] + 'px' : g.fontSize + 'pt'))
    if (!was) {
      if (this.observer) {
        this.observer.observe(dom)
        this.observer.observe(this.pane)
      }
      dom.addEventListener('load', this.onLoad, true)
    }
    this.layout()
    this.refresh()
  }

  /** The document changed (typing, a new file): tables and footnotes are checked again. */
  docChanged() {
    if (this.enabled) this.scheduleFit()
  }

  /** Title printed at the top of every page (when the PDF options ask for it). */
  setTitle(title) {
    if (title === this.title) return
    this.title = title
    this.schedule()
  }

  schedule() {
    if (this.frame || !this.enabled) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.layout()
    })
  }

  scheduleFit(delay = 200) {
    clearTimeout(this.fitTimer)
    this.fitTimer = setTimeout(() => this.refresh(), delay)
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    clearTimeout(this.fitTimer)
    if (this.observer) this.observer.disconnect()
  }

  // Sheets, scale and size of the scrolling area, from the height of the column
  layout() {
    const g = this.geometry
    const view = this.editor.view
    if (!g || !view || view.isDestroyed) return
    // not shown (another view is open): the sizes are not known now
    if (!this.pane.clientWidth) return
    const style = this.pane.style
    // The sheet is laid out as on a screen at 100%, whatever the scaling of the
    // display (125%, 150%...): at other scales the browser rounds borders and
    // lines to other sizes, and the pages would not end where they end on paper.
    // The whole sheet is then enlarged to its size on this screen.
    const dpr = window.devicePixelRatio || 1
    if (dpr !== this.dpr) {
      this.dpr = dpr
      style.setProperty('--sheet-zoom', String(1 / dpr))
    }
    const count = pageCount(view.dom.offsetHeight, g)
    // 100% is the real size, or the width of the window when the sheet is wider
    // (two pixels to spare: a sheet exactly as wide as the pane would show a
    // horizontal scroll bar for a fraction of a pixel)
    const scale = Math.max(0.2, this.zoom * Math.min(1, (innerWidth(this.pane) - 2 - this.reserve) / g.width))
    const stack = count * g.height + (count - 1) * SHEET_GAP
    style.setProperty('--sheet-scale', String(scale * dpr))
    style.setProperty('--holder-w', g.width * scale + 'px')
    style.setProperty('--holder-h', stack * scale + 'px')
    const key = [count, g.pitch, g.numbers, g.title ? this.title : ''].join('|')
    if (key !== this.sheetsKey) {
      this.sheetsKey = key
      this.drawSheets(count)
    }
    const changed = count !== this.count || scale !== this.scale
    this.count = count
    this.scale = scale
    if (changed) this.onChange?.()
  }

  drawSheets(count) {
    const g = this.geometry
    const box = this.sheets
    while (box.children.length > count) box.lastChild.remove()
    for (let i = 0; i < count; i++) {
      let sheet = box.children[i]
      if (!sheet) {
        sheet = document.createElement('div')
        sheet.className = 'sheet'
        const head = document.createElement('div')
        head.className = 'sheet-head'
        const foot = document.createElement('div')
        foot.className = 'sheet-foot'
        sheet.append(head, foot)
        box.appendChild(sheet)
      }
      sheet.style.top = i * g.pitch + 'px'
      sheet.firstChild.textContent = g.title ? this.title : ''
      sheet.lastChild.textContent = g.numbers ? t('Pagina {n} di {count}', { n: i + 1, count }) : ''
    }
  }

  /** The page (from 1) shown at the given height of the pane (0 = top, 1 = bottom). */
  pageInView(at = 0.4) {
    const g = this.geometry
    if (!g || !this.count) return 0
    const top = this.holder.getBoundingClientRect().top - this.pane.getBoundingClientRect().top
    const y = this.pane.clientHeight * at - top
    return Math.max(1, Math.min(this.count, Math.floor(y / (g.pitch * this.scale)) + 1))
  }

  /** The page (from 1) of a document position. */
  pageOfPos(pos) {
    const g = this.geometry
    if (!g || !this.count) return 0
    try {
      const c = this.editor.view.coordsAtPos(pos)
      const top = this.holder.getBoundingClientRect().top
      return Math.max(1, Math.min(this.count, Math.floor(((c.top + c.bottom) / 2 - top) / (g.pitch * this.scale)) + 1))
    } catch {
      return 0
    }
  }

  setDecorations(value) {
    const view = this.editor.view
    if (!view || view.isDestroyed) return
    const now = pagesKey.getState(view.state)
    // (a table replaced as a whole loses its decoration: the number is checked too)
    if (now.key === value.key && now.set.find().length === value.set.find().length) return
    view.dispatch(view.state.tr.setMeta(pagesKey, value).setMeta('addToHistory', false))
  }

  // What the page view adds to the document as it is on screen (nothing is
  // written in the text).
  // A table or a formula wider than the text area would go out of the sheet: it
  // is scaled down as the PDF export does (print/fit.js). The scale is found on
  // a copy, so that nothing in the editor is touched while measuring; what did
  // not change is not measured again.
  refresh() {
    const g = this.geometry
    const view = this.editor.view
    if (!g || !view || view.isDestroyed || !this.pane.clientWidth) return
    const context = [g.contentWidth, g.fontSize, g.serif].join('|')
    if (context !== this.fitContext) {
      this.fitContext = context
      this.fits = new WeakMap()
      this.clearDirectFits()
    }
    let probe = null
    // the scale for an element of the editor, where it is (less room in a list or in a quote)
    const measure = (el) => {
      if (!probe) {
        probe = document.createElement('div')
        probe.className = 'markdown-body md-editor md-measure'
        probe.setAttribute('aria-hidden', 'true')
        view.dom.parentElement.appendChild(probe)
      }
      const outer = el.closest('.tableWrapper') || el
      const available = outer.parentElement ? innerWidth(outer.parentElement) : g.contentWidth
      probe.style.width = available + 'px'
      const copy = el.cloneNode(true)
      copy.classList.remove('is-fitted')
      copy.removeAttribute('data-page-fit')
      probe.replaceChildren(copy)
      return fitWide(copy, available) || false
    }
    // tables of the document: a decoration on the node
    let index = 0
    const decorations = []
    const parts = []
    view.state.doc.descendants((node, pos) => {
      if (node.type.name !== 'table') return !node.isTextblock && !node.isAtom
      index++
      let fit = this.fits.get(node)
      if (fit === undefined) {
        const dom = view.nodeDOM(pos)
        const table = dom && dom.nodeType === 1 ? (dom.matches('table') ? dom : dom.querySelector('table')) : null
        if (!table) return false
        fit = measure(table)
        this.fits.set(node, fit)
      }
      if (fit) {
        decorations.push(Decoration.node(pos, pos + node.nodeSize, { style: `zoom: ${fit.zoom}`, class: fit.wrap ? 'is-fitted wrap-anywhere' : 'is-fitted' }))
        parts.push(index, fit.zoom, fit.wrap ? 1 : 0)
      }
      return false
    })
    // formulas and what is inside protected blocks (HTML tables…): drawn by the
    // editor's own views, which leave their content alone: the scale is set on them
    for (const el of view.dom.querySelectorAll('.md-math-block .katex-display, .md-raw-body table, .md-raw-body .katex-display')) {
      if (this.fits.has(el)) continue
      const fit = measure(el)
      this.fits.set(el, fit)
      if (fit) {
        el.style.zoom = String(fit.zoom)
        el.classList.toggle('wrap-anywhere', fit.wrap)
        el.setAttribute('data-page-fit', '')
      }
    }
    if (probe) probe.remove()
    const notes = this.footnotes(view.state.doc)
    if (notes) {
      decorations.push(notes.decoration)
      parts.push('notes', notes.key)
    }
    const spaces = extraSpaces(view.state.doc)
    if (spaces.ranges.length) {
      for (const [from, to] of spaces.ranges) decorations.push(Decoration.inline(from, to, { class: 'md-space-extra' }))
      parts.push('spaces', spaces.key)
    }
    this.setDecorations(decorations.length ? { set: DecorationSet.create(view.state.doc, decorations), key: parts.join(',') } : NONE)
  }

  // Scales set directly on elements (see refresh) are removed: the page view is
  // being turned off, or the size of the page changed.
  clearDirectFits() {
    for (const el of this.editor.view.dom.querySelectorAll('[data-page-fit]')) {
      el.style.zoom = ''
      el.classList.remove('wrap-anywhere')
      el.removeAttribute('data-page-fit')
    }
  }

  // Footnotes are printed at the end of the document, numbered in the order in
  // which they are cited: the page view shows them there too (where each one is
  // written only a mark is left, as for the other things that are not on paper).
  footnotes(doc) {
    const defs = []
    doc.forEach((node) => {
      if (node.type.name === 'mdRaw' && node.attrs.kind === 'footnote') defs.push(node.attrs.source || '')
    })
    if (!defs.length) return null
    const refs = []
    doc.descendants((node) => {
      if (node.type.name === 'footnoteRef') refs.push(node.attrs.label)
      return !node.isAtom
    })
    if (!refs.length) return null
    const source = refs.map((label) => `[^${label}]`).join(' ') + '\n\n' + defs.join('\n\n')
    if (source !== this.notesSource) {
      const box = document.createElement('div')
      box.innerHTML = renderMarkdown(source, { frontMatter: 'hide' })
      const section = box.querySelector('section.footnotes')
      const rule = box.querySelector('hr.footnotes-sep')
      this.notesSource = source
      this.notesHtml = section ? (rule ? rule.outerHTML : '') + section.outerHTML : ''
      this.notesKey = 'n' + ++this.notesVersion
    }
    const html = this.notesHtml
    if (!html) return null
    const toDOM = () => {
      const el = document.createElement('div')
      el.className = 'md-footnotes'
      el.contentEditable = 'false'
      el.innerHTML = html
      enhance(el)
      return el
    }
    return { key: this.notesKey, decoration: Decoration.widget(doc.content.size, toDOM, { side: 1, key: this.notesKey, ignoreSelection: true }) }
  }
}
