// TipTap extensions = the schema of the visual editor.
// Extra (non-rendered) attributes keep markdown details such as the bullet
// character, list tightness or code fence, so edited blocks are re-serialized
// as close as possible to the original style.
import { Node, Mark, Extension } from '@tiptap/core'
import { Document } from '@tiptap/extension-document'
import { Paragraph } from '@tiptap/extension-paragraph'
import { Text } from '@tiptap/extension-text'
import { Heading } from '@tiptap/extension-heading'
import { Blockquote } from '@tiptap/extension-blockquote'
import { Bold } from '@tiptap/extension-bold'
import { Italic } from '@tiptap/extension-italic'
import { Strike } from '@tiptap/extension-strike'
import { Code } from '@tiptap/extension-code'
import { Underline } from '@tiptap/extension-underline'
import { Link } from '@tiptap/extension-link'
import { HardBreak } from '@tiptap/extension-hard-break'
import { HorizontalRule } from '@tiptap/extension-horizontal-rule'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import { BulletList, OrderedList, ListItem, TaskList, TaskItem, ListKeymap } from '@tiptap/extension-list'
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table'
import { Image } from '@tiptap/extension-image'
import { Superscript } from '@tiptap/extension-superscript'
import { Subscript } from '@tiptap/extension-subscript'
import { Highlight } from '@tiptap/extension-highlight'
import { Dropcursor, Gapcursor, UndoRedo, Placeholder, TrailingNode } from '@tiptap/extensions'
import { createLowlight, common } from 'lowlight'
import { resolveAssetUrl } from '../app/assets.js'

export const lowlight = createLowlight(common)

const hidden = (def) => ({ default: def, rendered: false })

// ---------------------------------------------------------------- safe inline HTML rendering

const BLOCKED_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea',
  'select', 'link', 'meta', 'base', 'frame', 'frameset', 'svg', 'math', 'template', 'html', 'body', 'head',
])
const SAFE_ATTRS = new Set(['class', 'title', 'lang', 'dir', 'style', 'align', 'color', 'face', 'size'])

function safeTag(tag) {
  const t = String(tag || 'span').toLowerCase()
  return /^[a-z][a-z0-9-]*$/.test(t) && !BLOCKED_TAGS.has(t) ? t : 'span'
}

function safeAttrsFromOpenTag(open) {
  const attrs = {}
  if (!open) return attrs
  const re = /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  const body = open.replace(/^<\s*[A-Za-z][A-Za-z0-9-]*/, '').replace(/\/?>$/, '')
  let m
  while ((m = re.exec(body))) {
    const name = m[1].toLowerCase()
    if (!SAFE_ATTRS.has(name)) continue
    let value = m[2] ?? m[3] ?? m[4] ?? ''
    if (name === 'style' && /url\s*\(|expression|javascript:|@import/i.test(value)) continue
    attrs[name] = value
  }
  return attrs
}

// ---------------------------------------------------------------- marks

const MdBold = Bold.extend({
  addAttributes() {
    return { ...this.parent?.(), html: hidden(null) }
  },
})
const MdItalic = Italic.extend({
  addAttributes() {
    return { ...this.parent?.(), html: hidden(null) }
  },
})
const MdStrike = Strike.extend({
  addAttributes() {
    return { ...this.parent?.(), html: hidden(null) }
  },
  // Ctrl+Shift+S is "Save as": strikethrough uses Ctrl+Shift+X
  addKeyboardShortcuts() {
    return { 'Mod-Shift-x': () => this.editor.commands.toggleStrike() }
  },
})
// Markdown allows code inside links/bold: do not exclude other marks.
// Low priority => innermost mark, required by the serializer.
const MdCode = Code.extend({ excludes: '', priority: 10 })
const MdUnderline = Underline.extend({
  addAttributes() {
    return { ...this.parent?.(), tag: hidden('ins') }
  },
})
const MdLink = Link.extend({
  addAttributes() {
    return { ...this.parent?.(), auto: hidden(null) }
  },
}).configure({
  openOnClick: false,
  autolink: true,
  linkOnPaste: true,
  defaultProtocol: 'https',
  HTMLAttributes: { target: null, rel: null, class: null },
  // relative paths, anchors, file: and web links are fine; script URLs are not
  isAllowedUri: (url) => !/^\s*(javascript|vbscript|data):/i.test(url || ''),
})

const HtmlMark = Mark.create({
  name: 'htmlMark',
  excludes: '',
  inclusive: false,
  addAttributes() {
    return { tag: hidden('span'), open: hidden(null) }
  },
  parseHTML() {
    return []
  },
  renderHTML({ mark }) {
    return [safeTag(mark.attrs.tag), { ...safeAttrsFromOpenTag(mark.attrs.open), 'data-md-html-mark': '' }, 0]
  },
})

// ---------------------------------------------------------------- nodes

const MdBlockquote = Blockquote.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      alert: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-alert'),
        renderHTML: (attrs) =>
          attrs.alert ? { 'data-alert': attrs.alert, class: 'md-alert md-alert-' + attrs.alert } : {},
      },
    }
  },
})

