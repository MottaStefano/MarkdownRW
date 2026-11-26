// Live, read-only GitHub-style preview used in the split view.
import { renderMarkdown, enhance } from '../markdown/render.js'

export class PreviewPane {
  constructor(el, scrollEl, { onLink } = {}) {
    this.el = el
    this.scrollEl = scrollEl
    this.timer = null
    this.lastText = null
    this.renderId = 0
    el.addEventListener('click', (e) => {
      const a = e.target.closest('a')
      if (!a) return
      e.preventDefault()
      const href = a.getAttribute('data-href') || a.getAttribute('href')
      if (href) onLink?.(href)
    })
  }

  update(text, immediate = false) {
    clearTimeout(this.timer)
    const go = () => this.render(text)
    if (immediate) go()
    else this.timer = setTimeout(go, 180)
  }

  async render(text) {
    if (text === this.lastText) return
    this.lastText = text
    const id = ++this.renderId
    const html = renderMarkdown(text)
    if (id !== this.renderId) return
    const top = this.scrollEl.scrollTop
    this.el.innerHTML = html
    this.scrollEl.scrollTop = top
    await enhance(this.el)
  }

  invalidate() {
    this.lastText = null
  }

  scrollToLine(line) {
    const nodes = this.el.querySelectorAll('[data-line]')
    let best = null
    let bestLine = -1
    let next = null
    for (const n of nodes) {
      const l = Number(n.getAttribute('data-line'))
      if (l <= line && l >= bestLine) {
        best = n
        bestLine = l
      } else if (l > line && (!next || l < Number(next.getAttribute('data-line')))) {
        next = n
      }
    }
    if (!best) {
      this.scrollEl.scrollTop = 0
      return
    }
    const base = this.scrollEl.getBoundingClientRect().top
    let y = best.getBoundingClientRect().top - base + this.scrollEl.scrollTop
    if (next && bestLine < line) {
      const nextLine = Number(next.getAttribute('data-line'))
      const ny = next.getBoundingClientRect().top - base + this.scrollEl.scrollTop
      y += ((line - bestLine) / Math.max(1, nextLine - bestLine)) * (ny - y)
    }
    this.scrollEl.scrollTop = Math.max(0, y - 12)
  }
}
