# Markdown RW — piano di progetto

## 1. Obiettivo

Un'applicazione desktop per Windows per **leggere e scrivere file Markdown** in modo semplice, con la resa grafica di GitHub.

| # | Requisito | Come viene soddisfatto |
|---|-----------|------------------------|
| 1 | Leggere passando da *raw* a *impaginato* | Tre viste: **Impaginato**, **Sorgente**, **Affiancato** (sorgente + anteprima live). `Ctrl+/` alterna Impaginato ⇄ Sorgente. |
| 2 | Modificare in entrambe le modalità | *Impaginato* = editor visuale (WYSIWYG); *Sorgente* = editor di testo con evidenziazione della sintassi. Si passa da una vista all'altra in qualsiasi momento senza perdere nulla. |
| 3 | Formattare anche nell'impaginato, senza conoscere la sintassi | Barra degli strumenti e scorciatoie "stile Word": stili di titolo, grassetto, corsivo, barrato, sottolineato, apice, pedice, evidenziato, codice, elenchi puntati / numerati / attività, rientri, citazioni e riquadri (Nota, Suggerimento, Attenzione…), tabelle, link, immagini, formule LaTeX, simboli speciali (greco, matematica, frecce, unità…). La stessa barra funziona anche nella vista *Sorgente*, dove inserisce la sintassi al posto tuo. |
| 4 | Esportare in PDF scegliendo il formato pagina | Finestra di esportazione: formato (A3, A4, A5, B5, Letter, Legal, Tabloid, personalizzato), orientamento, margini, carattere e dimensione del testo, intestazione con titolo, numeri di pagina, segnalibri dai titoli. |

## 2. Strumenti esistenti (perché costruirne uno)

| Strumento | Pro | Contro |
|-----------|-----|--------|
| **Typora** | Molto vicino ai requisiti, editing direttamente nell'impaginato, export PDF | A pagamento, nessuna barra degli strumenti, apice/pedice con sintassi non compatibile con GitHub |
| **MarkText** | Gratuito, simile a Typora | Sviluppo fermo da anni |
| **Obsidian / Zettlr / Joplin** | Ottimi per prendere note | Pensati per archivi di note ("vault"), non per aprire un singolo file con doppio clic; barra di formattazione solo con plugin |
| **VS Code + estensioni** | Potente | È un editor per programmatori, non un "writer" |

Nessuno strumento gratuito copre bene i quattro punti insieme, con la resa di GitHub.

## 3. Scelte tecniche

- **Electron** (Chromium + Node.js): app desktop per Windows; i PDF sono generati dal motore di stampa di Chrome (`printToPDF`) con formato pagina esatto; correttore ortografico integrato.
- **TipTap / ProseMirror**: editor visuale.
- **CodeMirror 6**: editor del sorgente con evidenziazione Markdown.
- **markdown-it** con le estensioni di GitHub (tabelle, task list, note a piè di pagina, riquadri `> [!NOTE]`, emoji), **KaTeX** per le formule `$…$` / `$$…$$`, **Mermaid** per i diagrammi, **highlight.js** per il codice, **github-markdown-css** per l'aspetto identico a GitHub.
- **DOMPurify** + Content-Security-Policy: l'HTML contenuto nei documenti viene mostrato ma mai eseguito.

## 4. Fedeltà del file (punto critico)

