# Markdown RW

A Markdown (`.md`) reader and editor for Windows that renders documents the way GitHub does.

- **Read** files rendered as on GitHub, or as Markdown source, and switch between the two at any time.
- **Edit** in both views.
- **Format without knowing the syntax.** The toolbar and keyboard shortcuts cover headings, bold, italic, underline, strikethrough, superscript, subscript and highlight. They also insert lists, quotes, alerts, tables, links, images, math and special symbols.
- **Export to PDF** with the page size you choose (A3, A4, A5, B5, Letter, Legal, Tabloid or custom). You also set orientation, margins, font, page numbers and bookmarks.
- **Page view.** Like Word, the document can be laid out on separate sheets. Pages start and end exactly where they will in the PDF.
- **Light or dark theme** with one click.
- **Six interface languages:** English, Italiano, Français, Español, Deutsch and 简体中文. By default the app follows the Windows display language; you can change it from **View → Language**.

![The rendered view](docs/screenshots/rendered.png)

| Split view (source + live preview) | Page view |
| :---: | :---: |
| ![Split view](docs/screenshots/split.png) | ![Page view](docs/screenshots/pages.png) |

| PDF export | Dark theme, French interface |
| :---: | :---: |
| ![PDF export](docs/screenshots/export-pdf.png) | ![Dark theme in French](docs/screenshots/dark-fr.png) |

## Installation

