# Markdown RW Guide

Welcome! **Markdown RW** lets you read and write Markdown (`.md`) files without knowing the syntax: you can work directly on the formatted text, as in a word processor, and switch to the source text whenever you like.

> [!TIP]
> This guide is a sample document: feel free to edit it for practice. It isn't saved unless you choose **File → Save as…**.

## The three views

| View | What it's for | Shortcut |
| :-------------- | :------------------------------------------------------------- | :---------: |
| **Rendered** | Read and edit the formatted document (as on GitHub) | `Ctrl+1` |
| **Source** | View and edit the original Markdown text | `Ctrl+2` |
| **Split** | Source on the left, live-updating preview on the right | `Ctrl+3` |

Your position in the document is kept when you switch from one view to another.

## Formatting without knowing the syntax

Select some text and use the toolbar at the top, or the shortcuts:

- **Bold** `Ctrl+B`, *italic* `Ctrl+I`, <ins>underline</ins> `Ctrl+U`, ~~strikethrough~~ `Ctrl+Shift+X`
- Superscript and subscript: E = mc<sup>2</sup>, H<sub>2</sub>O, CO<sub>2</sub> (`Ctrl+.` and `Ctrl+,`)
- <mark>Highlight</mark> `Ctrl+Shift+H` and `inline code` `Ctrl+E`
- Headings from the **Normal text ▾** menu, or `Ctrl+Alt+1` … `Ctrl+Alt+6`
- Links `Ctrl+K`: to open one, hold down **Ctrl** and click
- Special symbols with the **Ω** button: → ≤ ≥ ± × ÷ ° µ α β γ ∑ ∫ ∞ ✓ €
- Emoji by typing their name between two colons, as on GitHub: `:smile:` becomes :smile:

The same buttons also work in the *Source* view: they insert the Markdown syntax for you.

### Lists

1. Numbered list (`Ctrl+Shift+7`)
2. Use **Tab** and **Shift+Tab** to change the level
   - Nested bulleted list (`Ctrl+Shift+8`)
   - Another item
3. Third item

Task list (`Ctrl+Shift+9`), with clickable checkboxes:

- [x] Open a Markdown file
- [x] Switch from the rendered view to the source view
- [ ] Export the document to PDF

### Quotes and alerts

> A regular quote. Create it with the quotation marks button.

> [!NOTE]
> GitHub-style alerts (Note, Tip, Important, Warning, Caution) are inserted with the speech bubble button.

> [!WARNING]
> GitHub displays them with the same color and the same icon.

## Tables

Insert a table with the **Table ▾** button by choosing the rows and columns. When the cursor is inside a table, the same menu lets you add or delete rows and columns and align the content. As in Markdown, the first row is always the header, and alignment applies to the whole column.

| Element  | Symbol  | Atomic mass   |
| :------- | :-----: | ------------: |
| Hydrogen | H       |         1.008 |
| Carbon   | C       |        12.011 |
| Oxygen   | O       |        15.999 |

## Formulas

Formulas use LaTeX syntax, as on GitHub. Inline: $E = mc^2$, or $\Delta G = \Delta H - T\Delta S$. As a block:

$$
\int_0^{\infty} e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

**Double-click** a formula to edit it, with an instant preview.

## Code

```python
def greet(name: str) -> str:
    """Return a greeting."""
    return f"Hello, {name}!"

print(greet("world"))
```

You choose the block's language at the top right of the block itself.

## Diagrams

[Mermaid](https://mermaid.js.org) diagrams are drawn automatically:

```mermaid
flowchart LR
    A[.md file] --> B{View}
    B -->|Rendered| C[Visual editing]
    B -->|Source| D[Markdown text]
    C --> E[Export PDF]
    D --> E
```

## Footnotes and more

Footnotes[^1] are supported, as is HTML content.

<details>
<summary>Click to expand</summary>

HTML content and other elements that the visual editor can't edit appear as **protected blocks**: you see them rendered and edit them with a double-click.

</details>

[^1]: Here is a footnote. In the PDF it appears at the end of the document.

## Comments

To leave a note that appears neither in the PDF nor on GitHub, write a comment: press the speech balloon with the **+** on the toolbar (or `Ctrl+Alt+M`, or **Insert → New comment**), type the text and press **Enter**.<!-- This is a comment: a click opens it, a double-click edits it. --> In the file the comment is written as `<!-- text -->`, right after the word the cursor is in.

Comments appear to the right of the text, as in Word, level with the place they refer to; the text keeps only a small balloon. A click opens a comment in full, a double-click (or the pencil) edits it, the bin deletes it. **View → Comments in the margin** puts them back in the text, as they are written in the file.

## Exporting to PDF

Click the **PDF** button (or press `Ctrl+Shift+E`) and choose:

- the page size: A4, A3, A5, B5, Letter, Legal, Tabloid or **custom**;
- portrait or landscape orientation, and margins;
- the font (like GitHub or book style) and the text size;
- page numbers, a title at the top and bookmarks (the PDF outline built from the headings).

To force a page break, use **More ▾ → Page break (PDF)**.

## Page view

To see the document **as it will be printed**, click **Pages** in the status bar at the bottom (or press `Ctrl+Shift+P`, or choose **View → Page view**): the text appears on separate sheets, with the margins, the page number and the same page breaks as in the PDF. You keep typing as usual; the status bar shows which page you're on.

Page size, orientation, margins and font are the same as for PDF export: change them by clicking the page size at the bottom (for example **A4**) or with **File → Page setup…**. Footnotes appear at the end of the document, as in the PDF; comments, link definitions and page breaks, which don't appear on paper, are marked by a small sign in the left margin.

`Ctrl+Plus` and `Ctrl+Minus` zoom the page in or out without changing where lines and pages break.

## Light or dark theme

The sun or moon button at the bottom right (or `Ctrl+Shift+D`) switches between the light and dark themes; **View → Theme** also lets you follow the Windows theme. The PDF always has a white background.

## Language

Markdown RW speaks Italian, English, French, Spanish, German and Chinese. At first it uses the Windows language; to change it, choose **View → Language** or **File → Settings…**. Open windows switch to the new language right away, without losing the document or any unsaved changes. The menu language doesn't change the language of your documents or of the spell checker.

## Faithful to the original file

When you save, the parts of the document you haven't touched are written back **exactly** as they were: Markdown RW regenerates only the blocks you changed, and reads them back to check that they say what you see. Encoding, line endings (CRLF/LF) and blank lines are preserved.

## Useful shortcuts

| Action | Keys |
| :--------------------- | :--------------- |
| New / Open / Save | `Ctrl+N` / `Ctrl+O` / `Ctrl+S` |
| Save as | `Ctrl+Shift+S` |
| Find / Replace | `Ctrl+F` / `Ctrl+H` |
| Document outline | `Ctrl+Shift+O` |
| Page view | `Ctrl+Shift+P` |
| Light / dark theme | `Ctrl+Shift+D` |
| Export PDF / Print | `Ctrl+Shift+E` / `Ctrl+P` |
| Zoom in / Zoom out | `Ctrl+Plus` / `Ctrl+Minus` |
| Formula | `Ctrl+Shift+M` |
| New comment | `Ctrl+Alt+M` |
