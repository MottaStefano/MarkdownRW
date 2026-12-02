// Source (raw markdown) editor: CodeMirror 6 with the same command API as the visual editor.
import {
  EditorView, keymap, drawSelection, dropCursor, highlightActiveLine, highlightActiveLineGutter,
  lineNumbers, highlightSpecialChars, rectangularSelection, crosshairCursor,
} from '@codemirror/view'
import { EditorState, Compartment, EditorSelection } from '@codemirror/state'
import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo, undoDepth, redoDepth, indentMore, indentLess } from '@codemirror/commands'
import { syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput, syntaxTree, indentUnit } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import {
  search, highlightSelectionMatches, SearchQuery, setSearchQuery, findNext, findPrevious,
  replaceNext, replaceAll, openSearchPanel, closeSearchPanel, searchPanelOpen,
} from '@codemirror/search'
import { tags as tg } from '@lezer/highlight'
import { t } from '../i18n/i18n.js'

const highlight = HighlightStyle.define([
  { tag: tg.heading1, fontWeight: '700', fontSize: '1.45em' },
  { tag: tg.heading2, fontWeight: '700', fontSize: '1.25em' },
  { tag: tg.heading3, fontWeight: '700', fontSize: '1.1em' },
  { tag: [tg.heading4, tg.heading5, tg.heading6], fontWeight: '700' },
  { tag: tg.strong, fontWeight: '700' },
  { tag: tg.emphasis, fontStyle: 'italic' },
  { tag: tg.strikethrough, textDecoration: 'line-through' },
  { tag: tg.link, color: 'var(--src-link)' },
  { tag: tg.url, color: 'var(--src-url)', textDecoration: 'underline' },
  { tag: tg.monospace, color: 'var(--src-code)' },
  { tag: tg.quote, color: 'var(--src-quote)' },
  { tag: [tg.processingInstruction, tg.contentSeparator, tg.labelName], color: 'var(--src-markup)' },
  { tag: tg.meta, color: 'var(--src-markup)' },
  { tag: [tg.comment, tg.blockComment], color: 'var(--hl-comment)', fontStyle: 'italic' },
  { tag: [tg.angleBracket, tg.tagName], color: 'var(--hl-tag)' },
  { tag: tg.attributeName, color: 'var(--hl-attr)' },
  { tag: [tg.keyword, tg.modifier, tg.operatorKeyword, tg.controlKeyword], color: 'var(--hl-keyword)' },
  { tag: [tg.string, tg.special(tg.string), tg.regexp, tg.attributeValue], color: 'var(--hl-string)' },
  { tag: [tg.number, tg.bool, tg.null, tg.atom], color: 'var(--hl-number)' },
  { tag: [tg.function(tg.variableName), tg.function(tg.propertyName)], color: 'var(--hl-function)' },
  { tag: [tg.typeName, tg.className, tg.namespace], color: 'var(--hl-type)' },
  { tag: [tg.definition(tg.variableName), tg.propertyName], color: 'var(--hl-property)' },
  { tag: tg.invalid, color: 'var(--hl-invalid)' },
])

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--bg-editor)', color: 'var(--fg)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.65', fontSize: 'var(--source-font-size)' },
  '.cm-content': { padding: '28px 0 40vh', caretColor: 'var(--fg)' },
  '.cm-line': { padding: '0 28px 0 12px' },
  '.cm-gutters': { backgroundColor: 'var(--bg-editor)', color: 'var(--fg-faint)', border: 'none', paddingLeft: '8px' },
  '.cm-activeLine': { backgroundColor: 'var(--active-line)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--fg-muted)' },
  '&.cm-focused': { outline: 'none' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--selection) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--fg)', borderLeftWidth: '2px' },
  '.cm-searchMatch': { backgroundColor: 'var(--search-match)', borderRadius: '2px' },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--search-current)' },
  '.cm-selectionMatch': { backgroundColor: 'var(--selection-match)' },
  '.cm-panels': { display: 'none' },
})

const MARKS = {
  bold: ['**', '**'],
  italic: ['*', '*'],
  strike: ['~~', '~~'],
  code: ['`', '`'],
  underline: ['<ins>', '</ins>'],
  superscript: ['<sup>', '</sup>'],
  subscript: ['<sub>', '</sub>'],
  highlight: ['<mark>', '</mark>'],
}

const LIST_RE = /^(\s*)([-*+][ \t]+\[[ xX]\][ \t]+|[-*+][ \t]+|\d{1,9}[.)][ \t]+)/

