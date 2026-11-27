// The page as the PDF export really makes it, in CSS pixels.
//
// The export gives the browser the size of the paper and the margins in inches
// (electron/main.cjs, pdfOptions). The browser turns them into whole points
// (1/72 inch: the paper rounded up, the margins cut down) and then into pixels,
// so the area of the text is a few pixels larger than what the millimetres say:
// an A4 with 20 mm margins holds 646 × 974 px of text, not 642.5 × 971.3.
// These rules were measured on real PDFs (thirteen formats and margins) and are
// used by the page view of the editor, which must end its pages where the PDF does.

const points = (mm) => Math.fround((Math.max(0, Number(mm) || 0) / 25.4) * 72)
const pixels = (pt) => Math.floor((pt * 4) / 3) + 1

/**
 * @param {{ width: number, height: number, margins: { top: number, right: number, bottom: number, left: number } }} g millimetres (resolvePdfGeometry)
 * @returns {{ width: number, height: number, top: number, right: number, bottom: number, left: number, contentWidth: number, contentHeight: number }} CSS pixels
 */
export function pdfPageBox(g) {
  const m = g.margins || {}
  const paper = { w: Math.ceil(points(g.width)), h: Math.ceil(points(g.height)) }
  const margin = { top: Math.trunc(points(m.top)), right: Math.trunc(points(m.right)), bottom: Math.trunc(points(m.bottom)), left: Math.trunc(points(m.left)) }
  // the sheet of the PDF: whole points, written in 1/300 of an inch
  const sheet = (pt) => Math.round((pt * 25) / 6) / 3.125
  const width = sheet(paper.w)
  const height = sheet(paper.h)
  const contentWidth = Math.max(1, pixels(paper.w - margin.left - margin.right))
  const contentHeight = Math.max(1, pixels(paper.h - margin.top - margin.bottom))
  const left = Math.round((margin.left * 4) / 3)
  const top = Math.round((margin.top * 4) / 3)
  return { width, height, top, left, right: width - left - contentWidth, bottom: height - top - contentHeight, contentWidth, contentHeight }
}
