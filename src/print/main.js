// Hidden window used by the main process to produce PDFs and printouts.
import 'katex/dist/katex.min.css'
import 'github-markdown-css/github-markdown-light.css'
import '../styles/content.css'
import '../styles/print.css'
import { renderMarkdown, enhance, waitForImages } from '../markdown/render.js'
import { setDocumentBaseUrl } from '../app/assets.js'

// A table wider than the printable area would be cut at the edge of the page:
// it is scaled down to fit (to half size at most; beyond that its words break).
function fitTables(article, geometry) {
  const g = geometry
  const printable = g && g.margins ? ((g.width - g.margins.left - g.margins.right) * 96) / 25.4 : 0
  const before = article.style.width
  if (printable > 40) article.style.width = Math.floor(printable) + 'px'
  for (const table of article.querySelectorAll('table')) {
    const available = table.parentElement.clientWidth
    const width = table.offsetWidth
    if (!available || width <= available + 1) continue
    const scale = available / width
    if (scale < 0.5) table.classList.add('wrap-anywhere')
    table.style.zoom = String(Math.max(0.5, Math.floor(scale * 100) / 100))
  }
  article.style.width = before
}

async function main() {
  const api = window.mdrw
  const job = await api.getPrintJob()
  const o = job.options || {}
  document.title = job.title || 'Documento'
  if (job.baseUrl) setDocumentBaseUrl(job.baseUrl)
  document.body.className = `print-body font-${o.font || 'sans'}`
  document.body.style.setProperty('--print-font-size', (o.fontSize || 11) + 'pt')
  const article = document.getElementById('doc')
  article.innerHTML = renderMarkdown(job.markdown || '', { frontMatter: o.frontMatter ? 'show' : 'hide' })
  await enhance(article, { dark: false })
  // paper cannot be clicked or scrolled: collapsed sections are opened, wide
  // tables get smaller text
  article.querySelectorAll('details').forEach((d) => (d.open = true))
  await waitForImages(article)
  fitTables(article, job.geometry)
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
