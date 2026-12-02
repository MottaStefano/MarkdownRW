// Node views for the visual editor (DOM only, created when the editor mounts).
import { renderMarkdown, enhance, renderKatex, renderMermaidInto, sanitize } from '../markdown/render.js'
import { ALERT_ICONS, ALERT_LABELS } from '../markdown/plugins/render-extras.js'
import { t, kbd } from '../i18n/i18n.js'
import { commentText } from './comments.js'

const RAW_LABELS = {
  html: 'HTML',
  comment: t('Commento'),
  pagebreak: t('Interruzione di pagina'),
  footnote: t('Nota a piè di pagina'),
  frontmatter: t('Intestazione YAML (front matter)'),
  refdef: t('Definizioni di link'),
  unknown: 'Markdown',
}

export const CODE_LANGUAGES = [
  'bash', 'c', 'cpp', 'csharp', 'css', 'diff', 'go', 'html', 'ini', 'java', 'javascript', 'json', 'kotlin', 'latex',
  'lua', 'makefile', 'markdown', 'matlab', 'mermaid', 'perl', 'php', 'plaintext', 'powershell', 'python', 'r', 'ruby',
  'rust', 'scss', 'shell', 'sql', 'swift', 'toml', 'typescript', 'vbnet', 'xml', 'yaml',
]

function debounce(fn, ms) {
  let t = null
  return (...args) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), ms)
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
}

function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

function ensureLanguageList() {
  if (document.getElementById('md-languages')) return
  const list = el('datalist')
  list.id = 'md-languages'
  for (const l of CODE_LANGUAGES) {
    const o = document.createElement('option')
    o.value = l
    list.appendChild(o)
  }
  document.body.appendChild(list)
}

// ---------------------------------------------------------------- code block

