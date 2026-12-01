# Microsoft Store listing

Texts and settings for the Markdown RW page in Partner Center, ready to paste. The package (`npm run dist:store`, see the README) declares six languages; each one gets its own listing below.

## Settings common to every language

| Field | Value |
| :--- | :--- |
| Category | Productivity (subcategory: none) |
| Privacy policy URL | <https://github.com/MottaStefano/MarkdownRW/blob/main/PRIVACY.md> |
| Website | <https://github.com/MottaStefano/MarkdownRW> |
| Support contact | <https://github.com/MottaStefano/MarkdownRW/issues> |
| Copyright and trademark info | © 2026 Stefano Motta |
| Developed by | Stefano Motta |
| Additional license terms | *(leave empty: the Store's standard license terms apply to the Store download; the source code is MIT, see LICENSE in the repository)* |
| What's new in this version | *(leave empty for the first submission, as Partner Center suggests; the texts below are for the next ones)* |
| Product features | One feature per box ("Add more" for the next one) |
| Keywords | Up to 7, one at a time (Enter after each) |
| Short description, short title, voice title | *(leave empty: used on Xbox)* |
| Pricing | Free |
| Age rating (IARC questionnaire) | Category "Productivity / utility"; no violence, sexual content, gambling or purchases; users cannot interact or share content with each other; the app does not share the user's location or personal data → rating 3+ / Everyone |
| Screenshots (1782 × 1199, all languages) | `docs/screenshots/rendered.png`, `split.png`, `pages.png`, `export-pdf.png`, `dark-fr.png` |
| Store logos → 9:16 Poster art | `store/images/poster-art-1440x2160.png` |
| Store logos → 1:1 Box art | `store/images/box-art-2160.png` |
| Store display images (1:1 300, 150, 71) | *(leave empty: the logos in the package are used)* |
| Windows and Xbox image → 16:9 Super hero art | `store/images/super-hero-3840x2160.png` (no product name in it, as required) |
| Trailers, Xbox images | *(leave empty)* |

The images in `store/images/` are drawn by `python scripts/store-art.py`.

Restricted capability `runFullTrust` — reason to give when asked: *"Markdown RW is a desktop (Win32) application packaged with MSIX: it needs full trust to open and save the documents the user chooses anywhere on disk, to export PDF files and to run from the command line."*

---

## English (en-US)

**Description**

Markdown RW reads and writes Markdown (.md) files, and shows them the way GitHub does.

Open a file and read it rendered: headings, tables, task lists, code with syntax highlighting, math formulas, Mermaid diagrams, footnotes and GitHub alerts. Switch to the source at any time, or work with the source and a live preview side by side.

You can edit in every view. The toolbar formats text without having to know the syntax: bold, italic, underline, strikethrough, superscript, subscript, highlight, headings, lists, quotes, tables, links, images, math and special symbols.

Export to PDF with the page size you need (A3, A4, A5, B5, Letter, Legal, Tabloid or custom), orientation, margins, font, page numbers and bookmarks. The page view shows the document on separate sheets, as in Word, with the same page breaks as the PDF.

The files stay plain Markdown: Markdown RW keeps the text you did not touch exactly as it was. No account, no ads, no data collection. Free and open source (MIT license).

**Product features**

- GitHub-style rendering: tables, task lists, code highlighting, math, Mermaid diagrams, footnotes, alerts
- Rendered, source and split views, editable in all three
- Formatting toolbar and keyboard shortcuts: no need to know the Markdown syntax
- PDF export with page size, orientation, margins, font, page numbers and bookmarks
- Page view with the same page breaks as the PDF
- Light and dark theme
- Find and replace, spell checking, automatic recovery of unsaved work
- Interface in English, Italian, French, Spanish, German and Chinese

**What's new in this version**

First release on the Microsoft Store. Interface in six languages.

**Search terms**

markdown, md editor, markdown viewer, readme, markdown to pdf, text editor, notes

---

## Italiano (it-IT)

**Descrizione**

Markdown RW legge e scrive file Markdown (.md) e li mostra come fa GitHub.

Apri un file e lo leggi impaginato: titoli, tabelle, elenchi di attività, codice con evidenziazione della sintassi, formule matematiche, diagrammi Mermaid, note a piè di pagina e avvisi di GitHub. Passa al testo sorgente quando vuoi, oppure lavora con il sorgente e l'anteprima affiancati.

Puoi modificare il documento in ogni vista. La barra degli strumenti formatta il testo senza bisogno di conoscere la sintassi: grassetto, corsivo, sottolineato, barrato, apice, pedice, evidenziato, titoli, elenchi, citazioni, tabelle, collegamenti, immagini, formule e simboli speciali.

Esporta in PDF con il formato di pagina che ti serve (A3, A4, A5, B5, Letter, Legal, Tabloid o personalizzato), orientamento, margini, carattere, numeri di pagina e segnalibri. La vista a pagine mostra il documento su fogli separati, come in Word, con le stesse interruzioni di pagina del PDF.

I file restano Markdown puro: Markdown RW lascia esattamente com'era il testo che non hai toccato. Nessun account, nessuna pubblicità, nessuna raccolta di dati. Gratuito e open source (licenza MIT).

**Caratteristiche del prodotto**

- Visualizzazione come su GitHub: tabelle, elenchi di attività, codice evidenziato, formule, diagrammi Mermaid, note, avvisi
- Viste impaginata, sorgente e affiancata, modificabili tutte e tre
- Barra di formattazione e scorciatoie da tastiera: non serve conoscere la sintassi Markdown
- Esportazione PDF con formato, orientamento, margini, carattere, numeri di pagina e segnalibri
- Vista a pagine con le stesse interruzioni di pagina del PDF
- Tema chiaro e scuro
- Trova e sostituisci, controllo ortografico, recupero automatico del lavoro non salvato
- Interfaccia in italiano, inglese, francese, spagnolo, tedesco e cinese

**Novità di questa versione**

Prima versione sul Microsoft Store. Interfaccia in sei lingue.

**Termini di ricerca**

markdown, editor md, visualizzatore markdown, readme, markdown in pdf, editor di testo, appunti

---

## Français (fr-FR)

**Description**

Markdown RW lit et écrit les fichiers Markdown (.md) et les affiche comme GitHub.

Ouvrez un fichier et lisez-le mis en forme : titres, tableaux, listes de tâches, code avec coloration syntaxique, formules mathématiques, diagrammes Mermaid, notes de bas de page et alertes GitHub. Passez au code source à tout moment, ou travaillez avec le source et un aperçu en direct côte à côte.

Vous pouvez modifier le document dans chaque vue. La barre d'outils met en forme le texte sans avoir à connaître la syntaxe : gras, italique, souligné, barré, exposant, indice, surlignage, titres, listes, citations, tableaux, liens, images, formules et symboles spéciaux.

Exportez en PDF au format de page voulu (A3, A4, A5, B5, Letter, Legal, Tabloid ou personnalisé), avec orientation, marges, police, numéros de page et signets. La vue Pages affiche le document sur des feuilles séparées, comme dans Word, avec les mêmes sauts de page que le PDF.

Les fichiers restent du Markdown pur : Markdown RW conserve à l'identique le texte que vous n'avez pas modifié. Pas de compte, pas de publicité, aucune collecte de données. Gratuit et open source (licence MIT).

**Fonctionnalités du produit**

- Rendu comme sur GitHub : tableaux, listes de tâches, coloration du code, formules, diagrammes Mermaid, notes, alertes
- Vues Rendu, Source et Côte à côte, modifiables toutes les trois
- Barre de mise en forme et raccourcis clavier : inutile de connaître la syntaxe Markdown
- Export PDF avec format, orientation, marges, police, numéros de page et signets
- Vue Pages avec les mêmes sauts de page que le PDF
- Thème clair et sombre
- Rechercher et remplacer, correcteur orthographique, récupération automatique du travail non enregistré
- Interface en français, anglais, italien, espagnol, allemand et chinois

**Nouveautés de cette version**

Première version sur le Microsoft Store. Interface en six langues.

**Termes de recherche**

markdown, éditeur md, lecteur markdown, readme, markdown en pdf, éditeur de texte, notes

---

## Español (es-ES)

**Descripción**

Markdown RW lee y escribe archivos Markdown (.md) y los muestra como lo hace GitHub.

Abre un archivo y léelo con formato: títulos, tablas, listas de tareas, código con resaltado de sintaxis, fórmulas matemáticas, diagramas Mermaid, notas al pie y avisos de GitHub. Cambia al código fuente cuando quieras, o trabaja con el código y una vista previa en directo, uno al lado del otro.

Puedes editar en todas las vistas. La barra de herramientas da formato al texto sin necesidad de conocer la sintaxis: negrita, cursiva, subrayado, tachado, superíndice, subíndice, resaltado, títulos, listas, citas, tablas, enlaces, imágenes, fórmulas y símbolos especiales.

Exporta a PDF con el tamaño de página que necesites (A3, A4, A5, B5, Carta, Legal, Tabloide o personalizado), orientación, márgenes, fuente, números de página y marcadores. La vista de páginas muestra el documento en hojas separadas, como en Word, con los mismos saltos de página que el PDF.

Los archivos siguen siendo Markdown puro: Markdown RW deja exactamente igual el texto que no has tocado. Sin cuenta, sin publicidad, sin recopilación de datos. Gratuito y de código abierto (licencia MIT).

**Características del producto**

- Visualización como en GitHub: tablas, listas de tareas, código resaltado, fórmulas, diagramas Mermaid, notas, avisos
- Vistas Formateada, Código y Dividida, editables las tres
- Barra de formato y atajos de teclado: no hace falta conocer la sintaxis Markdown
- Exportación a PDF con tamaño, orientación, márgenes, fuente, números de página y marcadores
- Vista de páginas con los mismos saltos de página que el PDF
- Tema claro y oscuro
- Buscar y reemplazar, corrector ortográfico, recuperación automática del trabajo no guardado
- Interfaz en español, inglés, italiano, francés, alemán y chino

**Novedades de esta versión**

Primera versión en Microsoft Store. Interfaz en seis idiomas.

**Términos de búsqueda**

markdown, editor md, visor markdown, readme, markdown a pdf, editor de texto, notas

---

## Deutsch (de-DE)

**Beschreibung**

Markdown RW liest und schreibt Markdown-Dateien (.md) und zeigt sie so an wie GitHub.

Öffnen Sie eine Datei und lesen Sie sie formatiert: Überschriften, Tabellen, Aufgabenlisten, Code mit Syntaxhervorhebung, mathematische Formeln, Mermaid-Diagramme, Fußnoten und GitHub-Hinweise. Wechseln Sie jederzeit zum Quelltext oder arbeiten Sie mit Quelltext und Live-Vorschau nebeneinander.

Sie können in jeder Ansicht bearbeiten. Die Symbolleiste formatiert Text, ohne dass Sie die Syntax kennen müssen: fett, kursiv, unterstrichen, durchgestrichen, hochgestellt, tiefgestellt, hervorgehoben, Überschriften, Listen, Zitate, Tabellen, Links, Bilder, Formeln und Sonderzeichen.

Exportieren Sie als PDF im gewünschten Seitenformat (A3, A4, A5, B5, Letter, Legal, Tabloid oder benutzerdefiniert), mit Ausrichtung, Rändern, Schriftart, Seitenzahlen und Lesezeichen. Die Seitenansicht zeigt das Dokument wie in Word auf einzelnen Blättern, mit denselben Seitenumbrüchen wie im PDF.

Die Dateien bleiben reines Markdown: Markdown RW lässt Text, den Sie nicht geändert haben, genau so, wie er war. Kein Konto, keine Werbung, keine Datenerfassung. Kostenlos und Open Source (MIT-Lizenz).

**Produktfeatures**

- Darstellung wie auf GitHub: Tabellen, Aufgabenlisten, Codehervorhebung, Formeln, Mermaid-Diagramme, Fußnoten, Hinweise
- Ansichten Formatiert, Quelltext und Nebeneinander, alle drei bearbeitbar
- Formatierungsleiste und Tastenkombinationen: Markdown-Kenntnisse sind nicht nötig
- PDF-Export mit Seitenformat, Ausrichtung, Rändern, Schriftart, Seitenzahlen und Lesezeichen
- Seitenansicht mit denselben Seitenumbrüchen wie im PDF
- Helles und dunkles Design
- Suchen und Ersetzen, Rechtschreibprüfung, automatische Wiederherstellung nicht gespeicherter Arbeit
- Oberfläche auf Deutsch, Englisch, Italienisch, Französisch, Spanisch und Chinesisch

**Neuerungen in dieser Version**

Erste Version im Microsoft Store. Oberfläche in sechs Sprachen.

**Suchbegriffe**

markdown, md editor, markdown viewer, readme, markdown zu pdf, texteditor, notizen

---

## 简体中文 (zh-CN)

**说明**

Markdown RW 用于阅读和编写 Markdown（.md）文件，并以与 GitHub 相同的方式显示。

打开文件即可阅读排版后的内容：标题、表格、任务列表、带语法高亮的代码、数学公式、Mermaid 图表、脚注和 GitHub 提示框。可随时切换到源码，也可以将源码与实时预览并排显示。

每种视图都可以编辑。使用工具栏即可设置格式，无需了解语法：粗体、斜体、下划线、删除线、上标、下标、高亮、标题、列表、引用、表格、链接、图片、公式和特殊符号。

可导出为 PDF，并选择所需的纸张大小（A3、A4、A5、B5、Letter、Legal、Tabloid 或自定义）、方向、页边距、字体、页码和书签。页面视图像 Word 一样将文档分页显示，分页位置与 PDF 完全一致。

文件始终是纯 Markdown：未修改的文字会原样保留。无需账户，没有广告，不收集任何数据。免费开源（MIT 许可证）。

**产品功能**

- 与 GitHub 一致的显示效果：表格、任务列表、代码高亮、公式、Mermaid 图表、脚注、提示框
- 排版、源码和并排三种视图，均可编辑
- 格式工具栏和键盘快捷键：无需了解 Markdown 语法
- 导出 PDF，可设置纸张大小、方向、页边距、字体、页码和书签
- 页面视图，分页与 PDF 一致
- 浅色和深色主题
- 查找和替换、拼写检查、自动恢复未保存的内容
- 界面支持简体中文、英语、意大利语、法语、西班牙语和德语

**此版本中的新增内容**

首次在 Microsoft Store 发布。界面支持六种语言。

**搜索词**

markdown, md 编辑器, markdown 阅读器, readme, markdown 转 pdf, 文本编辑器, 笔记