Gli editor visuali tendono a "riscrivere" tutto il file quando salvano (cambiano `*` in `-`, rimontano le righe, perdono l'HTML…). Qui no:

1. il documento è diviso in blocchi (paragrafi, elenchi, tabelle…) e ogni blocco ricorda il proprio testo originale;
2. al salvataggio i blocchi **non modificati vengono riscritti identici**; solo quelli toccati vengono rigenerati;
3. i costrutti che l'editor visuale non sa modificare (HTML libero, definizioni delle note, front-matter YAML, definizioni di link) diventano **blocchi protetti**: si vedono impaginati e si modificano con un doppio clic in un piccolo editor del sorgente;
4. si conservano codifica, BOM, fine riga (CRLF/LF) e a-capo finale;
5. apice, pedice, sottolineato ed evidenziato sono salvati come `<sup>`, `<sub>`, `<ins>`, `<mark>`, che GitHub visualizza correttamente.

## 5. Funzioni

- **File**: nuovo, apri, salva, salva con nome, file recenti, apertura con doppio clic (associazione `.md`), trascina e rilascia, avviso se il file cambia sul disco, conferma alla chiusura con modifiche non salvate.
- **Visualizzazione**: tema chiaro / scuro / di sistema (anche con un pulsante nella barra di stato), vista a pagine come in Word con le stesse interruzioni di pagina del PDF, struttura del documento (indice dei titoli), zoom, modalità sola lettura, conteggio parole.
- **Modifica**: annulla / ripeti, trova e sostituisci (in tutte le viste), incolla immagini dagli appunti (salvate nella cartella `images/` accanto al file), link apribili con Ctrl+clic (anche verso altri file `.md`), correttore ortografico.
- **Esportazione**: PDF (con opzioni), HTML autonomo, stampa.

## 6. Architettura

```text
electron/        processo principale: finestre, menu, file, PDF, impostazioni
src/markdown/    parser e serializzatore Markdown ⇄ documento, renderer stile GitHub
src/editor/      editor visuale (TipTap) ed editor sorgente (CodeMirror)
src/ui/          barra strumenti, finestre di dialogo, simboli, ricerca, struttura
tests/           test automatici di "andata e ritorno" Markdown → editor → Markdown
```

## 7. Fasi di lavoro

1. Ambiente (Node.js portatile in `.tools/`) e struttura del progetto.
2. Motore Markdown ⇄ editor, con test di fedeltà automatici.
3. Editor visuale + editor sorgente + cambio vista.
4. Barra degli strumenti, simboli, formule, tabelle, link, immagini, ricerca.
5. Esportazione PDF / HTML.
6. Guscio Electron: menu, gestione file, associazione `.md`, installer.
7. Test end-to-end e rifiniture.

## 8. Stato

Tutte le fasi sono completate.

- **Test automatici** (`npm test`, 132 test): fedeltà byte per byte, stabilità e significato su documenti di prova e sui 652 esempi ufficiali della specifica CommonMark; casi limite del serializzatore; codifiche dei file; percorsi di immagini e link (compreso il blocco dei percorsi di rete); i casi trovati dagli stress test.
- **Stress test** (`npm run test:stress`, versione 1.0.1): circa 1 600 file Markdown reali (100 000 blocchi) riletti e riscritti un blocco alla volta; oltre 300 000 operazioni casuali nell'editor visuale, ognuna seguita da "salva, rileggi, confronta"; nell'app desktop: tastiera reale, documenti fino a 25 MB, file con codifiche e contenuti anomali, venti finestre, chiusura forzata e ripristino, PDF di centinaia di pagine. I difetti trovati (una quarantina, quasi tutti casi in cui un blocco modificato veniva salvato con un significato diverso) sono corretti e coperti da test.
- **Revisione indipendente del codice**: i problemi trovati (stato "modificato", file con codifica mista, doppie aperture, immagini con percorso assoluto, sicurezza dei link, casi del serializzatore, ripristino, impostazioni tra finestre) sono stati corretti e verificati.
- **Test nell'app desktop**: apertura da riga di comando; modifica e salvataggio di file UTF-8 con BOM e CRLF e di file Windows-1252, con codifica e fine riga conservati e una sola riga cambiata; ricarica automatica dopo modifiche esterne; esportazione PDF in A4, A5 orizzontale e Letter con numeri di pagina e segnalibri.
- **Vista a pagine** (versione 1.1.0): il documento viene impaginato dallo stesso motore del browser che produce il PDF (colonna di altezza fissa che va a capo su più righe, `column-wrap`), con l'area del testo misurata su PDF reali (il browser arrotonda formato e margini ai punti tipografici). Verifica: per 64 documenti reali è stato esportato il PDF e confrontato l'inizio di ogni pagina con quello della vista; correzioni trovate così anche nel PDF (tabelle e formule troppo larghe non rimpiccioliscono più tutto il documento, immagini più alte della pagina non vengono tagliate). Prove con tastiera e mouse reali nella vista a pagine (2 100 operazioni casuali, nessun errore).
- **Lingue** (versione 1.2.0): interfaccia in italiano, inglese, francese, spagnolo, tedesco e cinese semplificato. Il testo italiano nel codice è anche la chiave della traduzione (`t('Salva con nome…')`); i dizionari in `electron/locales/` sono condivisi dal processo principale e dall'interfaccia, la guida integrata ha un file per lingua in `docs/guide/`. All'inizio vale la lingua di Windows (inglese se non è tra quelle disponibili); cambiando lingua ogni finestra si ricarica e ritrova documento, modifiche non salvate, vista e posizione. Un test controlla che ogni dizionario abbia tutti i testi, con gli stessi segnaposto e tasti di accesso dei menu.
- **Commenti a margine** (versione 1.3.0): i commenti HTML (`<!-- … -->`) compaiono in una colonna a destra del testo, come in Word, all'altezza del loro punto (anche nella vista a pagine, accanto al foglio, senza spostare le interruzioni di riga); nel testo resta un piccolo fumetto. Un clic apre il commento, un doppio clic lo modifica, il cestino lo elimina; **Nuovo commento** (`Ctrl+Alt+M`) lo scrive dopo la parola del cursore, mai all'inizio di una riga del file (diventerebbe un blocco HTML che si porta via il resto della riga). Le citazioni di pandoc (`[@Smith_2020]`, anche su due righe) vengono riscritte senza barre rovesciate. Verifica: i 13 file di un capitolo reale (186 citazioni, 186 commenti) riscritti per intero restano identici nel significato, con tutte le citazioni e tutti i commenti.
- **Licenza**: MIT. Le librerie incluse sono tutte permissive (MIT, ISC, BSD, Apache-2.0), tranne `elkjs` (EPL-2.0, distribuita senza modifiche, compatibile); l'elenco con i testi delle licenze è in `THIRD_PARTY_NOTICES.md` (`npm run notices`) ed è installato con il programma.
- **Installer**: `release\MarkdownRW-Setup-1.3.0.exe` (per utente, senza diritti di amministratore, con associazione dei file `.md`).

## 9. Limiti noti

- L'installer non è firmato digitalmente: al primo avvio Windows SmartScreen può chiedere conferma ("Ulteriori informazioni → Esegui comunque").
- Il Markdown non prevede colori del testo, allineamenti o dimensioni dei caratteri: per restare compatibile con GitHub l'editor non li offre.
