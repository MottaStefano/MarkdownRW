# Markdown RW

Lettore ed editor di file Markdown (`.md`) per Windows, con la resa grafica di GitHub.

- **Leggi** i file impaginati come su GitHub oppure come testo sorgente, passando da una vista all'altra in qualsiasi momento.
- **Modifica** in entrambe le viste.
- **Formatta senza conoscere la sintassi**: barra degli strumenti e scorciatoie per titoli, grassetto, corsivo, sottolineato, barrato, apice, pedice, evidenziato, elenchi, citazioni, riquadri, tabelle, link, immagini, formule e simboli speciali.
- **Esporta in PDF** scegliendo formato della pagina (A3, A4, A5, B5, Letter, Legal, Tabloid o personalizzato), orientamento, margini, carattere, numeri di pagina e segnalibri.
- **Vista a pagine**: nella vista impaginata il documento può comparire su fogli separati, come in Word, con le pagine che iniziano e finiscono negli stessi punti del PDF.
- **Tema chiaro o scuro** con un clic.

Il piano di progetto e le scelte tecniche sono descritti in [PIANO.md](PIANO.md).

![Vista impaginata](docs/screenshots/impaginato.png)

| Vista affiancata (sorgente + anteprima) | Esportazione PDF |
| :---: | :---: |
| ![Vista affiancata](docs/screenshots/affiancato.png) | ![Esportazione PDF](docs/screenshots/esporta-pdf.png) |

## Installazione

1. Esegui `release\MarkdownRW-Setup-1.1.0.exe`.
2. Windows potrebbe mostrare l'avviso *"Windows ha protetto il PC"*: l'installer non è firmato digitalmente. Fai clic su **Ulteriori informazioni → Esegui comunque**.
3. L'installazione è per il solo utente corrente e non richiede permessi di amministratore. Vengono creati i collegamenti sul desktop e nel menu Start.

### Aprire i file .md con doppio clic

L'installer registra Markdown RW come programma per i file `.md`, `.markdown`, `.mdown`, `.mkd`, ma Windows lascia scegliere all'utente il programma predefinito:

- la prima volta che fai doppio clic su un file `.md`, Windows chiede quale app usare: scegli **Markdown RW** e poi **Sempre**;
- oppure dal menu **Aiuto → Apri i file .md con Markdown RW…**, che apre la pagina giusta delle impostazioni di Windows (fai clic su `.md` e scegli Markdown RW);
- oppure: clic destro su un file `.md` → **Apri con → Scegli un'altra app → Markdown RW → Sempre**.

## Uso

| Vista | Cosa fa | Tasti |
| :--- | :--- | :---: |
| **Impaginato** | Documento formattato, modificabile direttamente | `Ctrl+1` |
| **Sorgente** | Testo Markdown con evidenziazione | `Ctrl+2` |
| **Affiancato** | Sorgente e anteprima aggiornata in tempo reale | `Ctrl+3` |

La barra degli strumenti funziona in tutte le viste: nella vista *Sorgente* inserisce la sintassi Markdown al posto tuo. Il menu **Aiuto → Guida a Markdown RW** (`F1`) apre una guida interattiva con esempi di tutti gli elementi.

### Scorciatoie principali

| Azione | Tasti |
| :--- | :--- |
| Grassetto / Corsivo / Sottolineato | `Ctrl+B` / `Ctrl+I` / `Ctrl+U` |
| Barrato | `Ctrl+Maiusc+X` |
| Apice / Pedice | `Ctrl+.` / `Ctrl+,` |
| Evidenziato / Codice | `Ctrl+Maiusc+H` / `Ctrl+E` |
| Titolo 1…6 / Testo normale | `Ctrl+Alt+1…6` / `Ctrl+Alt+0` |
| Elenco puntato / numerato / attività | `Ctrl+Maiusc+8` / `7` / `9` |
| Citazione / Blocco di codice | `Ctrl+Maiusc+B` / `Ctrl+Alt+C` |
| Link / Formula | `Ctrl+K` / `Ctrl+Maiusc+M` |
| Trova / Sostituisci | `Ctrl+F` / `Ctrl+H` |
| Esporta PDF / Stampa | `Ctrl+Maiusc+E` / `Ctrl+P` |
| Struttura del documento | `Ctrl+Maiusc+O` |
| Vista a pagine | `Ctrl+Maiusc+P` |
| Tema chiaro / scuro | `Ctrl+Maiusc+D` |
| Ingrandisci / riduci il testo (o il foglio) | `Ctrl++` / `Ctrl+-` |

### Vista a pagine

![Vista a pagine](docs/screenshots/pagine.png)

Il pulsante **Pagine** nella barra di stato (`Ctrl+Maiusc+P`, oppure **Visualizza → Vista a pagine**) mostra il documento su fogli separati, uno sotto l'altro, con i margini, il numero di pagina e, se richiesto, il titolo in alto. Formato, orientamento, margini e carattere sono quelli dell'esportazione PDF e si cambiano con **File → Imposta pagina…** o con un clic sul formato nella barra di stato. Si può scrivere normalmente; la barra di stato indica *Pagina N di M*.

