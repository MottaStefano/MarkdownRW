# Guida a Markdown RW

Benvenuto! **Markdown RW** serve a leggere e scrivere file Markdown (`.md`) senza dover conoscere la sintassi: puoi lavorare direttamente sul testo impaginato, come in un programma di videoscrittura, e passare al testo sorgente quando vuoi.

> [!TIP]
> Questa guida è un documento di prova: modificala liberamente per fare pratica. Non viene salvata finché non scegli **File → Salva con nome**.

## Le tre viste

| Vista | A cosa serve | Scorciatoia |
| :-------------- | :------------------------------------------------------------- | :---------: |
| **Impaginato** | Leggi e modifichi il documento già formattato (come su GitHub) | `Ctrl+1` |
| **Sorgente** | Vedi e modifichi il testo Markdown originale | `Ctrl+2` |
| **Affiancato** | Sorgente a sinistra, anteprima aggiornata in tempo reale a destra | `Ctrl+3` |

Passando da una vista all'altra la posizione nel documento viene mantenuta.

## Formattare senza conoscere la sintassi

Seleziona del testo e usa la barra in alto, oppure le scorciatoie:

- **Grassetto** `Ctrl+B`, *corsivo* `Ctrl+I`, <ins>sottolineato</ins> `Ctrl+U`, ~~barrato~~ `Ctrl+Maiusc+X`
- Apice e pedice: E = mc<sup>2</sup>, H<sub>2</sub>O, CO<sub>2</sub> (`Ctrl+.` e `Ctrl+,`)
- <mark>Evidenziato</mark> `Ctrl+Maiusc+H` e `codice in linea` `Ctrl+E`
- Titoli dal menu **Testo normale ▾** oppure `Ctrl+Alt+1` … `Ctrl+Alt+6`
- Link `Ctrl+K`: per aprirlo tieni premuto **Ctrl** e fai clic
- Simboli speciali con il pulsante **Ω**: → ≤ ≥ ± × ÷ ° µ α β γ ∑ ∫ ∞ ✓ €
- Emoji scrivendone il nome tra due punti, come su GitHub: `:smile:` diventa :smile:

Gli stessi pulsanti funzionano anche nella vista *Sorgente*: inseriscono la sintassi Markdown al posto tuo.

### Elenchi

1. Elenco numerato (`Ctrl+Maiusc+7`)
2. Con **Tab** e **Maiusc+Tab** cambi livello
   - Elenco puntato annidato (`Ctrl+Maiusc+8`)
   - Un altro elemento
3. Terzo punto

Elenco di attività (`Ctrl+Maiusc+9`), con caselle cliccabili:

- [x] Aprire un file Markdown
- [x] Passare dalla vista impaginata a quella sorgente
- [ ] Esportare il documento in PDF

### Citazioni e riquadri

> Una citazione normale. Si crea con il pulsante delle virgolette.

> [!NOTE]
> I riquadri stile GitHub (Nota, Suggerimento, Importante, Attenzione, Cautela) si inseriscono dal pulsante a fumetto.

> [!WARNING]
> GitHub li visualizza con lo stesso colore e la stessa icona.

## Tabelle

Inserisci una tabella dal pulsante **Tabella ▾** scegliendo righe e colonne. Quando il cursore è dentro una tabella, lo stesso menu permette di aggiungere o eliminare righe e colonne e di allineare il contenuto. Come in Markdown, la prima riga è sempre l'intestazione e l'allineamento vale per l'intera colonna.

| Elemento | Simbolo | Massa atomica |
| :------- | :-----: | ------------: |
| Idrogeno | H       |         1,008 |
| Carbonio | C       |        12,011 |
| Ossigeno | O       |        15,999 |

## Formule

Le formule usano la sintassi LaTeX, come su GitHub. Nel testo: $E = mc^2$, oppure $\Delta G = \Delta H - T\Delta S$. A blocco:

$$
\int_0^{\infty} e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

Fai **doppio clic** su una formula per modificarla, con anteprima immediata.

## Codice

```python
def saluta(nome: str) -> str:
    """Restituisce un saluto."""
    return f"Ciao, {nome}!"

print(saluta("mondo"))
```

Il linguaggio del blocco si sceglie in alto a destra del blocco stesso.

## Diagrammi

