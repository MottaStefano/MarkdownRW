// Syntax colours of the code blocks in the visual editor.
//
// Only the blocks touched by a change are coloured again (the result is kept
// per block), and only blocks with a known language are coloured, as on GitHub.
// The stock TipTap plugin walks the whole document twice at every key press and
// guesses the language of unlabelled blocks: too slow for large documents.
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { createLowlight, common } from 'lowlight'

export const lowlight = createLowlight(common)

const MAX_LENGTH = 200000 // longer blocks stay plain
const spansByNode = new WeakMap() // code block -> [{ from, to, class }], offsets inside the block

function spansFor(node) {
  let spans = spansByNode.get(node)
  if (spans) return spans
  spans = []
  const language = String(node.attrs.language || '').toLowerCase()
  const text = node.textContent
  if (language && text && text.length <= MAX_LENGTH && lowlight.registered(language)) {
    try {
      let offset = 0
      const walk = (nodes, classes) => {
        for (const n of nodes) {
          if (n.type === 'text') {
            if (classes.length) spans.push({ from: offset, to: offset + n.value.length, class: classes.join(' ') })
            offset += n.value.length
          } else if (n.children) {
            walk(n.children, classes.concat((n.properties && n.properties.className) || []))
          }
        }
      }
      walk(lowlight.highlight(language, text).children, [])
    } catch {
      spans = []
    }
  }
  spansByNode.set(node, spans)
  return spans
}

function codeBlocksIn(doc, from, to, f) {
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'codeBlock') {
      f(node, pos)
      return false
    }
    return !node.isTextblock
  })
}

function decorationsOf(node, pos) {
  return spansFor(node).map((s) => Decoration.inline(pos + 1 + s.from, pos + 1 + s.to, { class: s.class }))
}

/**
 * The part of the new document that differs from the old one (from the first
 * to the last difference), a little wider; null when nothing changed.
 */
export function changedRange(oldDoc, newDoc) {
  const start = oldDoc.content.findDiffStart(newDoc.content)
  if (start == null) return null
  const end = oldDoc.content.findDiffEnd(newDoc.content)
  let endB = end ? end.b : newDoc.content.size
  const endA = end ? end.a : oldDoc.content.size
  const overlap = start - Math.min(endA, endB)
  if (overlap > 0) endB += overlap
  const size = newDoc.content.size
  const from = Math.max(0, Math.min(start, size) - 1)
  return { from, to: Math.min(size, Math.max(from, endB) + 1) }
}

function allDecorations(doc) {
  const all = []
  codeBlocksIn(doc, 0, doc.content.size, (node, pos) => all.push(...decorationsOf(node, pos)))
  return DecorationSet.create(doc, all)
}

export function codeHighlightPlugin() {
  return new Plugin({
    key: new PluginKey('mdCodeHighlight'),
    state: {
      init(_config, { doc }) {
        return allDecorations(doc)
      },
      apply(tr, set) {
        if (!tr.docChanged) return set
        const doc = tr.doc
        const range = changedRange(tr.before, doc)
        if (!range) return set.map(tr.mapping, doc)
        // a change all over the document (replace all): start again; the
        // colours of the blocks that did not change are remembered
        if (tr.steps.length > 200) return allDecorations(doc)
        set = set.map(tr.mapping, doc)
        codeBlocksIn(doc, range.from, range.to, (node, pos) => {
          const old = set.find(pos, pos + node.nodeSize)
          if (old.length) set = set.remove(old)
          const fresh = decorationsOf(node, pos)
          if (fresh.length) set = set.add(doc, fresh)
        })
        return set
      },
    },
    props: {
      decorations(state) {
        return this.getState(state)
      },
    },
  })
}