Le pagine non sono stimate: il testo viene impaginato dallo stesso motore che produce il PDF, con le stesse dimensioni e le stesse regole (titoli tenuti con il paragrafo che segue, blocchi di codice, citazioni, immagini e righe di tabella non spezzati, intestazione delle tabelle ripetuta, note in fondo, tabelle troppo larghe rimpicciolite). Su 64 documenti reali ogni pagina inizia nello stesso punto del PDF. Lo zoom ingrandisce il foglio senza cambiare dove finiscono righe e pagine. Per i documenti con più di 2000 blocchi la vista a pagine non è disponibile (rallenterebbe la scrittura).

### Altre funzioni

- **Link**: si aprono con `Ctrl+clic`; i link ad altri file `.md` li aprono in Markdown RW, le ancore (`#sezione`) portano al titolo corrispondente. Documenti, PDF e immagini collegati si aprono con il loro programma; per sicurezza gli altri tipi di file (programmi, script…) vengono solo mostrati nella loro cartella, e i percorsi di rete (`\\server\…`) non vengono mai aperti né caricati.
- **Immagini**: incollale con `Ctrl+V` o trascinale nel documento; vengono salvate nella cartella `images/` accanto al file (la cartella si cambia nelle impostazioni).
- **Formule** LaTeX (`$…$` e `$$…$$`), **diagrammi** Mermaid, **note a piè di pagina**, **riquadri** `> [!NOTE]`: come su GitHub.
- **Emoji**: scrivendo `:smile:` compare 😄, come su GitHub (subito dopo, `Ctrl+Z` riporta il testo scritto).
- **Tabelle**: come in Markdown, la prima riga è sempre l'intestazione e l'allineamento vale per tutta la colonna; nel PDF le tabelle più larghe della pagina vengono rimpicciolite per starci.
- **Blocchi protetti**: il testo che scrivi nel loro sorgente viene riletto come Markdown; se diventa testo normale, il blocco torna modificabile come il resto.
- **Correttore ortografico** con suggerimenti nel menu del tasto destro.
- **Tema chiaro o scuro**: il pulsante sole/luna in fondo a destra (`Ctrl+Maiusc+D`); da **Visualizza → Tema** si può anche seguire il tema di Windows.
- **Sola lettura**: il lucchetto nella barra di stato impedisce modifiche accidentali (si può attivare per tutti i file nelle impostazioni).
- Se il file viene modificato da un altro programma, Markdown RW lo ricarica (o chiede cosa fare se hai modifiche non salvate).
- **Ripristino automatico**: le modifiche non salvate vengono messe al sicuro ogni 20 secondi; dopo una chiusura imprevista (crash, riavvio di Windows per gli aggiornamenti) il documento si riapre con le modifiche e puoi salvarle o scartarle.
- **Schermata iniziale** con i file recenti quando apri l'app senza un documento.
- **Documenti molto grandi**: restano modificabili anche file di diversi megabyte. Un file con un paragrafo di migliaia di righe consecutive (un log, un elenco di valori senza righe vuote) si apre nella vista *Sorgente*, l'unica in cui resta fluido.
- **File che non sono testo**: se apri per errore un file binario, viene mostrato in sola lettura, così un tasto premuto e un salvataggio non lo rovinano.
- **Esporta in HTML** e **Copia come testo formattato** (per incollare in Word o in una e-mail) nel menu *File*.

### Fedeltà al file originale

Salvando, i blocchi del documento che non hai modificato vengono riscritti **identici** all'originale; vengono rigenerati solo quelli che hai toccato. Si conservano codifica (UTF-8, UTF-8 con BOM, UTF-16 con o senza BOM, Windows-1252), fine riga (CRLF, LF o il vecchio CR; modificabile dalla barra di stato) e righe vuote. Il salvataggio passa da un file temporaneo, quindi un disco pieno o un'interruzione non lasciano mai il documento troncato; se non hai modificato nulla, il file non viene riscritto.

Ogni blocco rigenerato viene **riletto per controllo**: se il Markdown appena scritto non corrisponde a quello che vedi (capita con combinazioni insolite di grassetto, corsivo, apici e indirizzi web attaccati al testo), viene scritto in una forma più esplicita, ad esempio `<em>…</em>` al posto degli asterischi. Gli elementi che l'editor visuale non sa modificare (HTML libero, intestazione YAML, definizioni di link e di note) compaiono come **blocchi protetti**: si vedono impaginati e si modificano con un doppio clic.

### Esportazione da riga di comando

```powershell
& "$env:LOCALAPPDATA\Programs\Markdown RW\MarkdownRW.exe" --export-pdf documento.md --out documento.pdf --page A4
```

Opzioni: `--page A3|A4|A5|B5|Letter|Legal|Tabloid` oppure `--page 160x240` (mm), `--landscape`, `--margin 20` (mm), `--serif`, `--font-size 11`, `--no-page-numbers`, `--no-outline`.

## Sviluppo