const MdHardBreak = HardBreak.extend({
  addAttributes() {
    return { ...this.parent?.(), html: hidden(null) }
  },
})

const MdHorizontalRule = HorizontalRule.extend({
  addAttributes() {
    return { ...this.parent?.(), markup: hidden('---') }
  },
})

// "tight" lists (no blank lines between items) are shown without paragraph spacing
const tightAttribute = {
  tight: {
    default: true,
    parseHTML: (el) => el.getAttribute('data-tight') !== 'false',
    renderHTML: (attrs) => ({ 'data-tight': attrs.tight ? 'true' : 'false' }),
  },
}
const MdBulletList = BulletList.extend({
  addAttributes() {
    return { ...this.parent?.(), ...tightAttribute, bullet: hidden('-') }
  },
})
const MdOrderedList = OrderedList.extend({
  addAttributes() {
    return { ...this.parent?.(), ...tightAttribute, delimiter: hidden('.') }
  },
})
const MdTaskList = TaskList.extend({
  addAttributes() {
    return { ...this.parent?.(), ...tightAttribute, bullet: hidden('-') }
  },
})
const MdTaskItem = TaskItem.configure({ nested: true })

const alignAttribute = {
  align: {
    default: null,
    parseHTML: (el) => el.style.textAlign || el.getAttribute('align') || null,
    renderHTML: (attrs) => (attrs.align ? { style: `text-align: ${attrs.align}` } : {}),
  },
}
const MdTableCell = TableCell.extend({
  content: 'paragraph',
  addAttributes() {
    return { ...this.parent?.(), ...alignAttribute }
  },
})
const MdTableHeader = TableHeader.extend({
  content: 'paragraph',
  addAttributes() {
    return { ...this.parent?.(), ...alignAttribute }
  },
})

const MdImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-md-src') || el.getAttribute('src'),
        renderHTML: (attrs) => ({ src: resolveAssetUrl(attrs.src), 'data-md-src': attrs.src }),
      },
    }
  },
}).configure({ inline: true, allowBase64: true })

const SoftBreak = Node.create({
  name: 'softBreak',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: false,
  parseHTML() {
    return [{ tag: 'span.md-softbreak' }]
  },
  renderHTML() {
    return ['span', { class: 'md-softbreak' }, ' ']
  },
  renderText() {
    return ' '
  },
})

const Emoji = Node.create({
  name: 'emoji',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { name: hidden(''), char: hidden('') }
  },
  parseHTML() {
    return [{ tag: 'span[data-emoji]', getAttrs: (el) => ({ name: el.getAttribute('data-emoji'), char: el.textContent }) }]
  },
  renderHTML({ node }) {
    return [
      'span',
      { class: 'md-emoji', 'data-emoji': node.attrs.name, title: `:${node.attrs.name}:` },
      node.attrs.char || `:${node.attrs.name}:`,
    ]
  },
  renderText({ node }) {
    return node.attrs.char || `:${node.attrs.name}:`
  },
})

const FootnoteRef = Node.create({
  name: 'footnoteRef',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { label: hidden('') }
  },
  parseHTML() {
    return [{ tag: 'sup[data-footnote]', getAttrs: (el) => ({ label: el.getAttribute('data-footnote') }) }]
  },
  renderHTML({ node }) {
    return [
      'sup',
      { class: 'md-fnref', 'data-footnote': node.attrs.label, title: 'Nota ' + node.attrs.label },
      `[${node.attrs.label}]`,
    ]
  },
  renderText({ node }) {
    return `[^${node.attrs.label}]`
  },
})

function makeHtmlInline(view) {
  return Node.create({
    name: 'htmlInline',
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    addAttributes() {
      return { html: hidden('') }
    },
    parseHTML() {
      return [{ tag: 'span[data-md-html]', getAttrs: (el) => ({ html: el.getAttribute('data-md-html') }) }]
    },
    renderHTML({ node }) {
      return ['span', { class: 'md-html-inline', 'data-md-html': node.attrs.html, title: node.attrs.html }, node.attrs.html]
    },
    renderText({ node }) {
      return node.attrs.html
    },
    ...(view ? { addNodeView: () => view } : {}),
  })
}