I diagrammi [Mermaid](https://mermaid.js.org) vengono disegnati automaticamente:

```mermaid
flowchart LR
    A[File .md] --> B{Vista}
    B -->|Impaginato| C[Modifica visuale]
    B -->|Sorgente| D[Testo Markdown]
    C --> E[Esporta PDF]
    D --> E
```

## Note a piè di pagina e altro

Le note a piè di pagina[^1] sono supportate, come i contenuti HTML.

<details>
<summary>Clicca per espandere</summary>

Il contenuto HTML e gli altri elementi che l'editor visuale non sa modificare compaiono come **blocchi protetti**: si vedono impaginati e si modificano con un doppio clic.

</details>

[^1]: Ecco una nota. Nel PDF compare in fondo al documento.

## Commenti

Per lasciare una nota che non compare nel PDF né su GitHub, scrivi un commento: premi il fumetto con il **+** nella barra (oppure `Ctrl+Alt+M`, o **Inserisci → Nuovo commento**), scrivi il testo e premi **Invio**.<!-- Questo è un commento: un clic lo apre, un doppio clic lo modifica. --> Nel file il commento è scritto come `<!-- testo -->`, subito dopo la parola in cui si trova il cursore.

I commenti compaiono a destra del testo, come in Word, all'altezza del punto a cui si riferiscono; nel testo resta solo un piccolo fumetto. Un clic apre il commento per intero, un doppio clic (o la matita) lo modifica, il cestino lo elimina. **Visualizza → Commenti a margine** li riporta nel testo, come sono scritti nel file.

## Esportare in PDF

Premi il pulsante **PDF** (o `Ctrl+Maiusc+E`) e scegli:

- formato della pagina: A4, A3, A5, B5, Letter, Legal, Tabloid oppure **personalizzato**;
- orientamento verticale od orizzontale e margini;
- carattere (come GitHub o in stile libro) e dimensione del testo;
- numeri di pagina, titolo in alto e segnalibri (l'indice del PDF ricavato dai titoli).

Per forzare un salto pagina usa **Altro ▾ → Interruzione di pagina**.

## Vista a pagine

Per vedere il documento **come sarà stampato**, premi **Pagine** nella barra di stato in basso (oppure `Ctrl+Maiusc+P`, o **Visualizza → Vista a pagine**): il testo compare su fogli separati, con i margini, il numero di pagina e gli stessi punti in cui ogni pagina finisce nel PDF. Si continua a scrivere normalmente; la barra di stato indica la pagina in cui ti trovi.

Formato, orientamento, margini e carattere sono quelli dell'esportazione PDF: si cambiano con un clic sul formato in basso (ad esempio **A4**) oppure con **File → Imposta pagina…**. Le note a piè di pagina compaiono in fondo al documento, come nel PDF; commenti, definizioni di link e interruzioni di pagina, che sulla carta non ci sono, sono indicati da un piccolo segno nel margine sinistro.

`Ctrl+più` e `Ctrl+meno` ingrandiscono o rimpiccioliscono il foglio senza cambiare dove finiscono le righe e le pagine.

## Tema chiaro o scuro

Il pulsante con il sole o la luna in fondo a destra (oppure `Ctrl+Maiusc+D`) passa dal tema chiaro a quello scuro e viceversa; **Visualizza → Tema** permette anche di seguire il tema di Windows. Il PDF è sempre su fondo bianco.

## Lingua

Markdown RW parla italiano, inglese, francese, spagnolo, tedesco e cinese. All'inizio usa la lingua di Windows; per cambiarla scegli **Visualizza → Lingua** oppure **File → Impostazioni…**. Le finestre aperte passano subito alla nuova lingua senza perdere il documento né le modifiche non salvate. La lingua dei menu non cambia quella dei tuoi documenti né quella del correttore ortografico.

## Fedeltà al file originale

Quando salvi, le parti del documento che non hai toccato vengono riscritte **identiche** all'originale: Markdown RW rigenera solo i blocchi modificati, e li rilegge per controllare che dicano quello che vedi. Codifica, fine riga (CRLF/LF) e righe vuote vengono conservati.

## Scorciatoie utili

| Azione | Tasti |
| :--------------------- | :--------------- |
| Nuovo / Apri / Salva | `Ctrl+N` / `Ctrl+O` / `Ctrl+S` |
| Salva con nome | `Ctrl+Maiusc+S` |
| Trova / Sostituisci | `Ctrl+F` / `Ctrl+H` |
| Struttura del documento | `Ctrl+Maiusc+O` |
| Vista a pagine | `Ctrl+Maiusc+P` |
| Tema chiaro / scuro | `Ctrl+Maiusc+D` |
| Esporta PDF / Stampa | `Ctrl+Maiusc+E` / `Ctrl+P` |
| Ingrandisci / riduci testo | `Ctrl+più` / `Ctrl+meno` |
| Formula | `Ctrl+Maiusc+M` |
| Nuovo commento | `Ctrl+Alt+M` |
