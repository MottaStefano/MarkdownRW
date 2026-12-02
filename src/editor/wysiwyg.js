// Visual (WYSIWYG) editor: TipTap + markdown round-trip with block preservation.
import { Editor, Extension, getMarkRange } from '@tiptap/core'
import { EditorState, Selection, NodeSelection } from '@tiptap/pm/state'
import { Slice, Fragment } from '@tiptap/pm/model'
import { TableMap, selectionCell } from '@tiptap/pm/tables'
import { createExtensions } from './extensions.js'
import { createNodeViews, commitOpenRawEditors, hasOpenRawEditors } from './nodeviews.js'
import { SearchExtension, setSearchQuery, clearSearch, searchStep, searchReplace, searchReplaceAll } from './search.js'
import { PageDecorations } from './pages.js'
import { markdownToDoc } from '../markdown/parse.js'
import { docToMarkdown, docToMarkdownWithMap, serializeFragment } from '../markdown/serialize.js'
import { markdownToPlainText } from '../markdown/text-io.js'
import { t } from '../i18n/i18n.js'

const MARKDOWN_HINT = /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s|>\s?|```|~~~|\|.*\|\s*$|\$\$)|\*\*[^*\n]+\*\*|__[^_\n]+__|\[[^\]\n]+\]\([^)\n]+\)|!\[[^\]\n]*\]\(|`[^`\n]+`|~~[^~\n]+~~/

const LARGE_DOCUMENT = 2000 // top-level blocks

export class WysiwygEditor {
  constructor(el, { scrollEl, hooks = {} }) {
    this.hooks = hooks
    this.scrollEl = scrollEl
    this.meta = null
    this.loadedDoc = null
    this.loadedText = ''
    const self = this

    const Helpers = Extension.create({
      name: 'mdHelpers',
      priority: 900,
      addKeyboardShortcuts() {
        return {
          'Mod-k': () => {
            hooks.command?.('link')
            return true
          },
          Enter: () => self.editSelectedAtom(),
          Tab: () => {
            // keep the focus in the editor; lists, tables and code handle Tab themselves
            const e = this.editor
            return !e.isActive('listItem') && !e.isActive('taskItem') && !e.isActive('table') && !e.isActive('codeBlock')
          },
        }
      },
    })

    this.editor = new Editor({
      element: el,
      extensions: [
        ...createExtensions({
          views: createNodeViews({
            editMath: (info) => hooks.editMath?.(info),
            rawInput: () => hooks.rawInput?.(),
            rawEditDone: () => hooks.onChange?.(),
            applyRawEdit: (pos, node, value) => this.applyRawEdit(pos, node, value),
            editComment: (pos) => !!hooks.editComment?.(pos),
          }),
          placeholder: t('Scrivi qui…  Usa la barra in alto per titoli, grassetto, elenchi, tabelle, formule e simboli.'),
        }),
        SearchExtension,
        PageDecorations,
        Helpers,
      ],
      content: '<p></p>',
      editorProps: {
        attributes: { class: 'markdown-body md-editor', spellcheck: 'true' },
        clipboardTextSerializer: (slice) => serializeFragment(slice.content),
        handlePaste: (view, event) => this.handlePaste(view, event),
        handleDrop: (view, event, _slice, moved) => this.handleDrop(view, event, moved),
        // one single path for Ctrl+click on links (rendered as <a> elements)
        handleDOMEvents: {
          click: (view, event) => {
            const a = event.target.closest && event.target.closest('a')
            if (!a) return false
            event.preventDefault()
            if (event.ctrlKey || event.metaKey) {
              const href = a.getAttribute('data-href') || a.getAttribute('href')
              if (href) {
                hooks.openLink?.(href)
                return true
              }
            }
            return false
          },
        },
      },
      onUpdate: () => {
        this.markLarge()
        hooks.onChange?.()
      },
      onSelectionUpdate: () => hooks.onSelection?.(),
      onFocus: () => hooks.onSelection?.(),
      onBlur: () => setTimeout(() => hooks.onSelection?.(), 150),
    })
  }

  // ------------------------------------------------------------ content

  setMarkdown(text) {
    const schema = this.editor.schema
    const { doc, meta } = markdownToDoc(text, schema)
    this.meta = meta
    this.loadedDoc = doc
    this.loadedText = text
    const state = EditorState.create({
      doc,
      plugins: this.editor.state.plugins,
      // cursor in the first text, never a selected block (e.g. front matter)
      selection: Selection.findFrom(doc.resolve(0), 1, true) || Selection.atStart(doc),
    })
    this.editor.view.updateState(state)
    this.markLarge()
    this.hooks.documentReplaced?.()
    this.hooks.onSelection?.()
  }

  /**
   * The largest number of pieces (words runs, line breaks…) in one block. A
   * paragraph of thousands of lines is one block: every key press makes the
   * browser and the editor go through all of it.
   */
  heaviestBlock() {
    let max = 0
    this.editor.state.doc.descendants((node) => {
      if (!node.isTextblock) return true
      if (node.childCount > max) max = node.childCount
      return false
    })
    return max
  }

  // In a very large document the blocks outside the window are not laid out
  // (CSS content-visibility): typing stays fluid when a paragraph changes height.
  markLarge() {
    const large = this.editor.state.doc.childCount > LARGE_DOCUMENT
    if (large === this.large) return
    this.large = large
    this.editor.view.dom.classList.toggle('is-large', large)
  }

  isPristine() {
    const doc = this.editor.state.doc
    return doc === this.loadedDoc
  }

  /** Applies the text of protected-block editors that are still open. */
  commitPendingEdits() {
    commitOpenRawEditors()
  }

  hasPendingEdits() {
    return hasOpenRawEditors()
  }

  getMarkdownWithMap() {
    if (this.isPristine()) return { markdown: this.loadedText, blockLines: this.loadedBlockLines() }
    return docToMarkdownWithMap(this.editor.state.doc, this.meta)
  }

  getMarkdown() {
    const doc = this.editor.state.doc
    if (doc === this.loadedDoc) return this.loadedText
    // asked several times for the same document (modified state, recovery copy, save)
    if (!this.written || this.written.doc !== doc || this.written.meta !== this.meta) {
      this.written = { doc, meta: this.meta, markdown: docToMarkdown(doc, this.meta) }
    }
    return this.written.markdown
  }

  loadedBlockLines() {
    if (!this.meta) return []
    return this.meta.segments.map((s, index) => ({ index, line: s.start }))
  }

  getPlainText() {
    const doc = this.editor.state.doc
    // same rules as the source view, so word counts match in every view
    return doc.textBetween(0, doc.content.size, '\n', (leaf) => {
      if (leaf.type.name === 'mdRaw') return '\n' + markdownToPlainText(leaf.attrs.source || '') + '\n'
      if (leaf.type.name === 'emoji') return leaf.attrs.char || ' '
      return ' '
    })
  }

  focus() {
    this.editor.commands.focus()
  }

  setEditable(on) {
    this.editor.setEditable(on)
  }

  // ------------------------------------------------------------ events

  handlePaste(view, event) {
    const data = event.clipboardData
    if (!data) return false
    const files = [...(data.files || [])].filter((f) => f.type.startsWith('image/'))
    if (files.length && this.hooks.saveImage) {
      event.preventDefault()
      const pos = view.state.selection.from
      this.insertImageFiles(files, pos)
      return true
    }
    if (view.state.selection.$from.parent.type.spec.code) return false
    const text = data.getData('text/plain')
    const html = data.getData('text/html')
    let vscodeMode = null
    try {
      vscodeMode = JSON.parse(data.getData('vscode-editor-data') || 'null')?.mode
    } catch {
      /* ignore */
    }
    const looksMarkdown = text && MARKDOWN_HINT.test(text)
    if (text && looksMarkdown && (!html || vscodeMode === 'markdown')) {
      try {
        this.insertMarkdown(text)
        return true
      } catch (err) {
        console.warn('markdown paste failed', err)
      }
    }
    return false
  }

  handleDrop(view, event, moved) {
    if (moved) return false
    const files = [...(event.dataTransfer?.files || [])]
    if (!files.length) return false
    event.preventDefault()
    const images = files.filter((f) => f.type.startsWith('image/'))
    const others = files.filter((f) => !f.type.startsWith('image/'))
    if (others.length) this.hooks.dropFiles?.(others)
    if (images.length && this.hooks.importImage) {
      const hit = view.posAtCoords({ left: event.clientX, top: event.clientY })
      this.insertImageFiles(images, hit ? hit.pos : view.state.selection.from, true)
    }
    return true
  }

  async insertImageFiles(files, pos, dropped = false) {
    for (const file of files) {
      const src = await (dropped ? this.hooks.importImage(file) : this.hooks.saveImage(file))
      if (!src) continue
      pos = this.insertImageAt(src, pos)
    }
  }

  // An image added at the start/end of a non-empty paragraph gets its own
  // paragraph (like a pasted screenshot); in the middle of text it stays inline.
  insertImageAt(src, pos) {
    const { state, schema } = this.editor
    const image = schema.nodes.image.create({ src, alt: '', title: null })
    const at = Math.max(0, Math.min(pos, state.doc.content.size))
    const $pos = state.doc.resolve(at)
    const parent = $pos.parent
    const inCell = $pos.depth > 1 && /^table(Cell|Header)$/.test($pos.node($pos.depth - 1).type.name)
    const edge = $pos.parentOffset === 0 ? 'start' : $pos.parentOffset === parent.content.size ? 'end' : null
    let tr = state.tr
    let after = at + image.nodeSize
    try {
      if (parent.isTextblock && parent.content.size > 0 && edge && !inCell && !parent.type.spec.code) {
        const block = schema.nodes.paragraph.create(null, image)
        const insertAt = edge === 'end' ? $pos.after() : $pos.before()
        tr = tr.insert(insertAt, block)
        after = insertAt + block.nodeSize - 1
      } else {
        tr = tr.insert(at, image)
      }
      tr.setSelection(Selection.near(tr.doc.resolve(Math.min(after, tr.doc.content.size))))
      this.editor.view.dispatch(tr.scrollIntoView())
    } catch (err) {
      console.warn('image insert failed', err)
      return at
    }
    return after
  }

  insertMarkdown(text) {
    if (!text.trim()) return
    // same reading as for a file, so the pasted blocks are the ones a reopened file would show
    const nodes = []
    // inside a list item or a quote (a table cell only holds text: blocks go after the table)
    const $from = this.editor.state.selection.$from
    let nested = false
    for (let d = $from.depth - 1; d > 0; d--) {
      if (/^(listItem|taskItem|blockquote)$/.test($from.node(d).type.name)) nested = true
    }
    markdownToDoc(text, this.editor.schema, { fragment: true, nested }).doc.forEach((n) => nodes.push(n))
    if (!nodes.length) return
    const slice = Slice.maxOpen(Fragment.from(nodes))
    this.editor.view.dispatch(this.editor.state.tr.replaceSelection(slice).scrollIntoView())
  }

  // The text written in a protected block is read as the file will be read when
  // it is reopened: what is ordinary markdown becomes ordinary, editable blocks.
  applyRawEdit(pos, node, value) {
    const { state, view, schema } = this.editor
    let nodes = []
    try {
      const footnoteLabels = []
      state.doc.descendants((n) => {
        if (n.type.name === 'footnoteRef') footnoteLabels.push(n.attrs.label)
        return !n.isTextblock || n.childCount > 0
      })
      // a front matter can only be the first block of the file
      const nested = state.doc.resolve(pos).depth > 0
      markdownToDoc(value, schema, { fragment: pos !== 0, nested, footnoteLabels }).doc.forEach((n) => nodes.push(n))
    } catch (err) {
      console.warn('raw block not parsed', err)
      nodes = []
    }
    if (!nodes.length) nodes = [node.type.create({ ...node.attrs, source: value })]
    try {
      view.dispatch(state.tr.replaceWith(pos, pos + node.nodeSize, nodes))
    } catch {
      // the new blocks do not fit there (inside a table…): keep the block protected
      view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, source: value }))
    }
  }

  editSelectedAtom() {
    const sel = this.editor.state.selection
    if (!(sel instanceof NodeSelection)) return false
    const node = sel.node
    if (node.type.name === 'mathInline' || node.type.name === 'mathBlock') {
      this.hooks.editMath?.({ pos: sel.from, latex: node.attrs.latex, display: node.type.name === 'mathBlock' })
      return true
    }
    const comment = (node.type.name === 'htmlInline' && /^\s*<!--/.test(node.attrs.html || '')) || (node.type.name === 'mdRaw' && node.attrs.kind === 'comment')
    if (comment && this.hooks.editComment?.(sel.from)) return true
    if (node.type.name === 'mdRaw') {
      const dom = this.editor.view.nodeDOM(sel.from)
      dom?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      return true
    }
    if (node.type.name === 'image') {
      this.hooks.command?.('image')
      return true
    }
    return false
  }

  // ------------------------------------------------------------ state for the toolbar

  getActiveState() {
    const e = this.editor
    const { state } = e
    const $from = state.selection.$from
    let list = null
    let alert = null
    let inBlockquote = false
    for (let d = $from.depth; d > 0; d--) {
      const name = $from.node(d).type.name
      if (!list && (name === 'bulletList' || name === 'orderedList' || name === 'taskList')) list = name
      if (name === 'blockquote') {
        inBlockquote = true
        if (alert === null) alert = $from.node(d).attrs.alert || ''
      }
    }
    let heading = 0
    const parent = $from.parent
    if (parent.type.name === 'heading') heading = parent.attrs.level
    const can = e.can()
    return {
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      superscript: e.isActive('superscript'),
      subscript: e.isActive('subscript'),
      highlight: e.isActive('highlight'),
      code: e.isActive('code'),
      link: e.isActive('link'),
      heading,
      codeBlock: parent.type.name === 'codeBlock',
      bulletList: list === 'bulletList',
      orderedList: list === 'orderedList',
      taskList: list === 'taskList',
      blockquote: inBlockquote,
      alert: alert || null,
      table: e.isActive('table'),
      canUndo: can.undo(),
      canRedo: can.redo(),
      editable: e.isEditable,
    }
  }

  getSelectionInfo() {
    const { state } = this.editor
    const { from, to, empty } = state.selection
    let text = state.doc.textBetween(from, to, ' ', ' ')
    let link = null
    if (this.editor.isActive('link')) {
      const attrs = this.editor.getAttributes('link')
      const range = this.linkRange()
      if (range) text = state.doc.textBetween(range.from, range.to, ' ', ' ')
      link = { href: attrs.href || '', title: attrs.title || '' }
    }
    let image = null
    if (state.selection instanceof NodeSelection && state.selection.node.type.name === 'image') {
      image = { ...state.selection.node.attrs }
    }
    return { text, empty, link, image }
  }

  linkRange() {
    const { state } = this.editor
    const type = state.schema.marks.link
    const { from } = state.selection
    return (
      getMarkRange(state.doc.resolve(from), type) ||
      (from > 1 ? getMarkRange(state.doc.resolve(from - 1), type) : null) ||
      null
    )
  }

  // ------------------------------------------------------------ commands

  chain() {
    return this.editor.chain().focus()
  }

  run(name, arg) {
    const c = () => this.chain()
    const e = this.editor
    switch (name) {
      case 'bold':
        return c().toggleBold().run()
      case 'italic':
        return c().toggleItalic().run()
      case 'underline':
        return c().toggleUnderline().run()
      case 'strike':
        return c().toggleStrike().run()
      case 'superscript':
        return c().toggleSuperscript().run()
      case 'subscript':
        return c().toggleSubscript().run()
      case 'highlight':
        return c().toggleHighlight().run()
      case 'code':
        return c().toggleCode().run()
      case 'paragraph':
        return c().setParagraph().run()
      case 'heading':
        return arg ? c().setHeading({ level: arg }).run() : c().setParagraph().run()
      case 'codeBlock':
        if (e.isActive('codeBlock') && !arg) return c().setParagraph().run()
        return c().setCodeBlock({ language: arg || null }).run()
      case 'bulletList':
        return c().toggleBulletList().run()
      case 'orderedList':
        return c().toggleOrderedList().run()
      case 'taskList':
        return c().toggleTaskList().run()
      case 'indent':
        return e.isActive('taskItem') ? c().sinkListItem('taskItem').run() : c().sinkListItem('listItem').run()
      case 'outdent':
        return e.isActive('taskItem') ? c().liftListItem('taskItem').run() : c().liftListItem('listItem').run()
      case 'blockquote':
        return c().toggleBlockquote().run()
      case 'alert':
        if (e.isActive('blockquote')) return c().updateAttributes('blockquote', { alert: arg || null }).run()
        return c().wrapIn('blockquote', { alert: arg || null }).run()
      case 'hr':
        return c().setHorizontalRule().run()
      case 'pageBreak':
        return c()
          .insertContent({ type: 'mdRaw', attrs: { source: '<div style="page-break-after: always;"></div>', kind: 'pagebreak' } })
          .run()
      case 'table':
        return c().insertTable({ rows: arg?.rows || 3, cols: arg?.cols || 3, withHeaderRow: true }).run()
      case 'tableAddRowBefore':
        return c().addRowBefore().run()
      case 'tableAddRowAfter':
        return c().addRowAfter().run()
      case 'tableAddColBefore':
        return c().addColumnBefore().run()
      case 'tableAddColAfter':
        return c().addColumnAfter().run()
      case 'tableDeleteRow':
        return c().deleteRow().run()
      case 'tableDeleteCol':
        return c().deleteColumn().run()
      case 'tableDelete':
        return c().deleteTable().run()
      case 'tableAlign':
        return this.setColumnAlign(arg)
      case 'link':
        return this.applyLink(arg)
      case 'unlink':
        return c().extendMarkRange('link').unsetLink().run()
      case 'image':
        return this.applyImage(arg)
      case 'math':
        if (arg.pos != null) {
          const node = e.state.doc.nodeAt(arg.pos)
          if (!node) return false
          // an emptied formula is removed: markdown cannot store an empty one
          if (!String(arg.latex || '').trim()) e.view.dispatch(e.state.tr.delete(arg.pos, arg.pos + node.nodeSize))
          else e.view.dispatch(e.state.tr.setNodeMarkup(arg.pos, undefined, { ...node.attrs, latex: arg.latex }))
          e.commands.focus()
          return true
        }
        if (!String(arg.latex || '').trim()) return false
        return arg.display
          ? c().insertContent({ type: 'mathBlock', attrs: { latex: arg.latex, syntax: 'dollars', fence: '$$' } }).run()
          : c().insertContent({ type: 'mathInline', attrs: { latex: arg.latex, syntax: '$' } }).run()
      case 'insertText':
        return c()
          .command(({ tr }) => {
            tr.insertText(arg)
            return true
          })
          .run()
      case 'clearFormatting': {
        const r = c().unsetAllMarks()
        return (e.isActive('heading') ? r.setParagraph() : r).run()
      }
      case 'undo':
        return c().undo().run()
      case 'redo':
        return c().redo().run()
      default:
        return false
    }
  }

  applyLink({ href, text, title }) {
    const e = this.editor
    if (!href) return this.chain().extendMarkRange('link').unsetLink().run()
    const attrs = { href, title: title || null }
    if (e.isActive('link')) {
      const range = this.linkRange()
      if (range && text && text !== e.state.doc.textBetween(range.from, range.to, ' ', ' ')) {
        return this.chain()
          .insertContentAt(range, { type: 'text', text, marks: [{ type: 'link', attrs }] })
          .run()
      }
      return this.chain().extendMarkRange('link').setLink(attrs).run()
    }
    if (e.state.selection.empty) {
      return this.chain()
        .insertContent({ type: 'text', text: text || href, marks: [{ type: 'link', attrs }] })
        .command(({ tr }) => {
          tr.removeStoredMark(e.schema.marks.link)
          return true
        })
        .run()
    }
    if (text && text !== this.getSelectionInfo().text) {
      return this.chain().insertContent({ type: 'text', text, marks: [{ type: 'link', attrs }] }).run()
    }
    return this.chain().setLink(attrs).run()
  }

  applyImage({ src, alt, title }) {
    const e = this.editor
    const attrs = { src, alt: (alt || '').split(/\s+/).filter(Boolean).join(' '), title: title || null }
    const sel = e.state.selection
    if (sel instanceof NodeSelection && sel.node.type.name === 'image') {
      e.view.dispatch(e.state.tr.setNodeMarkup(sel.from, undefined, { ...sel.node.attrs, ...attrs }))
      return true
    }
    return this.chain().insertContent({ type: 'image', attrs }).run()
  }

  setColumnAlign(align) {
    const { state, view } = this.editor
    let $cell
    try {
      $cell = selectionCell(state)
    } catch {
      return false
    }
    const table = $cell.node(-1)
    const tableStart = $cell.start(-1)
    const map = TableMap.get(table)
    const col = map.colCount($cell.pos - tableStart)
    const tr = state.tr
    for (let row = 0; row < map.height; row++) {
      const cellPos = map.map[row * map.width + col]
      const cell = table.nodeAt(cellPos)
      if (cell) tr.setNodeMarkup(tableStart + cellPos, undefined, { ...cell.attrs, align: align || null })
    }
    view.dispatch(tr)
    view.focus()
    return true
  }

  // ------------------------------------------------------------ search

  search(query) {
    return setSearchQuery(this.editor, query)
  }
  searchNext(dir) {
    return searchStep(this.editor, dir)
  }
  replace(text) {
    return searchReplace(this.editor, text)
  }
  replaceAll(text) {
    return searchReplaceAll(this.editor, text)
  }
  clearSearch() {
    clearSearch(this.editor)
  }

  // ------------------------------------------------------------ navigation / scroll sync

  topLevelPos(index) {
    let pos = 0
    let found = null
    this.editor.state.doc.forEach((node, offset, i) => {
      if (i === index) found = offset
      pos = offset
    })
    return found != null ? found : pos
  }

  getTopBlockIndex() {
    const top = this.scrollEl.getBoundingClientRect().top
    const kids = this.editor.view.dom.children
    for (let i = 0; i < kids.length; i++) {
      if (kids[i].getBoundingClientRect().bottom > top + 6) return i
    }
    return Math.max(0, kids.length - 1)
  }

  scrollToBlockIndex(index) {
    const count = this.editor.state.doc.childCount
    const i = Math.max(0, Math.min(index, count - 1))
    const dom = this.editor.view.nodeDOM(this.topLevelPos(i))
    if (dom && dom.getBoundingClientRect) {
      this.scrollEl.scrollTop += dom.getBoundingClientRect().top - this.scrollEl.getBoundingClientRect().top - 12
    }
  }

  blockIndexForLine(line) {
    if (!this.meta) return 0
    let idx = 0
    this.meta.segments.forEach((s, i) => {
      if (s.start <= line) idx = i
    })
    return idx
  }

  getHeadings() {
    const out = []
    this.editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        out.push({ level: node.attrs.level, text: node.textContent, pos })
        return false
      }
      return node.isBlock && !node.isTextblock
    })
    return out
  }

  revealPos(pos) {
    const { view } = this.editor
    const dom = view.nodeDOM(pos)
    this.editor.chain().setTextSelection(pos + 1).run()
    if (dom && dom.getBoundingClientRect) {
      this.scrollEl.scrollTop += dom.getBoundingClientRect().top - this.scrollEl.getBoundingClientRect().top - 16
    }
    view.focus()
  }

  coordsOfSelection() {
    const { view, state } = this.editor
    try {
      return view.coordsAtPos(state.selection.from)
    } catch {
      return null
    }
  }
}
