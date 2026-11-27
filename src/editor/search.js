// Find & replace for the visual editor (ProseMirror plugin with decorations).
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export const searchKey = new PluginKey('mdSearch')

export function buildRegExp({ term, caseSensitive, regex, wholeWord }) {
  if (!term) return null
  let src = regex ? term : term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (wholeWord) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`
  try {
    return new RegExp(src, 'gu' + (caseSensitive ? '' : 'i'))
  } catch {
    return null
  }
}

function findMatches(doc, re) {
  const results = []
  if (!re) return results
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    let text = ''
    const map = []
    node.forEach((child, offset) => {
      const start = pos + 1 + offset
      if (child.isText) {
        for (let i = 0; i < child.text.length; i++) map.push(start + i)
        text += child.text
      } else {
        map.push(start)
        text += child.type.name === 'softBreak' ? ' ' : '￼'
      }
    })
    re.lastIndex = 0
    let m
    while ((m = re.exec(text))) {
      if (!m[0].length) {
        re.lastIndex++
        continue
      }
      results.push({ from: map[m.index], to: map[m.index + m[0].length - 1] + 1, text: m[0] })
      if (results.length > 5000) return false
    }
    return false
  })
  return results
}

function decorate(doc, matches, current) {
  if (!matches.length) return DecorationSet.empty
  return DecorationSet.create(
    doc,
    matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === current ? 'search-match is-current' : 'search-match' })),
  )
}

const empty = { query: null, re: null, matches: [], current: -1, decorations: DecorationSet.empty }

const LAZY_SIZE = 400000 // characters

export const SearchExtension = Extension.create({
  name: 'mdSearch',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: searchKey,
        state: {
          init: () => empty,
          apply(tr, value, _old, newState) {
            const meta = tr.getMeta(searchKey)
            if (meta) {
              if (meta.clear) return empty
              const query = meta.query !== undefined ? meta.query : value.query
              const re = query ? buildRegExp(query) : null
              const matches = findMatches(newState.doc, re)
              let current = meta.current !== undefined ? meta.current : value.current
              if (meta.query !== undefined) {
                // first match after the cursor
                const from = newState.selection.from
                current = matches.findIndex((m) => m.from >= from)
                if (current < 0) current = matches.length ? 0 : -1
              }
              if (current >= matches.length) current = matches.length - 1
              return { query, re, matches, current, decorations: decorate(newState.doc, matches, current) }
            }
            if (tr.docChanged && value.query) {
              // In a large document searching again at every key press makes
              // typing slow: the matches just follow the change, and the search
              // runs again when typing pauses (see view() below).
              if (newState.doc.content.size > LAZY_SIZE && tr.steps.length <= 20) {
                const matches = []
                for (const m of value.matches) {
                  const from = tr.mapping.map(m.from, 1)
                  const to = tr.mapping.map(m.to, -1)
                  if (to > from) matches.push({ ...m, from, to })
                }
                const current = Math.min(value.current, matches.length - 1)
                return { ...value, matches, current, decorations: value.decorations.map(tr.mapping, tr.doc), stale: true }
              }
              const matches = findMatches(newState.doc, value.re)
              const current = Math.min(value.current, matches.length - 1)
              return { ...value, matches, current, decorations: decorate(newState.doc, matches, current) }
            }
            return value
          },
        },
        props: {
          decorations(state) {
            return searchKey.getState(state).decorations
          },
        },
        view() {
          let timer = null
          return {
            update(view) {
              if (!searchKey.getState(view.state).stale) return
              clearTimeout(timer)
              timer = setTimeout(() => {
                if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(searchKey, { refresh: true }))
              }, 400)
            },
            destroy() {
              clearTimeout(timer)
            },
          }
        },
      }),
    ]
  },
})

function info(editor) {
  const s = searchKey.getState(editor.state)
  return { count: s.matches.length, current: s.current }
}

function selectCurrent(editor) {
  const s = searchKey.getState(editor.state)
  const m = s.matches[s.current]
  if (!m) return
  const tr = editor.state.tr.setSelection(TextSelection.create(editor.state.doc, m.from, m.to)).scrollIntoView()
  editor.view.dispatch(tr)
}

export function setSearchQuery(editor, query) {
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, { query: query && query.term ? query : null }))
  return info(editor)
}

export function clearSearch(editor) {
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, { clear: true }))
}

export function searchStep(editor, dir = 1) {
  const s = searchKey.getState(editor.state)
  if (!s.matches.length) return info(editor)
  const current = (s.current + dir + s.matches.length) % s.matches.length
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, { current }))
  selectCurrent(editor)
  return info(editor)
}

function expandReplacement(s, match, replacement) {
  if (!s.query.regex) return replacement
  const re = new RegExp(s.re.source, s.re.flags.replace('g', ''))
  return match.text.replace(re, replacement)
}

export function searchReplace(editor, replacement) {
  const s = searchKey.getState(editor.state)
  const m = s.matches[s.current]
  if (!m) return info(editor)
  const text = expandReplacement(s, m, replacement)
  const tr = editor.state.tr
  if (text) tr.insertText(text, m.from, m.to)
  else tr.delete(m.from, m.to)
  editor.view.dispatch(tr)
  const after = searchKey.getState(editor.state)
  if (after.matches.length) {
    const next = after.matches.findIndex((x) => x.from >= m.from + text.length)
    editor.view.dispatch(editor.state.tr.setMeta(searchKey, { current: next < 0 ? 0 : next }))
    selectCurrent(editor)
  }
  return info(editor)
}

export function searchReplaceAll(editor, replacement) {
  const s = searchKey.getState(editor.state)
  if (!s.matches.length) return { count: 0, current: -1, replaced: 0 }
  const tr = editor.state.tr
  const n = s.matches.length
  for (let i = n - 1; i >= 0; i--) {
    const m = s.matches[i]
    const text = expandReplacement(s, m, replacement)
    if (text) tr.insertText(text, m.from, m.to)
    else tr.delete(m.from, m.to)
  }
  // one search at the end; no automatic links for thousands of changes
  tr.setMeta(searchKey, { refresh: true })
  tr.setMeta('preventAutolink', true)
  editor.view.dispatch(tr)
  return { ...info(editor), replaced: n }
}