Serve [Node.js](https://nodejs.org) 22 o successivo. Non occorre installarlo nel sistema: basta estrarre la versione portatile (zip) nella cartella `.tools\node` del progetto (esclusa da git) e aggiungerla al `PATH` della sessione:

```powershell
$env:Path = "$PWD\.tools\node;" + $env:Path
```

```powershell
npm install
```

| Comando | Effetto |
| :--- | :--- |
| `npm run dev` | Interfaccia nel browser con ricaricamento automatico (http://localhost:5173, `?guida` apre la guida) |
| `npm start` | Compila e avvia l'app desktop |
| `npm test` | Test automatici (fedeltà Markdown, 652 esempi della specifica CommonMark, casi trovati dagli stress test, misure della pagina del PDF) |
| `npm run test:stress` | Stress test: file Markdown reali e sessioni di modifiche casuali (vedi sotto) |
| `npm run dist` | Crea l'installer in `release\` |

Per i test end-to-end dell'app desktop (`electron .` oppure l'eseguibile installato) ci sono alcune variabili d'ambiente, ignorate nell'uso normale:

| Variabile | Effetto |
| :--- | :--- |
| `MDRW_USER_DATA` | cartella delle impostazioni separata (per non toccare quella reale) |
| `MDRW_E2E`, `MDRW_E2E_OUT` | esegue lo script JS indicato nella prima finestra (con accesso a `window.mdrwApp`, a `window.mdrwApp.debug` per rileggere il Markdown, a `window.mdrw.e2eInput` per veri eventi di tastiera e mouse, a `window.mdrw.e2eInfo` per l'elenco delle finestre, a `window.mdrw.e2eCapture(file)` per uno screenshot e a `window.mdrw.e2ePdf(job, file)` per scrivere un PDF senza finestre di dialogo), salva il risultato in JSON e chiude l'app |
| `MDRW_CAPTURE`, `MDRW_CAPTURE_DELAY`, `MDRW_CAPTURE_EXIT` | salva uno screenshot PNG della finestra dopo il ritardo indicato (ms) |

Gli **stress test** (`tests/stress/`) non fanno parte dei test normali perché durano alcuni minuti:

- `corpus.stress.js` legge tutti i file `.md` di una o più cartelle e controlla che ognuno torni identico se non viene toccato, e che riscrivendo un blocco alla volta il significato non cambi;
- `edit-fuzz.stress.js` esegue nell'editor visuale migliaia di operazioni casuali (digitazione, formati, elenchi, tabelle, link, incolla, annulla, salva e riapri) e dopo ognuna salva, rilegge e confronta: quello che si vede deve essere quello che si salva.

| Variabile | Effetto |
| :--- | :--- |
| `MDRW_CORPUS` | cartelle con i file da usare, separate da `;` (predefinito: i README in `node_modules`) |
| `MDRW_FUZZ_SEEDS`, `MDRW_FUZZ_OPS`, `MDRW_FUZZ_DOCS` | sessioni per documento, operazioni per sessione, numero di documenti |
| `MDRW_FUZZ_SEED`, `MDRW_FUZZ_ONLY` | per ripetere una sessione: primo seme e parte del nome del file |
| `MDRW_STRESS_REPORT` | file JSON in cui scrivere il dettaglio dei casi falliti |

Su GitHub ogni push esegue i test (GitHub Actions). Creando un tag `v…` (ad esempio `git tag v1.1.0` e `git push --tags`) viene compilato l'installer e pubblicato come *release*.

```text
electron/       processo principale (finestre, menu, file, PDF) e preload
src/markdown/   parser e serializzatore Markdown ⇄ editor, renderer stile GitHub
src/editor/     editor visuale (TipTap/ProseMirror) ed editor sorgente (CodeMirror)
src/ui/         barra degli strumenti, finestre di dialogo, ricerca, struttura
src/app/        controller dell'applicazione e accesso al sistema
docs/Guida.md   guida integrata
tests/          test automatici
```

## Limiti noti

- L'installer non è firmato digitalmente (vedi l'avviso di SmartScreen sopra).
- Il Markdown non ha colori del testo, allineamento dei paragrafi o dimensioni dei caratteri: per restare compatibile con GitHub l'editor non li offre. Sottolineato ed evidenziato vengono salvati come `<ins>` e `<mark>`.
- I blocchi HTML che racchiudono altro Markdown (ad esempio `<details>` o `<div align="center">`) si vedono impaginati ma, nella vista *Impaginato*, si modificano con un doppio clic sul loro sorgente.
- Un file con terminazioni di riga miste (CRLF e LF insieme) viene uniformato al primo salvataggio dopo una modifica.
- Un indirizzo web scritto come semplice testo diventa un link quando il file viene riaperto, come su GitHub: togliere il link a un indirizzo non ha effetto duraturo.
- Nella vista *Impaginato* un singolo paragrafo di migliaia di righe è lento da modificare (per questo quei file si aprono nella vista *Sorgente*).
- Un elenco che contiene una definizione di link (`[rif]: indirizzo`), oppure voci normali e caselle insieme, è un blocco protetto.
- Un file UTF-8 con qualche byte non valido viene aperto comunque (con un avviso): i caratteri illeggibili sono indicati con `�` e restano così al salvataggio.