1. Download `MarkdownRW-Setup-<version>.exe` from the [Releases](../../releases) page, or build it yourself (see [Development](#development)), and run it.
2. Windows may warn that *"Windows protected your PC"*, because the installer is not digitally signed. Click **More info → Run anyway**.
3. The installation is for the current user only and needs no administrator rights. Shortcuts are added to the desktop and the Start menu.

### Opening .md files with a double click

The installer registers Markdown RW for `.md`, `.markdown`, `.mdown` and `.mkd` files, but Windows lets the user choose the default program. There are three ways to make the choice:

- the first time you double-click a `.md` file, Windows asks which app to use: choose **Markdown RW**, then **Always**;
- or use **Help → Open .md files with Markdown RW…**, which opens the right page of the Windows settings (click `.md` and choose Markdown RW);
- or right-click a `.md` file → **Open with → Choose another app → Markdown RW → Always**.

## Usage

| View | What it does | Keys |
| :--- | :--- | :---: |
| **Rendered** | The formatted document, editable directly | `Ctrl+1` |
| **Source** | The Markdown text, with syntax highlighting | `Ctrl+2` |
| **Split** | Source and a live preview side by side | `Ctrl+3` |

The toolbar works in every view. In the *Source* view it writes the Markdown syntax for you. **Help → Markdown RW guide** (`F1`) opens an interactive guide, in the interface language, with examples of every element.

### Main shortcuts

| Action | Keys |
| :--- | :--- |
| Bold / Italic / Underline | `Ctrl+B` / `Ctrl+I` / `Ctrl+U` |
| Strikethrough | `Ctrl+Shift+X` |
| Superscript / Subscript | `Ctrl+.` / `Ctrl+,` |
| Highlight / Inline code | `Ctrl+Shift+H` / `Ctrl+E` |
| Heading 1…6 / Normal text | `Ctrl+Alt+1…6` / `Ctrl+Alt+0` |
| Bulleted / numbered / task list | `Ctrl+Shift+8` / `7` / `9` |
| Quote / Code block | `Ctrl+Shift+B` / `Ctrl+Alt+C` |
| Link / Math | `Ctrl+K` / `Ctrl+Shift+M` |
| Find / Replace | `Ctrl+F` / `Ctrl+H` |
| Export PDF / Print | `Ctrl+Shift+E` / `Ctrl+P` |
| Document outline | `Ctrl+Shift+O` |
| Page view | `Ctrl+Shift+P` |
| Light / dark theme | `Ctrl+Shift+D` |
| New comment | `Ctrl+Alt+M` |
| Zoom in / out (text or sheet) | `Ctrl++` / `Ctrl+-` |

### Page view

The **Pages** button in the status bar (`Ctrl+Shift+P`, or **View → Page view**) shows the document on separate sheets, one below the other. Each sheet has its margins, the page number and, if requested, the title at the top. Page size, orientation, margins and font are those of the PDF export. Change them with **File → Page setup…** or by clicking the page size in the status bar. You can keep typing as usual; the status bar shows *Page N of M*.

The pages are not an estimate. The text is laid out by the same engine that produces the PDF, with the same dimensions and the same rules:

- headings stay with the following paragraph;
- code blocks, quotes, images and table rows are not split;
- table headers repeat on each page;
- footnotes go at the end;
- tables that are too wide are scaled down.

On 64 real-world documents, every page starts at the same point as in the PDF. Zooming enlarges the sheet without moving line or page breaks. The page view is not available for documents with more than 2000 blocks, because it would slow down typing.

### Comments

Markdown has no comments of its own: the usual way to leave a note that GitHub, the PDF and the print do not show is an HTML comment, `<!-- … -->`. Markdown RW shows these comments beside the text, as Word does:

- the text keeps only a small speech balloon where each comment is; the comments are listed in a column on the right, level with their place (also in the page view, next to the sheet);
- a click opens a comment in full, a double click (or the pencil) edits it, the bin deletes it;
- **New comment** (the balloon with a **+** on the toolbar, `Ctrl+Alt+M`, or **Insert → New comment**) adds one after the word the cursor is in. A comment never starts a line of the file, where it would turn the rest of the line into raw HTML: at the start of a paragraph it becomes a comment of its own before it;
- **View → Comments in the margin** shows them in the text again, as they are written.

Citations in the pandoc and Quarto style, such as `[@Smith_2020]` or `[see @a; @b, p. 3]`, are written back as they are, without backslashes, when a paragraph is saved again.

### More features

- **Links** open with `Ctrl+click`:
  - links to other `.md` files open them in Markdown RW;
  - anchors (`#section`) jump to the matching heading;
  - linked documents, PDFs and images open in their own program;
  - other file types (programs, scripts…) are only shown in their folder, for safety;
  - network paths (`\\server\…`) are never opened or loaded.
- **Images**: paste them with `Ctrl+V` or drag them into the document. They are saved in an `images/` folder next to the file; the folder name can be changed in the settings.
- **Math** in LaTeX (`$…$` and `$$…$$`), **Mermaid diagrams**, **footnotes** and **alerts** (`> [!NOTE]`) all work as on GitHub.
- **Emoji**: typing `:smile:` gives 😄, as on GitHub. Pressing `Ctrl+Z` right after brings back the typed text.
- **Tables**: as in Markdown, the first row is always the header and alignment applies to a whole column. In the PDF, tables wider than the page are scaled down to fit.
- **Protected blocks**: whatever you type in their source is read back as Markdown. If it turns into ordinary text, the block becomes editable like the rest of the document.
- **Spell checker**, with suggestions in the right-click menu.
- **Read-only mode**: the padlock in the status bar prevents accidental edits. It can be turned on for every file in the settings.
- **Changes from other programs**: if another program changes the open file, Markdown RW reloads it, or asks what to do when you have unsaved changes.
- **Automatic recovery**: unsaved changes are put in a safe place every 20 seconds. After an unexpected shutdown (a crash, or Windows restarting for updates) the document reopens with your changes, and you can save or discard them.
- **Start screen** with recent files when the app opens without a document.
- **Very large documents** of several megabytes remain editable. A file whose single paragraph runs for thousands of lines (a log, a list of values with no blank lines) opens in the *Source* view, the only one where it stays fluid.
- **Files that are not text**: a binary file opened by mistake is shown read-only, so a keystroke and a save cannot damage it.
- **Export to HTML** and **Copy as formatted text** (to paste into Word or an e-mail) are in the *File* menu.

### Faithful to the original file

When you save, the blocks you did not change are written back **identical** to the original; only the blocks you touched are regenerated. Markdown RW also keeps:

- the encoding: UTF-8, UTF-8 with BOM, UTF-16 with or without BOM, or Windows-1252;
- the line endings: CRLF, LF or the old CR (you can change them from the status bar);
- the blank lines.

Saving goes through a temporary file, so a full disk or an interruption never leaves the document truncated. If nothing changed, the file is not rewritten.

Every regenerated block is **read back as a check**. Sometimes the Markdown just written would not match what you see; this happens with unusual mixes of bold, italic, superscript and web addresses stuck to the text. Then the block is written in a more explicit form, for example `<em>…</em>` instead of asterisks.

Some elements cannot be edited in the visual editor: raw HTML, the YAML front matter, link and footnote definitions. They appear as **protected blocks**, rendered normally; a double click edits their source.

### Command-line export

```powershell
& "$env:LOCALAPPDATA\Programs\MarkdownRW\MarkdownRW.exe" --export-pdf document.md --out document.pdf --page A4
```

When the app comes from the Microsoft Store, the `MarkdownRW` command works from any folder:

```powershell
MarkdownRW --export-pdf document.md --out document.pdf --page A4
```

Options:

- `--page A3|A4|A5|B5|Letter|Legal|Tabloid`, or a custom size such as `--page 160x240` (mm);
- `--landscape`;
- `--margin 20` (mm);
- `--serif`;
- `--font-size 11`;
- `--no-page-numbers`;
- `--no-outline`.

## Development

You need [Node.js](https://nodejs.org) 22 or later. It does not have to be installed system-wide. Extract the portable (zip) version into the project's `.tools\node` folder, which git ignores, and add it to the session's `PATH`:

```powershell
$env:Path = "$PWD\.tools\node;" + $env:Path
```

```powershell
npm install
```

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Runs the interface in the browser with live reload. Open http://localhost:5173; `?guida` opens the guide and `?lang=fr` picks a language. |
| `npm start` | Builds and starts the desktop app. |
| `npm test` | Runs the automated tests: Markdown round-trip fidelity, the 652 examples of the CommonMark spec, cases found by the stress tests, PDF page measurements and translation completeness. |
| `npm run test:stress` | Runs the stress tests on real Markdown files and random editing sessions (see below). |
| `npm run notices` | Regenerates `THIRD_PARTY_NOTICES.md` from the packages really included in the app. |
| `npm run dist` | Builds the installer in `release\`. |
| `npm run dist:store` | Builds the Microsoft Store package (`release\MarkdownRW-<version>.appx`, see below). |

### Microsoft Store package

`npm run dist:store` builds an MSIX package for the Microsoft Store. The package is not signed: the Store signs it when it is published. Its identity (name and publisher) is set in the `appx` section of `package.json`. `build/appxmanifest.xml` declares the Markdown file types and the `MarkdownRW` command. The logos and tiles in `build/appx/` are made from `build/icon.png` by `python scripts/appx-assets.py build/icon.png build/appx` (needs Pillow).

The texts of the Store page, in the six languages, are in [store/listing.md](store/listing.md); the privacy policy is [PRIVACY.md](PRIVACY.md).

To try the package before uploading it, turn on **Developer Mode** (Windows Settings → System → For developers), extract the `.appx` like a zip file and register it with `Add-AppxPackage -Register <folder>\AppxManifest.xml`. Remove it afterwards from Settings → Apps.

### Translations

The interface text is written in Italian in the source code, and the Italian text is also the translation key: `t('Salva con nome…')`. The other languages are dictionaries in `electron/locales/<language>.json`, shared by the main process and the interface. The in-app guide has one file per language in `docs/guide/`.

`node scripts/i18n-keys.mjs` lists:

- keys missing from a dictionary;
- entries no longer used;
- placeholders (`{n}`) that differ from the key.

The same check runs in `npm test`.

### End-to-end tests

A few environment variables are used by the end-to-end tests of the desktop app (`electron .` or the installed executable). Normal use ignores them.

| Variable | Effect |
| :--- | :--- |
| `MDRW_USER_DATA` | A separate settings folder, so the real one is left alone. |
| `MDRW_E2E`, `MDRW_E2E_OUT` | Runs the given JS script in the first window, saves its result as JSON and closes the app. The script can use the hooks in the table below. |
| `MDRW_CAPTURE`, `MDRW_CAPTURE_DELAY`, `MDRW_CAPTURE_EXIT` | Saves a PNG screenshot of the window after the given delay (ms). |

| Hook | Use |
| :--- | :--- |
| `window.mdrwApp` | the application |
| `window.mdrwApp.debug` | reads the Markdown back |
| `window.mdrw.e2eInput` | sends real keyboard and mouse events |
| `window.mdrw.e2eInfo` | lists the windows |
| `window.mdrw.e2eCapture(file)` | takes a screenshot |
| `window.mdrw.e2ePdf(job, file)` | writes a PDF without dialogs |

The **stress tests** (`tests/stress/`) are kept apart from the normal tests because they take a few minutes:

- `corpus.stress.js` reads every `.md` file in one or more folders. Each file must come back identical when untouched, and rewriting one block at a time must not change its meaning.
- `edit-fuzz.stress.js` performs thousands of random operations in the visual editor: typing, formats, lists, tables, links, paste, undo, save and reopen. After each one it saves, reads back and compares: what you see must be what is saved.

| Variable | Effect |
| :--- | :--- |
| `MDRW_CORPUS` | Folders with the files to use, separated by `;`. The default is the READMEs in `node_modules`. |
| `MDRW_FUZZ_SEEDS`, `MDRW_FUZZ_OPS`, `MDRW_FUZZ_DOCS` | The number of sessions per document, of operations per session and of documents. |
| `MDRW_FUZZ_SEED`, `MDRW_FUZZ_ONLY` | Repeat one session: the first seed and part of the file name. |
| `MDRW_STRESS_REPORT` | A JSON file in which to write the details of failed cases. |

On GitHub every push runs the tests (GitHub Actions). Pushing a `v…` tag (for example `git tag v1.2.0` and `git push --tags`) builds the installer and publishes it as a *release*. The same run also builds the Microsoft Store package, available among the run's downloadable files (*artifacts*), ready to upload in Partner Center.

```text
electron/          main process (windows, menus, files, PDF), preload, dictionaries (locales/)
src/markdown/      Markdown ⇄ editor parser and serializer, GitHub-style renderer
src/editor/        visual editor (TipTap/ProseMirror) and source editor (CodeMirror)
src/ui/            toolbar, dialogs, search, outline
src/app/           application controller and system access
src/i18n/          interface language
docs/guide/        built-in guide, one file per language
build/             icons, installer script, Microsoft Store manifest and images (appx/)
store/             texts of the Microsoft Store page
tests/             automated tests
```

The design notes ([PIANO.md](PIANO.md)) are in Italian.

## Known limitations

- The installer is not digitally signed (see the SmartScreen warning above).
- Markdown has no text colours, paragraph alignment or font sizes. To stay compatible with GitHub, the editor does not offer them. Underline and highlight are saved as `<ins>` and `<mark>`.
- HTML blocks that wrap other Markdown (such as `<details>` or `<div align="center">`) are rendered, but in the *Rendered* view their source is edited with a double click.
- A file with mixed line endings (CRLF and LF together) is made uniform at the first save after a change.
- As on GitHub, a web address written as plain text becomes a link when the file is reopened. Removing the link from an address has no lasting effect.
- In the *Rendered* view a single paragraph thousands of lines long is slow to edit, which is why such files open in the *Source* view.
- These lists are protected blocks:
  - a list that contains a link definition (`[ref]: address`);
  - a list that mixes ordinary items and checkboxes.
- A UTF-8 file with a few invalid bytes still opens, with a warning. The unreadable characters are shown as `�` and stay that way when saved.

## License

Markdown RW is released under the [MIT License](LICENSE). It collects no data: see the [privacy policy](PRIVACY.md).

The app bundles open-source libraries such as TipTap/ProseMirror, CodeMirror, markdown-it, KaTeX, Mermaid, highlight.js and DOMPurify. They are listed with their licenses in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). All are permissive (MIT, ISC, BSD, Apache-2.0) and compatible with the MIT License, with one exception: `elkjs`, an optional Mermaid layout engine, is distributed unmodified under the Eclipse Public License 2.0. That license allows it to be shipped inside an MIT-licensed application.
