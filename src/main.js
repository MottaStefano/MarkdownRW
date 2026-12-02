import 'katex/dist/katex.min.css'
import './styles/app.css'
import './styles/content.css'
import './styles/pages.css'
import './styles/comments.css'
import './styles/print.css'
import lightCss from 'github-markdown-css/github-markdown-light.css?inline'
import darkCss from 'github-markdown-css/github-markdown-dark.css?inline'
import { App } from './app/app.js'
import { markdownToDoc } from './markdown/parse.js'
import { docToMarkdown } from './markdown/serialize.js'
import { fingerprint } from './markdown/fingerprint.js'
import { renderMarkdown, enhance, waitForImages } from './markdown/render.js'
import { t, language } from './i18n/i18n.js'

document.documentElement.lang = language()

// GitHub styles for both themes, switched by <html data-theme>. :where() keeps
// the original specificity so our own overrides still apply.
const style = document.createElement('style')
style.id = 'github-markdown'
style.textContent = `:where(:root[data-theme="light"]) {\n${lightCss}\n}\n:where(:root[data-theme="dark"]) {\n${darkCss}\n}`
document.head.prepend(style)

const app = new App()
window.mdrwApp = app
// for the automated tests of the desktop app (see README)
app.debug = { markdownToDoc, docToMarkdown, fingerprint, renderMarkdown, enhance, waitForImages }
app.init().catch((err) => {
  console.error(err)
  const pre = document.createElement('pre')
  pre.className = 'fatal-error'
  pre.textContent = t('Errore all\'avvio: {error}', { error: err && err.stack ? err.stack : err })
  document.body.prepend(pre)
})
