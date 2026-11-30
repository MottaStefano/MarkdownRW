// markdown-it plugins used by the GitHub-like renderer (preview, PDF, HTML export).
import { t } from '../../i18n/i18n.js'

// ---------------------------------------------------------------- alerts  > [!NOTE]

export const ALERT_TYPES = ['note', 'tip', 'important', 'warning', 'caution']

export const ALERT_LABELS = {
  note: t('Nota'),
  tip: t('Suggerimento'),
  important: t('Importante'),
  warning: t('Attenzione'),
  caution: t('Cautela'),
}

const icon = (body) =>
  `<svg class="octicon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`

export const ALERT_ICONS = {
  note: icon('<circle cx="8" cy="8" r="6.3"/><path d="M8 7.2v4"/><circle cx="8" cy="4.9" r=".55" fill="currentColor"/>'),
  tip: icon('<path d="M8 1.6a4.4 4.4 0 0 0-2.5 8c.4.3.6.7.6 1.1v1h3.8v-1c0-.4.2-.8.6-1.1A4.4 4.4 0 0 0 8 1.6z"/><path d="M6.3 14.2h3.4"/>'),
  important: icon('<path d="M2.3 2.4h11.4v8.2H7.6l-3.1 3v-3H2.3z"/><path d="M8 4.6v2.9"/><circle cx="8" cy="9.1" r=".55" fill="currentColor"/>'),
  warning: icon('<path d="M8 1.9 14.7 13.6H1.3z"/><path d="M8 6.2v3.3"/><circle cx="8" cy="11.5" r=".55" fill="currentColor"/>'),
  caution: icon('<path d="M5.2 1.5h5.6l3.7 3.7v5.6l-3.7 3.7H5.2l-3.7-3.7V5.2z"/><path d="M8 4.6v3.8"/><circle cx="8" cy="11" r=".55" fill="currentColor"/>'),
}

const ALERT_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i

export function alertsPlugin(md) {
  md.core.ruler.after('block', 'github_alerts', (state) => {
    const tokens = state.tokens
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type !== 'blockquote_open') continue
      const p = tokens[i + 1]
      const inl = tokens[i + 2]
      if (!p || p.type !== 'paragraph_open' || !inl || inl.type !== 'inline') continue
      const m = ALERT_RE.exec(inl.content)
      if (!m) continue
      const type = m[1].toLowerCase()
      let depth = 0
      let j = i
      for (; j < tokens.length; j++) {
        if (tokens[j].type === 'blockquote_open') depth++
        else if (tokens[j].type === 'blockquote_close' && --depth === 0) break
      }
      tokens[i].tag = 'div'
      tokens[i].attrSet('class', `markdown-alert markdown-alert-${type}`)
      if (tokens[j]) tokens[j].tag = 'div'
      inl.content = inl.content.slice(m[0].length)
      const title = new state.Token('html_block', '', 0)
      title.content = `<p class="markdown-alert-title">${ALERT_ICONS[type]}${ALERT_LABELS[type]}</p>\n`
      if (!inl.content.trim()) tokens.splice(i + 1, 3, title)
      else tokens.splice(i + 1, 0, title)
    }
  })
}

// ---------------------------------------------------------------- task lists  - [ ] / - [x]

export function taskListPlugin(md) {
  md.core.ruler.after('inline', 'github_task_lists', (state) => {
    const tokens = state.tokens
    for (let i = 2; i < tokens.length; i++) {
      const inl = tokens[i]
      if (inl.type !== 'inline' || tokens[i - 1].type !== 'paragraph_open' || tokens[i - 2].type !== 'list_item_open') continue
      const first = inl.children && inl.children[0]
      if (!first || first.type !== 'text') continue
      const m = /^\[([ xX])\](?=\s|$)/.exec(first.content)
      if (!m) continue
      first.content = first.content.slice(3)
      const box = new state.Token('html_inline', '', 0)
      const line = tokens[i - 2].map ? tokens[i - 2].map[0] : ''
      box.content = `<input type="checkbox" class="task-list-item-checkbox" disabled${m[1] !== ' ' ? ' checked' : ''} data-task-line="${line}">`
      inl.children.unshift(box)
      tokens[i - 2].attrJoin('class', 'task-list-item')
      const level = tokens[i - 2].level - 1
      for (let k = i - 3; k >= 0; k--) {
        const t = tokens[k]
        if ((t.type === 'bullet_list_open' || t.type === 'ordered_list_open') && t.level === level) {
          if (!(t.attrGet('class') || '').includes('contains-task-list')) t.attrJoin('class', 'contains-task-list')
          break
        }
      }
    }
  })
}

// ---------------------------------------------------------------- heading ids (GitHub style)

export function slugify(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-')
}

export function anchorsPlugin(md) {
  md.core.ruler.after('inline', 'heading_ids', (state) => {
    const used = new Map()
    const tokens = state.tokens
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type !== 'heading_open') continue
      const inl = tokens[i + 1]
      const text = (inl.children || [])
        .filter((t) => t.type === 'text' || t.type === 'code_inline')
        .map((t) => t.content)
        .join('')
      let slug = slugify(text) || 'sezione'
      const n = used.get(slug) || 0
      used.set(slug, n + 1)
      if (n) slug += '-' + n
      tokens[i].attrSet('id', slug)
    }
  })
}

// ---------------------------------------------------------------- source line attributes

export function sourceLinePlugin(md) {
  md.core.ruler.push('source_lines', (state) => {
    for (const t of state.tokens) {
      if (!t.map) continue
      if (t.nesting === 1 || (t.nesting === 0 && t.block && t.type !== 'inline')) t.attrSet('data-line', String(t.map[0]))
    }
  })
}
