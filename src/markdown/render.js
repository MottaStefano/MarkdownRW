// GitHub-like renderer: markdown -> sanitized HTML (+ KaTeX, highlight.js, Mermaid).
// Used by the split preview, by the "protected" raw blocks of the visual editor,
// and by the PDF / HTML export.
import MarkdownIt from 'markdown-it'
import footnotePlugin from 'markdown-it-footnote'
import { full as emojiPlugin } from 'markdown-it-emoji'
import katex from 'katex'
import hljs from 'highlight.js/lib/common'
import DOMPurify from 'dompurify'
import { mathPlugin } from './plugins/math.js'
import { alertsPlugin, taskListPlugin, anchorsPlugin, sourceLinePlugin } from './plugins/render-extras.js'
import { matchFrontMatter } from './parse.js'
import { resolveAssetUrl } from '../app/assets.js'
import { t } from '../i18n/i18n.js'

let md = null

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
}

function getRenderer() {
  if (md) return md
  md = new MarkdownIt('default', {
    html: true,
    linkify: true,
    typographer: false,
    highlight(code, lang) {
      const l = (lang || '').toLowerCase()
      if (l && hljs.getLanguage(l)) {
        try {
          return hljs.highlight(code, { language: l, ignoreIllegals: true }).value
        } catch {
          /* fall through */
        }
      }
      return ''
    },
  })
  md.linkify.set({ fuzzyLink: false, fuzzyIP: false, fuzzyEmail: true })
  const defaultValidate = md.validateLink.bind(md)
  md.validateLink = (url) => defaultValidate(url) || /^file:/i.test(url)
  md.use(mathPlugin)
    .use(footnotePlugin)
    .use(emojiPlugin, { shortcuts: {} })
    .use(alertsPlugin)
    .use(taskListPlugin)
    .use(anchorsPlugin)
    .use(sourceLinePlugin)

  const r = md.renderer.rules
  r.math_inline = (tokens, idx) => {
    const t = tokens[idx]
    const display = t.markup === '$$'
    return `<span class="math-${display ? 'display' : 'inline'}" data-tex="${escapeHtml(t.content)}"${display ? ' data-display="1"' : ''}></span>`
  }
  r.math_block = (tokens, idx) => {
    const t = tokens[idx]
    const line = t.map ? ` data-line="${t.map[0]}"` : ''
    return `<div class="math-block" data-tex="${escapeHtml(t.content)}" data-display="1"${line}></div>\n`
  }
  const fence = r.fence
  r.fence = (tokens, idx, options, env, self) => {
    const t = tokens[idx]
    const lang = t.info.trim().split(/\s+/)[0].toLowerCase()
    const line = t.map ? ` data-line="${t.map[0]}"` : ''
    if (lang === 'math') return `<div class="math-block" data-tex="${escapeHtml(t.content)}" data-display="1"${line}></div>\n`
    if (lang === 'mermaid') return `<div class="mermaid-block"${line}><pre class="mermaid-src">${escapeHtml(t.content)}</pre></div>\n`
    return fence(tokens, idx, options, env, self)
  }
  return md
}

const PURIFY_CONFIG = {
  USE_PROFILES: { html: true, svg: true },
  ADD_ATTR: ['data-line', 'data-tex', 'data-display', 'data-task-line', 'align', 'aria-hidden'],
  FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'option'],
}

let hookInstalled = false
const originalSrc = new WeakMap()
function installHook() {
  if (hookInstalled) return
  hookInstalled = true
  // Image paths are resolved *before* DOMPurify validates them: local files
  // (relative or absolute paths, file:///…) would otherwise be dropped, and
  // network paths (\\server\…) are refused here.
  DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
    if (node.nodeName !== 'IMG' || data.attrName !== 'src') return
    originalSrc.set(node, data.attrValue)
    const resolved = resolveAssetUrl(data.attrValue)
    if (!resolved) {
      data.keepAttr = false
      return
    }
    if (/^file:\/\/\//i.test(resolved)) {
      node.setAttribute('src', resolved)
      data.forceKeepAttr = true
      return
    }
    data.attrValue = resolved
  })
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'IMG') {
      const src = originalSrc.get(node)
      if (src != null) node.setAttribute('data-src', src)
      node.setAttribute('loading', 'eager')
    }
    if (node.tagName === 'A' && node.hasAttribute('href')) {
      node.setAttribute('data-href', node.getAttribute('href'))
    }
    if (node.tagName === 'INPUT' && node.getAttribute('type') !== 'checkbox') node.remove()
  })
}

