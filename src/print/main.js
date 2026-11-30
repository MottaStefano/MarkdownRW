// Hidden window used by the main process to produce PDFs and printouts.
import 'katex/dist/katex.min.css'
import 'github-markdown-css/github-markdown-light.css'
import '../styles/content.css'
import '../styles/print.css'
import { renderMarkdown, enhance, waitForImages } from '../markdown/render.js'
import { setDocumentBaseUrl } from '../app/assets.js'
import { WIDE, fitWide, innerWidth } from './fit.js'
import { pdfPageBox } from './geometry.js'
import { t, language } from '../i18n/i18n.js'

document.documentElement.lang = language()

// A table (or a formula) wider than the text area would go beyond the edge of
// the page: it is scaled down to fit, to half size at most (a table that would
// need less also breaks its words). The measure is taken as the print lays the
// page out: at the width of the text area, on a screen at 100% whatever the
// scaling of this one (at 150% the borders are thinner and a table that fits
// here would not fit on paper).
function fitWideBlocks(article, geometry) {
  const printable = geometry && geometry.margins ? pdfPageBox(geometry).contentWidth : 0
  if (printable <= 40) return
  const root = document.documentElement
  const before = { width: article.style.width, zoom: root.style.zoom }
  root.style.zoom = String(1 / (window.devicePixelRatio || 1))
  article.style.width = printable + 'px'
  for (const el of article.querySelectorAll(WIDE)) fitWide(el, innerWidth(el.parentElement))
  article.style.width = before.width
  root.style.zoom = before.zoom
}

async function main() {
  const api = window.mdrw
  const job = await api.getPrintJob()
  const o = job.options || {}
  document.title = job.title || t('Documento')
  if (job.baseUrl) setDocumentBaseUrl(job.baseUrl)
  document.body.className = `print-body font-${o.font || 'sans'}`
  document.body.style.setProperty('--print-font-size', (o.fontSize || 11) + 'pt')
  if (job.geometry && job.geometry.margins) document.body.style.setProperty('--print-page-height', pdfPageBox(job.geometry).contentHeight + 'px')
  const article = document.getElementById('doc')
  article.innerHTML = renderMarkdown(job.markdown || '', { frontMatter: o.frontMatter ? 'show' : 'hide' })
  await enhance(article, { dark: false })
  // paper cannot be clicked or scrolled: collapsed sections are opened, wide
  // tables get smaller text
  article.querySelectorAll('details').forEach((d) => (d.open = true))
  await waitForImages(article)
  fitWideBlocks(article, job.geometry)
  try {
    await document.fonts.ready
  } catch {
    /* ignore */
  }
  const headings = [...article.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => h.textContent.trim())
  api.printReady({ ok: true, headings })
}

main().catch((err) => {
  window.mdrw?.printReady({ ok: false, error: String((err && err.message) || err) })
})