function makeMathInline(view) {
  return Node.create({
    name: 'mathInline',
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    addAttributes() {
      return { latex: hidden(''), syntax: hidden('$') }
    },
    parseHTML() {
      return [{ tag: 'span[data-math-inline]', getAttrs: (el) => ({ latex: el.getAttribute('data-latex') || '' }) }]
    },
    renderHTML({ node }) {
      return ['span', { 'data-math-inline': '', 'data-latex': node.attrs.latex, class: 'md-math-inline' }, node.attrs.latex]
    },
    renderText({ node }) {
      return '$' + node.attrs.latex + '$'
    },
    ...(view ? { addNodeView: () => view } : {}),
  })
}

function makeMathBlock(view) {
  return Node.create({
    name: 'mathBlock',
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return { latex: hidden(''), syntax: hidden('dollars'), fence: hidden('$$') }
    },
    parseHTML() {
      return [{ tag: 'div[data-math-block]', getAttrs: (el) => ({ latex: el.getAttribute('data-latex') || '' }) }]
    },
    renderHTML({ node }) {
      return ['div', { 'data-math-block': '', 'data-latex': node.attrs.latex, class: 'md-math-block' }, node.attrs.latex]
    },
    renderText({ node }) {
      return '$$\n' + node.attrs.latex + '\n$$'
    },
    ...(view ? { addNodeView: () => view } : {}),
  })
}

function makeMdRaw(view) {
  return Node.create({
    name: 'mdRaw',
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return { source: hidden(''), kind: hidden('unknown') }
    },
    parseHTML() {
      return [
        {
          tag: 'div[data-md-raw]',
          getAttrs: (el) => ({ source: el.getAttribute('data-md-raw') || '', kind: el.getAttribute('data-kind') || 'unknown' }),
        },
      ]
    },
    renderHTML({ node }) {
      return [
        'div',
        { 'data-md-raw': node.attrs.source, 'data-kind': node.attrs.kind, class: 'md-raw' },
        ['pre', {}, node.attrs.source],
      ]
    },
    renderText({ node }) {
      return node.attrs.source
    },
    ...(view ? { addNodeView: () => view } : {}),
  })
}

function makeCodeBlock(view) {
  const base = CodeBlockLowlight.extend({
    addAttributes() {
      return { ...this.parent?.(), fence: hidden('```'), info: hidden(null) }
    },
    ...(view ? { addNodeView: () => view } : {}),
  })
  return base.configure({ lowlight, defaultLanguage: null, enableTabIndentation: true })
}

// Enter inside a table cell inserts a line break (GFM cells are single-line).
const TableEnter = Extension.create({
  name: 'tableEnter',
  priority: 1000,
  addKeyboardShortcuts() {
    const inCell = () => this.editor.isActive('tableCell') || this.editor.isActive('tableHeader')
    return {
      Enter: () => (inCell() ? this.editor.commands.setHardBreak() : false),
    }
  },
})

/**
 * @param {object} [opts]
 * @param {object} [opts.views] optional node views: { codeBlock, mathInline, mathBlock, mdRaw, htmlInline }
 * @param {string} [opts.placeholder]
 */
export function createExtensions(opts = {}) {
  const views = opts.views || {}
  return [
    Document,
    Paragraph,
    Text,
    Heading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
    views.blockquote ? MdBlockquote.extend({ addNodeView: () => views.blockquote }) : MdBlockquote,
    MdBold,
    MdItalic,
    MdStrike,
    MdUnderline,
    Superscript,
    Subscript,
    Highlight.configure({ multicolor: false }),
    HtmlMark,
    MdLink,
    MdCode,
    MdHardBreak,
    MdHorizontalRule,
    makeCodeBlock(views.codeBlock),
    MdBulletList,
    MdOrderedList,
    ListItem,
    MdTaskList,
    MdTaskItem,
    ListKeymap,
    Table.configure({ resizable: false, allowTableNodeSelection: true }),
    TableRow,
    MdTableHeader,
    MdTableCell,
    MdImage,
    SoftBreak,
    Emoji,
    FootnoteRef,
    makeHtmlInline(views.htmlInline),
    makeMathInline(views.mathInline),
    makeMathBlock(views.mathBlock),
    makeMdRaw(views.mdRaw),
    TableEnter,
    UndoRedo.configure({ depth: 300 }),
    Dropcursor.configure({ width: 2 }),
    Gapcursor,
    TrailingNode,
    Placeholder.configure({ placeholder: opts.placeholder || 'Scrivi qui…' }),
  ]
}