export function sanitize(html) {
  installHook()
  return DOMPurify.sanitize(html, PURIFY_CONFIG)
}

/** markdown -> sanitized HTML string (math and diagrams are placeholders until enhance()). */
export function renderMarkdown(text, { frontMatter = 'show' } = {}) {
  const r = getRenderer()
  let prefix = ''
  let src = text
  const fm = matchFrontMatter(text)
  if (fm) {
    src = fm.replace(/[^\n]/g, '') + text.slice(fm.length)
    if (frontMatter === 'show') {
      const body = fm.replace(/^(---|\+\+\+)[^\n]*\n/, '').replace(/\n?(---|\.\.\.|\+\+\+)[ \t]*\n?$/, '')
      prefix = `<pre class="frontmatter" data-line="0"><code>${escapeHtml(body)}</code></pre>\n`
    }
  }
  return sanitize(prefix + r.render(src, {}))
}

export function renderInlineMarkdown(text) {
  return sanitize(getRenderer().renderInline(text))
}

export function renderKatex(tex, displayMode, el) {
  try {
    katex.render(tex, el, { displayMode, throwOnError: false, strict: 'ignore', output: 'html', trust: false })
  } catch (err) {
    el.textContent = tex
    el.classList.add('math-error')
    el.title = String(err.message || err)
  }
}

export function katexToString(tex, displayMode) {
  return katex.renderToString(tex, { displayMode, throwOnError: false, strict: 'ignore', output: 'html', trust: false })
}

let mermaidPromise = null
let mermaidCounter = 0
function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((m) => m.default)
  }
  return mermaidPromise
}

export function isDarkTheme() {
  return document.documentElement.dataset.theme === 'dark'
}

export async function renderMermaidInto(el, source, { dark = isDarkTheme() } = {}) {
  const id = 'mmd-' + ++mermaidCounter
  try {
    const mermaid = await loadMermaid()
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: dark ? 'dark' : 'default',
      fontFamily: '-apple-system, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
    })
    const { svg } = await mermaid.render(id, source)
    el.innerHTML = svg
    el.classList.remove('mermaid-error')
  } catch (err) {
    el.classList.add('mermaid-error')
    el.textContent = t('Diagramma non valido: {error}', { error: String((err && err.message) || err).split('\n')[0] })
    document.getElementById('d' + id)?.remove()
    document.getElementById(id)?.remove()
  }
}

/** Renders math and diagrams inside an element filled with renderMarkdown() output. */
export async function enhance(root, opts = {}) {
  root.querySelectorAll('[data-tex]').forEach((el) => {
    renderKatex(el.getAttribute('data-tex'), el.hasAttribute('data-display'), el)
  })
  const jobs = []
  root.querySelectorAll('.mermaid-block').forEach((block) => {
    const pre = block.querySelector('.mermaid-src')
    if (!pre) return
    const source = pre.textContent
    const target = document.createElement('div')
    target.className = 'mermaid-diagram'
    block.appendChild(target)
    jobs.push(
      renderMermaidInto(target, source, opts).then(() => {
        if (!target.classList.contains('mermaid-error')) pre.remove()
      }),
    )
  })
  await Promise.all(jobs)
}

export async function renderInto(root, text, opts = {}) {
  root.innerHTML = renderMarkdown(text, opts)
  await enhance(root, opts)
}

/** Waits until all images inside root have loaded (or failed), with a timeout. */
export function waitForImages(root, timeout = 8000) {
  const imgs = [...root.querySelectorAll('img')]
  const all = imgs.map(
    (img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((res) => {
            img.addEventListener('load', res, { once: true })
            img.addEventListener('error', res, { once: true })
          }),
  )
  return Promise.race([Promise.all(all), new Promise((res) => setTimeout(res, timeout))])
}