function codeBlockView(hooks) {
  return ({ node, editor, getPos }) => {
    ensureLanguageList()
    let current = node
    const dom = el('div', 'md-codeblock')
    const header = el('div', 'md-codeblock-header')
    header.contentEditable = 'false'
    const input = el('input', 'md-codeblock-lang')
    input.placeholder = t('linguaggio')
    input.title = t('Linguaggio del codice (per la colorazione)')
    input.setAttribute('list', 'md-languages')
    input.spellcheck = false
    input.value = node.attrs.language || ''
    const copy = el('button', 'md-codeblock-copy', t('Copia'))
    copy.type = 'button'
    copy.title = t('Copia il codice negli appunti')
    header.append(input, copy)
    const pre = el('pre')
    const code = el('code')
    pre.appendChild(code)
    const preview = el('div', 'md-codeblock-preview')
    preview.contentEditable = 'false'
    preview.hidden = true
    dom.append(header, pre, preview)

    const applyLanguage = () => {
      const pos = getPos()
      if (typeof pos !== 'number') return
      // the language is the first word; what follows it stays in the "info" of the block
      const info = input.value.replace(/`/g, '').trim().replace(/\s+/g, ' ') || null
      const lang = info ? info.split(' ')[0] : null
      if (lang === (current.attrs.language || null) && info === (current.attrs.info || lang)) return
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, language: lang, info }))
    }
    input.addEventListener('change', applyLanguage)
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        applyLanguage()
        editor.commands.focus()
      }
    })
    // a click on the diagram puts the cursor in its code
    preview.addEventListener('click', () => {
      const pos = getPos()
      if (typeof pos !== 'number' || !editor.isEditable) return
      editor.chain().setTextSelection(pos + 1).focus().run()
    })
    copy.addEventListener('click', () => {
      navigator.clipboard?.writeText(current.textContent)
      copy.textContent = t('Copiato')
      setTimeout(() => (copy.textContent = t('Copia')), 1200)
    })

    let lastSource = null
    const refreshPreview = debounce(() => {
      if ((current.attrs.language || '').toLowerCase() === 'mermaid') {
        preview.hidden = false
        if (current.textContent !== lastSource) {
          lastSource = current.textContent
          if (lastSource.trim()) renderMermaidInto(preview, lastSource)
          else preview.textContent = t('Scrivi il diagramma Mermaid qui sopra')
        }
      } else if (!preview.hidden) {
        preview.hidden = true
        preview.innerHTML = ''
        lastSource = null
      }
    }, 350)
    const setLangClass = () => {
      code.className = current.attrs.language ? 'hljs language-' + current.attrs.language : 'hljs'
    }
    setLangClass()
    refreshPreview()

    return {
      dom,
      contentDOM: code,
      update(updated) {
        if (updated.type !== current.type) return false
        current = updated
        if (document.activeElement !== input) input.value = updated.attrs.language || ''
        setLangClass()
        refreshPreview()
        return true
      },
      stopEvent(e) {
        return header.contains(e.target) || preview.contains(e.target)
      },
      ignoreMutation(m) {
        if (header.contains(m.target) || preview.contains(m.target)) return true
        return m.type === 'attributes' && m.target === code
      },
    }
  }
}

// ---------------------------------------------------------------- math

function mathView(display, hooks) {
  return ({ node, getPos, editor }) => {
    let current = node
    const dom = el(display ? 'div' : 'span', display ? 'md-math-block' : 'md-math-inline')
    dom.contentEditable = 'false'
    dom.title = t('Formula LaTeX: doppio clic per modificare')
    const render = () => {
      const tex = current.attrs.latex || ''
      if (!tex.trim()) {
        dom.textContent = display ? t('Formula vuota (doppio clic per scriverla)') : '∅'
        dom.classList.add('is-empty')
      } else {
        dom.classList.remove('is-empty')
        renderKatex(tex, display || current.attrs.syntax === '$$', dom)
      }
    }
    render()
    dom.addEventListener('dblclick', (e) => {
      e.preventDefault()
      if (!editor.isEditable) return
      const pos = getPos()
      if (typeof pos === 'number') hooks.editMath?.({ pos, latex: current.attrs.latex, display })
    })
    return {
      dom,
      update(updated) {
        if (updated.type !== current.type) return false
        const changed = updated.attrs.latex !== current.attrs.latex || updated.attrs.syntax !== current.attrs.syntax
        current = updated
        if (changed) render()
        return true
      },
      selectNode() {
        dom.classList.add('ProseMirror-selectednode')
      },
      deselectNode() {
        dom.classList.remove('ProseMirror-selectednode')
      },
      stopEvent: (e) => e.type === 'dblclick',
      ignoreMutation: () => true,
    }
  }
}

// ---------------------------------------------------------------- raw (protected) blocks

// Source editors of protected blocks that are open right now: their text is
// not in the document until applied, so saving/switching view applies them.
const openRawEditors = new Set()

export function commitOpenRawEditors() {
  for (const ed of [...openRawEditors]) ed.finish(true)
}

export function hasOpenRawEditors() {
  return openRawEditors.size > 0
}

function autosize(ta) {
  const fit = () => {
    ta.style.height = 'auto'
    ta.style.height = Math.min(ta.scrollHeight + 4, 600) + 'px'
  }
  ta.addEventListener('input', fit)
  requestAnimationFrame(fit)
}

function rawView(hooks) {
  return ({ node, getPos, editor }) => {
    let current = node
    let editing = null
    const dom = el('div', 'md-raw')
    dom.contentEditable = 'false'
    const badge = el('div', 'md-raw-badge')
    const body = el('div', 'md-raw-body')
    dom.append(badge, body)

    const render = () => {
      const kind = current.attrs.kind
      const src = current.attrs.source || ''
      dom.dataset.kind = kind
      // not on paper: the page view shows only a mark for it (styles/pages.css)
      dom.classList.toggle('is-meta', kind === 'comment' || kind === 'refdef' || kind === 'pagebreak' || kind === 'footnote')
      dom.classList.toggle('is-front', kind === 'frontmatter')
      badge.textContent = t('{label} — doppio clic per modificare', { label: RAW_LABELS[kind] || t('Blocco') })
      body.innerHTML = ''
      if (kind === 'frontmatter' || kind === 'refdef') {
        body.appendChild(el('pre', 'md-raw-pre', src))
      } else if (kind === 'comment') {
        body.textContent = src.replace(/^<!--\s*/, '').replace(/\s*-->$/, '')
      } else if (kind === 'pagebreak') {
        body.textContent = t('Interruzione di pagina')
      } else if (kind === 'footnote') {
        const m = /^\[\^([^\]]+)\]:[ \t]*([\s\S]*)$/.exec(src)
        const label = m ? m[1] : '?'
        const text = m ? m[2].replace(/^ {1,4}/gm, '') : src
        body.innerHTML = `<div class="md-footnote-def"><span class="md-fn-label">${escapeHtml(label)}</span><div class="md-fn-text">${renderMarkdown(text)}</div></div>`
        enhance(body)
      } else {
        body.innerHTML = renderMarkdown(src)
        enhance(body)
      }
    }
    render()

    const startEdit = () => {
      if (editing || !editor.isEditable) return
      const ta = el('textarea', 'md-raw-editor')
      ta.value = current.attrs.source || ''
      ta.spellcheck = false
      const bar = el('div', 'md-raw-actions')
      const ok = el('button', 'btn btn-primary', t('Applica'))
      const cancel = el('button', 'btn', t('Annulla'))
      const hint = el('span', 'md-raw-hint', t('{apply} per applicare, {cancel} per annullare', { apply: kbd('Ctrl+Invio'), cancel: kbd('Esc') }))
      ok.type = cancel.type = 'button'
      bar.append(hint, cancel, ok)
      body.hidden = true
      dom.append(ta, bar)
      dom.classList.add('is-editing')
      autosize(ta)
      ta.focus()
      const finish = (apply) => {
        if (!editing) return
        const value = ta.value.replace(/\s+$/, '')
        const changed = value !== current.attrs.source
        openRawEditors.delete(editing)
        ta.remove()
        bar.remove()
        body.hidden = false
        dom.classList.remove('is-editing')
        editing = null
        const pos = getPos()
        if (apply && typeof pos === 'number' && changed) {
          if (!value.trim()) editor.view.dispatch(editor.state.tr.delete(pos, pos + current.nodeSize))
          else if (hooks.applyRawEdit) hooks.applyRawEdit(pos, current, value)
          else editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...current.attrs, source: value }))
        } else if (changed) {
          hooks.rawEditDone?.()
        }
        editor.commands.focus()
      }
      ta.addEventListener('input', () => hooks.rawInput?.())
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          finish(false)
        } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          finish(true)
        }
      })
      ok.addEventListener('click', () => finish(true))
      cancel.addEventListener('click', () => finish(false))
      editing = { finish }
      openRawEditors.add(editing)
    }

    dom.addEventListener('dblclick', (e) => {
      if (editing) return
      e.preventDefault()
      // a comment shown in the margin is changed there
      if (current.attrs.kind === 'comment' && hooks.editComment?.(getPos())) return
      startEdit()
    })
    hooks.registerRawEditor?.(dom, startEdit)

    return {
      dom,
      update(updated) {
        if (updated.type !== current.type) return false
        const changed = updated.attrs.source !== current.attrs.source || updated.attrs.kind !== current.attrs.kind
        current = updated
        if (changed && !editing) render()
        return true
      },
      selectNode() {
        dom.classList.add('ProseMirror-selectednode')
      },
      deselectNode() {
        dom.classList.remove('ProseMirror-selectednode')
      },
      stopEvent: (e) => (editing && dom.contains(e.target)) || e.type === 'dblclick',
      ignoreMutation: () => true,
      destroy() {
        if (editing) openRawEditors.delete(editing)
      },
    }
  }
}

// ---------------------------------------------------------------- inline HTML

function htmlInlineView() {
  return ({ node }) => {
    let current = node
    const dom = el('span')
    dom.contentEditable = 'false'
    const render = () => {
      const html = current.attrs.html || ''
      if (/^<img\b/i.test(html.trim())) {
        dom.className = 'md-html-img'
        dom.innerHTML = sanitize(html)
        dom.title = html
      } else {
        dom.className = 'md-html-inline'
        dom.textContent = html
        // the page view shows what the tag does on paper: a line break, or nothing
        const tag = /^<\/?([A-Za-z][A-Za-z0-9-]*)/.exec(html.trim())
        const comment = commentText(html)
        dom.dataset.tag = comment != null ? 'comment' : tag ? tag[1].toLowerCase() : ''
        dom.title = comment != null ? t('Commento: {text}', { text: comment }) : 'HTML: ' + html
      }
    }
    render()
    return {
      dom,
      update(updated) {
        if (updated.type !== current.type) return false
        if (updated.attrs.html !== current.attrs.html) {
          current = updated
          render()
        }
        return true
      },
      ignoreMutation: () => true,
    }
  }
}

// ---------------------------------------------------------------- blockquote / GitHub alerts

function blockquoteView() {
  return ({ node }) => {
    const alert = node.attrs.alert
    if (!alert) {
      const dom = document.createElement('blockquote')
      return { dom, contentDOM: dom, update: (u) => u.type === node.type && !u.attrs.alert }
    }
    const dom = el('div', `markdown-alert markdown-alert-${alert}`)
    dom.dataset.alert = alert
    const title = el('p', 'markdown-alert-title')
    title.contentEditable = 'false'
    title.innerHTML = (ALERT_ICONS[alert] || '') + escapeHtml(ALERT_LABELS[alert] || alert)
    const content = el('div', 'markdown-alert-content')
    dom.append(title, content)
    return {
      dom,
      contentDOM: content,
      update: (u) => u.type === node.type && u.attrs.alert === alert,
      ignoreMutation: (m) => title.contains(m.target),
    }
  }
}

export function createNodeViews(hooks = {}) {
  return {
    blockquote: blockquoteView(hooks),
    codeBlock: codeBlockView(hooks),
    mathInline: mathView(false, hooks),
    mathBlock: mathView(true, hooks),
    mdRaw: rawView(hooks),
    htmlInline: htmlInlineView(hooks),
  }
}
