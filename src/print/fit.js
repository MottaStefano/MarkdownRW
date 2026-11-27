// How what is wider than the text area is made to fit: the same rule for the
// PDF (print/main.js) and for the page view of the editor (editor/pages.js).
// Nothing may go beyond the right edge of the page: the browser would then make
// the whole document smaller to make it fit.

/** What can be wider than the page and is scaled down: tables, formulas on their own line. */
export const WIDE = 'table, .katex-display'

/**
 * @param {number} width width of the element when nothing limits it
 * @param {number} available width it has on the page
 * @returns {null | { zoom: number, wrap: boolean }} null when it fits as it is;
 *   otherwise the scale (half size at most) and whether its words must break too
 */
export function tableFit(width, available) {
  if (!available || !width || width <= available + 1) return null
  const scale = available / width
  return { zoom: Math.max(0.5, Math.floor(scale * 100) / 100), wrap: scale < 0.5 }
}

/** Width inside an element, without its padding. */
export function innerWidth(el) {
  const cs = getComputedStyle(el)
  return el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
}

/**
 * Scales an element down until it fits in the room it has. Its `zoom` (and, for
 * a table that would need less than half size, the class `wrap-anywhere`) are
 * set on the element itself, which must be laid out as on paper: at the width
 * of the text area, on a screen at 100%.
 * @param {HTMLElement} el a table or a block (see WIDE)
 * @param {number} available the width it has, in the pixels of its container
 * @returns {null | { zoom: number, wrap: boolean }} null when it fits as it is
 */
export function fitWide(el, available) {
  el.style.zoom = ''
  el.classList.remove('wrap-anywhere')
  const fit = tableFit(Math.max(el.offsetWidth, el.scrollWidth), available)
  if (!fit) return null
  if (fit.wrap) el.classList.add('wrap-anywhere')
  let zoom = fit.zoom
  for (let i = 0; i < 20; i++) {
    el.style.zoom = String(zoom)
    // A scaled table is not exactly its width times the scale (its borders do
    // not get thinner than one pixel, small text is a little wider): checked on
    // the result, with one pixel to spare.
    const tooWide = el.scrollWidth > el.clientWidth + 0.5 || (el.offsetWidth + 0.5) * zoom > available - 1
    if (!tooWide || zoom <= 0.3) break
    zoom = Math.round((zoom - 0.01) * 100) / 100
  }
  return { zoom, wrap: fit.wrap }
}