function listKind(text) {
  const m = LIST_RE.exec(text)
  if (!m) return null
  if (/\[[ xX]\]/.test(m[2])) return 'taskList'
  return /^\d/.test(m[2]) ? 'orderedList' : 'bulletList'
}

function formatUrl(href) {
  if (/\s|[<>]/.test(href)) return '<' + href.replace(/[<>]/g, encodeURIComponent) + '>'
  return href.replace(/[()]/g, '\\$&')
}

export class SourceEditor {
  constructor(parent, { hooks = {} } = {}) {
    this.hooks = hooks
    this.lineNumbersConf = new Compartment()
    this.wrapConf = new Compartment()
    this.readOnlyConf = new Compartment()
    this.options = { lineNumbers: false, wrap: true, readOnly: false }
    this.query = null
    this.view = new EditorView({ parent, state: this.createState('') })
  }

  createState(doc) {
    const hooks = this.hooks
    const self = this
    return EditorState.create({
      doc,
      extensions: [
        highlightSpecialChars(),
        history(),
        drawSelection(),
        dropCursor(),
        indentOnInput(),
        bracketMatching(),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        highlightSelectionMatches(),
        indentUnit.of('  '),
        this.lineNumbersConf.of(this.options.lineNumbers ? lineNumbers() : []),
        this.wrapConf.of(this.options.wrap ? EditorView.lineWrapping : []),
        this.readOnlyConf.of([EditorState.readOnly.of(this.options.readOnly), EditorView.editable.of(!this.options.readOnly)]),
        markdown({ base: markdownLanguage, codeLanguages: languages }),
        syntaxHighlighting(highlight),
        search({
          top: true,
          createPanel: () => {
            const dom = document.createElement('div')
            dom.className = 'cm-hidden-search'
            return { dom }
          },
        }),
        keymap.of([
          { key: 'Mod-b', run: () => (self.run('bold'), true) },
          { key: 'Mod-i', run: () => (self.run('italic'), true) },
          { key: 'Mod-u', run: () => (self.run('underline'), true) },
          { key: 'Mod-Shift-x', run: () => (self.run('strike'), true) },
          { key: 'Mod-e', run: () => (self.run('code'), true) },
          { key: 'Mod-.', run: () => (self.run('superscript'), true) },
          { key: 'Mod-,', run: () => (self.run('subscript'), true) },
          { key: 'Mod-Shift-h', run: () => (self.run('highlight'), true) },
          { key: 'Mod-k', run: () => (hooks.command?.('link'), true) },
          { key: 'Mod-Alt-0', run: () => (self.run('heading', 0), true) },
          ...[1, 2, 3, 4, 5, 6].map((n) => ({ key: `Mod-Alt-${n}`, run: () => (self.run('heading', n), true) })),
          { key: 'Mod-Shift-7', run: () => (self.run('orderedList'), true) },
          { key: 'Mod-Shift-8', run: () => (self.run('bulletList'), true) },
          { key: 'Mod-Shift-9', run: () => (self.run('taskList'), true) },
          { key: 'Mod-Shift-b', run: () => (self.run('blockquote'), true) },
          // Ctrl+/ switches view in this app (not "toggle comment")
          ...defaultKeymap.filter((b) => b.key !== 'Mod-/' && b.key !== 'Alt-A' && b.key !== 'Shift-Alt-a'),
          ...historyKeymap,
          indentWithTab,
        ]),
        EditorView.contentAttributes.of({ spellcheck: 'true', autocorrect: 'off', autocapitalize: 'off' }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) hooks.onChange?.()
          if (u.selectionSet || u.docChanged) hooks.onSelection?.()
        }),
        EditorView.domEventHandlers({
          paste: (event, view) => self.handlePaste(event, view),
          drop: (event, view) => self.handleDrop(event, view),
        }),
        theme,
      ],
    })
  }

  // ------------------------------------------------------------ content

  setText(text) {
    this.view.setState(this.createState(text))
    this.query = null
  }

  getText() {
    return this.view.state.doc.toString()
  }

  focus() {
    this.view.focus()
  }

  setOptions(opts) {
    Object.assign(this.options, opts)
    this.view.dispatch({
      effects: [
        this.lineNumbersConf.reconfigure(this.options.lineNumbers ? lineNumbers() : []),
        this.wrapConf.reconfigure(this.options.wrap ? EditorView.lineWrapping : []),
        this.readOnlyConf.reconfigure([
          EditorState.readOnly.of(this.options.readOnly),
          EditorView.editable.of(!this.options.readOnly),
        ]),
      ],
    })
  }

  setEditable(on) {
    this.setOptions({ readOnly: !on })
  }

  getCursorInfo() {
    const { state } = this.view
    const head = state.selection.main.head
    const line = state.doc.lineAt(head)
    return { line: line.number, col: head - line.from + 1 }
  }

  // ------------------------------------------------------------ events

  handlePaste(event, view) {
    const files = [...(event.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'))
    if (!files.length || !this.hooks.saveImage) return false
    event.preventDefault()
    ;(async () => {
      for (const f of files) {
        const src = await this.hooks.saveImage(f)
        if (src) this.insertText(`![](${formatUrl(src)})`)
      }
    })()
    return true
  }

  handleDrop(event, view) {
    const files = [...(event.dataTransfer?.files || [])]
    if (!files.length) return false
    event.preventDefault()
    const images = files.filter((f) => f.type.startsWith('image/'))
    const others = files.filter((f) => !f.type.startsWith('image/'))
    if (others.length) this.hooks.dropFiles?.(others)
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
    if (pos != null) view.dispatch({ selection: { anchor: pos } })
    ;(async () => {
      for (const f of images) {
        const src = await this.hooks.importImage?.(f)
        if (src) this.insertText(`![](${formatUrl(src)})`)
      }
    })()
    return true
  }

  // ------------------------------------------------------------ helpers

  dispatch(spec) {
    this.view.dispatch({ scrollIntoView: true, userEvent: 'input.format', ...spec })
    this.view.focus()
    return true
  }

  selectedLines() {
    const { state } = this.view
    const seen = new Set()
    const out = []
    for (const r of state.selection.ranges) {
      const a = state.doc.lineAt(r.from).number
      let b = state.doc.lineAt(r.to).number
      if (b > a && r.to === state.doc.line(b).from) b--
      for (let n = a; n <= b; n++) {
        if (!seen.has(n)) {
          seen.add(n)
          out.push(state.doc.line(n))
        }
      }
    }
    return out
  }

  toggleWrap(before, after) {
    const { state } = this.view
    const bl = before.length
    const al = after.length
    const isStar = before === '*'
    const tr = state.changeByRange((range) => {
      let { from, to } = range
      if (from === to) {
        const word = state.wordAt(from)
        if (word) {
          from = word.from
          to = word.to
        }
      }
      const text = state.sliceDoc(from, to)
      if (
        text.length >= bl + al &&
        text.startsWith(before) &&
        text.endsWith(after) &&
        !(isStar && text.startsWith('**') && !text.startsWith('***'))
      ) {
        const inner = text.slice(bl, text.length - al)
        return { changes: { from, to, insert: inner }, range: EditorSelection.range(from, from + inner.length) }
      }
      const pre = state.sliceDoc(Math.max(0, from - bl), from)
      const post = state.sliceDoc(to, to + al)
      const starClash = isStar && state.sliceDoc(Math.max(0, from - 2), from) === '**' && state.sliceDoc(Math.max(0, from - 3), from) !== '***'
      if (pre === before && post === after && !starClash) {
        return {
          changes: [
            { from: from - bl, to: from },
            { from: to, to: to + al },
          ],
          range: EditorSelection.range(from - bl, to - bl),
        }
      }
      if (from === to) return { changes: { from, insert: before + after }, range: EditorSelection.cursor(from + bl) }
      return {
        changes: [
          { from, insert: before },
          { from: to, insert: after },
        ],
        range: EditorSelection.range(from + bl, to + bl),
      }
    })
    return this.dispatch(tr)
  }

  setHeading(level) {
    const changes = this.selectedLines().map((line) => {
      const m = /^\s{0,3}(#{1,6}(?:[ \t]+|$))?/.exec(line.text)
      return { from: line.from, to: line.from + m[0].length, insert: level ? '#'.repeat(level) + ' ' : '' }
    })
    return this.dispatch({ changes })
  }

  toggleList(kind) {
    const lines = this.selectedLines()
    const content = lines.filter((l) => l.text.trim() !== '')
    const target = content.length ? content : lines
    const all = target.every((l) => listKind(l.text) === kind)
    let n = 1
    const changes = target.map((line) => {
      const m = LIST_RE.exec(line.text)
      const indent = m ? m[1] : /^\s*/.exec(line.text)[0]
      const to = line.from + (m ? m[0].length : indent.length)
      let insert = indent
      if (!all) insert += kind === 'bulletList' ? '- ' : kind === 'taskList' ? '- [ ] ' : `${n++}. `
      return { from: line.from, to, insert }
    })
    return this.dispatch({ changes })
  }

  toggleQuote() {
    const lines = this.selectedLines()
    const all = lines.every((l) => /^\s{0,3}>/.test(l.text))
    const changes = lines.map((line) => {
      if (all) {
        const m = /^\s{0,3}>[ ]?/.exec(line.text)
        return { from: line.from, to: line.from + m[0].length, insert: '' }
      }
      return { from: line.from, insert: '> ' }
    })
    return this.dispatch({ changes })
  }

  setAlert(type) {
    const { state } = this.view
    const head = state.doc.lineAt(state.selection.main.head)
    if (/^\s{0,3}>/.test(head.text)) {
      let n = head.number
      while (n > 1 && /^\s{0,3}>/.test(state.doc.line(n - 1).text)) n--
      const first = state.doc.line(n)
      const m = /^\s{0,3}>\s*\[!\w+\]\s*$/.exec(first.text)
      if (m) {
        if (!type) return this.dispatch({ changes: { from: first.from, to: Math.min(first.to + 1, state.doc.length) } })
        return this.dispatch({ changes: { from: first.from, to: first.to, insert: `> [!${type.toUpperCase()}]` } })
      }
      if (!type) return true
      return this.dispatch({ changes: { from: first.from, insert: `> [!${type.toUpperCase()}]\n` } })
    }
    const lines = this.selectedLines()
    const changes = lines.map((line) => ({ from: line.from, insert: '> ' }))
    if (type) changes.unshift({ from: lines[0].from, insert: `> [!${type.toUpperCase()}]\n` })
    return this.dispatch({ changes })
  }

  insertBlock(text, cursorOffset = null) {
    const { state } = this.view
    const line = state.doc.lineAt(state.selection.main.head)
    let from
    let to
    let prefix = ''
    if (line.text.trim() === '') {
      from = line.from
      to = line.to
      if (line.number > 1 && state.doc.line(line.number - 1).text.trim() !== '') prefix = '\n'
    } else {
      from = to = line.to
      prefix = '\n\n'
    }
    let suffix = ''
    if (to >= state.doc.length) suffix = '\n'
    else if (state.sliceDoc(to + 1, to + 2) !== '\n' && state.sliceDoc(to + 1, to + 2) !== '') suffix = '\n'
    const insert = prefix + text + suffix
    const anchor = from + prefix.length + (cursorOffset != null ? cursorOffset : text.length)
    return this.dispatch({ changes: { from, to, insert }, selection: { anchor } })
  }

  insertText(text) {
    const { state } = this.view
    return this.dispatch(state.replaceSelection(text))
  }

  linkAtCursor() {
    const { state } = this.view
    const pos = state.selection.main.head
    let node = syntaxTree(state).resolveInner(pos, -1)
    while (node && node.name !== 'Link' && node.name !== 'Image') node = node.parent
    if (!node || node.name !== 'Link') return null
    const marks = []
    let url = ''
    let title = ''
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.name === 'LinkMark') marks.push(c)
      else if (c.name === 'URL') url = state.sliceDoc(c.from, c.to)
      else if (c.name === 'LinkTitle') title = state.sliceDoc(c.from + 1, c.to - 1)
    }
    const text = marks.length >= 2 ? state.sliceDoc(marks[0].to, marks[1].from) : ''
    if (url.startsWith('<') && url.endsWith('>')) url = url.slice(1, -1)
    return { from: node.from, to: node.to, href: url, title, text }
  }

  // ------------------------------------------------------------ toolbar state

  getActiveState() {
    const { state } = this.view
    const pos = state.selection.main.head
    const names = new Set()
    for (let n = syntaxTree(state).resolveInner(pos, -1); n; n = n.parent) names.add(n.name)
    const line = state.doc.lineAt(pos)
    const before = line.text.slice(0, pos - line.from)
    const after = line.text.slice(pos - line.from)
    const inTag = (tag) => {
      const open = before.lastIndexOf(`<${tag}>`)
      const close = before.lastIndexOf(`</${tag}>`)
      return open > close && after.includes(`</${tag}>`)
    }
    const hm = /^\s{0,3}(#{1,6})(\s|$)/.exec(line.text)
    const kind = listKind(line.text)
    const alertM = /^\s{0,3}>\s*\[!(\w+)\]/.exec(line.text)
    return {
      bold: names.has('StrongEmphasis'),
      italic: names.has('Emphasis'),
      strike: names.has('Strikethrough'),
      code: names.has('InlineCode'),
      link: names.has('Link'),
      underline: inTag('ins') || inTag('u'),
      superscript: inTag('sup'),
      subscript: inTag('sub'),
      highlight: inTag('mark'),
      heading: hm ? hm[1].length : 0,
      codeBlock: names.has('FencedCode') || names.has('CodeBlock'),
      bulletList: kind === 'bulletList',
      orderedList: kind === 'orderedList',
      taskList: kind === 'taskList',
      blockquote: names.has('Blockquote'),
      alert: alertM ? alertM[1].toLowerCase() : null,
      table: names.has('Table'),
      canUndo: undoDepth(state) > 0,
      canRedo: redoDepth(state) > 0,
      editable: !this.options.readOnly,
    }
  }

  getSelectionInfo() {
    const { state } = this.view
    const r = state.selection.main
    const link = this.linkAtCursor()
    const text = link ? link.text : state.sliceDoc(r.from, r.to)
    return { text, empty: r.empty, link: link ? { href: link.href, title: link.title } : null, image: null }
  }

  // ------------------------------------------------------------ commands

  run(name, arg) {
    const view = this.view
    if (MARKS[name]) return this.toggleWrap(...MARKS[name])
    switch (name) {
      case 'paragraph':
        return this.setHeading(0)
      case 'heading':
        return this.setHeading(arg || 0)
      case 'bulletList':
      case 'orderedList':
      case 'taskList':
        return this.toggleList(name)
      case 'indent':
        return indentMore(view)
      case 'outdent':
        return indentLess(view)
      case 'blockquote':
        return this.toggleQuote()
      case 'alert':
        return this.setAlert(arg)
      case 'codeBlock': {
        const lang = arg || ''
        const r = view.state.selection.main
        if (r.empty) return this.insertBlock('```' + lang + '\n\n```', 4 + lang.length)
        const a = view.state.doc.lineAt(r.from)
        const b = view.state.doc.lineAt(r.to)
        return this.dispatch({
          changes: { from: a.from, to: b.to, insert: '```' + lang + '\n' + view.state.sliceDoc(a.from, b.to) + '\n```' },
        })
      }
      case 'hr':
        return this.insertBlock('---')
      case 'pageBreak':
        return this.insertBlock('<div style="page-break-after: always;"></div>')
      case 'table': {
        const rows = arg?.rows || 3
        const cols = arg?.cols || 3
        const header = '| ' + Array.from({ length: cols }, (_, i) => t('Colonna {n}', { n: i + 1 })).join(' | ') + ' |'
        const delim = '| ' + Array.from({ length: cols }, () => '---------').join(' | ') + ' |'
        const body = Array.from({ length: Math.max(1, rows - 1) }, () => '| ' + Array.from({ length: cols }, () => '         ').join(' | ') + ' |')
        return this.insertBlock([header, delim, ...body].join('\n'), 2)
      }
      case 'link': {
        const { href, text, title } = arg
        const existing = this.linkAtCursor()
        const r = view.state.selection.main
        const label = text || (existing ? existing.text : view.state.sliceDoc(r.from, r.to)) || href
        const md = `[${label}](${formatUrl(href)}${title ? ` "${title.replace(/"/g, '\\"')}"` : ''})`
        const from = existing ? existing.from : r.from
        const to = existing ? existing.to : r.to
        return this.dispatch({ changes: { from, to, insert: md }, selection: { anchor: from + md.length } })
      }
      case 'unlink': {
        const existing = this.linkAtCursor()
        if (!existing) return false
        return this.dispatch({ changes: { from: existing.from, to: existing.to, insert: existing.text } })
      }
      case 'image': {
        const { src, alt, title } = arg
        return this.insertText(`![${alt || ''}](${formatUrl(src)}${title ? ` "${title.replace(/"/g, '\\"')}"` : ''})`)
      }
      case 'math':
        if (arg.display) return this.insertBlock('$$\n' + arg.latex + '\n$$')
        return this.insertText('$' + arg.latex.trim() + '$')
      case 'insertText':
        return this.insertText(arg)
      case 'comment': {
        // an HTML comment after the selection, with the cursor inside it
        const at = view.state.selection.main.to
        return this.dispatch({ changes: { from: at, insert: '<!--  -->' }, selection: { anchor: at + 5 } })
      }
      case 'clearFormatting': {
        const r = view.state.selection.main
        if (r.empty) return false
        const text = view.state
          .sliceDoc(r.from, r.to)
          .replace(/<\/?(sup|sub|ins|u|mark|b|i|s|del|strong|em|kbd)>/g, '')
          .replace(/(\*\*|__|~~|\*|_|`)/g, '')
        return this.dispatch({ changes: { from: r.from, to: r.to, insert: text }, selection: { anchor: r.from, head: r.from + text.length } })
      }
      case 'undo':
        return undo(view)
      case 'redo':
        return redo(view)
      default:
        return false
    }
  }

  // ------------------------------------------------------------ search

  search(q) {
    const view = this.view
    if (!searchPanelOpen(view.state)) openSearchPanel(view)
    this.query = new SearchQuery({
      search: q?.term || '',
      caseSensitive: !!q?.caseSensitive,
      regexp: !!q?.regex,
      wholeWord: !!q?.wholeWord,
      replace: q?.replace || '',
    })
    view.dispatch({ effects: setSearchQuery.of(this.query) })
    if (this.query.valid) {
      const sel = view.state.selection.main
      const cursor = this.query.getCursor(view.state, sel.from)
      const r = cursor.next()
      if (!r.done) view.dispatch({ selection: { anchor: r.value.from, head: r.value.to }, scrollIntoView: true })
    }
    return this.searchInfo()
  }

  searchInfo() {
    const q = this.query
    if (!q || !q.valid) return { count: 0, current: -1 }
    const sel = this.view.state.selection.main
    const cursor = q.getCursor(this.view.state)
    let count = 0
    let current = -1
    for (let r = cursor.next(); !r.done; r = cursor.next()) {
      if (r.value.from === sel.from && r.value.to === sel.to) current = count
      if (++count > 5000) break
    }
    return { count, current }
  }

  searchNext(dir = 1) {
    if (!this.query || !this.query.valid) return { count: 0, current: -1 }
    ;(dir > 0 ? findNext : findPrevious)(this.view)
    return this.searchInfo()
  }

  setReplace(text) {
    if (!this.query) return
    this.query = new SearchQuery({ ...this.query, search: this.query.search, replace: text })
    this.view.dispatch({ effects: setSearchQuery.of(this.query) })
  }

  replace(text) {
    this.setReplace(text)
    replaceNext(this.view)
    return this.searchInfo()
  }

  replaceAll(text) {
    const before = this.searchInfo().count
    this.setReplace(text)
    replaceAll(this.view)
    return { ...this.searchInfo(), replaced: before }
  }

  clearSearch() {
    this.query = null
    this.view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: '' })) })
    if (searchPanelOpen(this.view.state)) closeSearchPanel(this.view)
  }

  // ------------------------------------------------------------ navigation / scroll sync

  getTopLine() {
    const view = this.view
    const rect = view.scrollDOM.getBoundingClientRect()
    const block = view.lineBlockAtHeight(rect.top - view.documentTop + 4)
    return view.state.doc.lineAt(block.from).number - 1
  }

  scrollToLine(line) {
    const doc = this.view.state.doc
    const n = Math.max(1, Math.min(line + 1, doc.lines))
    this.view.dispatch({ effects: EditorView.scrollIntoView(doc.line(n).from, { y: 'start', yMargin: 12 }) })
  }

  revealLine(line) {
    const doc = this.view.state.doc
    const n = Math.max(1, Math.min(line + 1, doc.lines))
    const pos = doc.line(n).from
    this.view.dispatch({
      selection: { anchor: pos },
      effects: EditorView.scrollIntoView(pos, { y: 'start', yMargin: 16 }),
    })
    this.view.focus()
  }

  getHeadings() {
    const out = []
    const doc = this.view.state.doc
    let fence = null
    for (let i = 1; i <= doc.lines; i++) {
      const text = doc.line(i).text
      const f = /^\s{0,3}(`{3,}|~{3,})/.exec(text)
      if (f) {
        if (!fence) fence = f[1][0]
        else if (f[1][0] === fence) fence = null
        continue
      }
      if (fence) continue
      const m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(text)
      if (m) out.push({ level: m[1].length, text: m[2].replace(/[*_`]|<[^>]+>/g, ''), line: i - 1 })
    }
    return out
  }

  coordsOfSelection() {
    return this.view.coordsAtPos(this.view.state.selection.main.head)
  }
}
