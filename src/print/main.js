// Hidden window used by the main process to produce PDFs and printouts.
import 'katex/dist/katex.min.css'
import 'github-markdown-css/github-markdown-light.css'
import '../styles/content.css'
import '../styles/print.css'
import { renderMarkdown, enhance, waitForImages } from '../markdown/render.js'
import { setDocumentBaseUrl } from '../app/assets.js'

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
  await waitForImages(article)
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
