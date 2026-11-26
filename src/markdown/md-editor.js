// markdown-it instance used to *tokenize* documents for the visual editor.
// It is configured to lose as little information as possible: links are not
// normalized or validated (that only matters when rendering / clicking), emoji
// shortcuts like ":)" are disabled (GitHub does not convert them), and footnotes
// are kept in place.
import MarkdownIt from 'markdown-it'
import { full as emojiPlugin } from 'markdown-it-emoji'
import { mathPlugin } from './plugins/math.js'
import { footnoteEditorPlugin } from './plugins/footnote-editor.js'

let instance = null

export function editorMarkdownIt() {
  if (!instance) instance = createEditorMarkdownIt()
  return instance
}

export function createEditorMarkdownIt() {
  const md = new MarkdownIt('default', {
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
  })
  // GitHub autolinks http(s):// and www. URLs and e-mail addresses, but not bare domains
  md.linkify.set({ fuzzyLink: false, fuzzyIP: false, fuzzyEmail: true })
  md.normalizeLink = (url) => url
  md.normalizeLinkText = (text) => text
  md.validateLink = () => true
  md.use(mathPlugin)
  md.use(footnoteEditorPlugin)
  md.use(emojiPlugin, { shortcuts: {} })
  return md
}
