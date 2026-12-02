# Anleitung zu Markdown RW

Willkommen! Mit **Markdown RW** lesen und schreiben Sie Markdown-Dateien (`.md`), ohne die Syntax kennen zu müssen: Sie arbeiten direkt am formatierten Text, wie in einem Textverarbeitungsprogramm, und wechseln zum Quelltext, wann immer Sie möchten.

> [!TIP]
> Diese Anleitung ist ein Übungsdokument: Ändern Sie sie nach Belieben, um es auszuprobieren. Sie wird erst gespeichert, wenn Sie **Datei → Speichern unter…** wählen.

## Die drei Ansichten

| Ansicht | Wofür sie dient | Tastenkombination |
| :-------------- | :------------------------------------------------------------- | :---------: |
| **Formatiert** | Das bereits formatierte Dokument lesen und bearbeiten (wie auf GitHub) | `Strg+1` |
| **Quelltext** | Den ursprünglichen Markdown-Text sehen und bearbeiten | `Strg+2` |
| **Nebeneinander** | Quelltext links, rechts eine in Echtzeit aktualisierte Vorschau | `Strg+3` |

Beim Wechsel zwischen den Ansichten bleibt die Position im Dokument erhalten.

## Formatieren ohne Syntaxkenntnisse

Markieren Sie Text und verwenden Sie die Leiste oben oder die Tastenkombinationen:

- **Fett** `Strg+B`, *kursiv* `Strg+I`, <ins>unterstrichen</ins> `Strg+U`, ~~durchgestrichen~~ `Strg+Umschalt+X`
- Hoch- und tiefgestellt: E = mc<sup>2</sup>, H<sub>2</sub>O, CO<sub>2</sub> (`Strg+.` und `Strg+,`)
- <mark>Hervorgehoben</mark> `Strg+Umschalt+H` und `Inline-Code` `Strg+E`
- Überschriften über das Menü **Normaler Text ▾** oder `Strg+Alt+1` … `Strg+Alt+6`
- Link `Strg+K`: Zum Öffnen halten Sie **Strg** gedrückt und klicken
- Sonderzeichen über die Schaltfläche **Ω**: → ≤ ≥ ± × ÷ ° µ α β γ ∑ ∫ ∞ ✓ €
- Emoji, indem Sie den Namen zwischen zwei Doppelpunkte schreiben, wie auf GitHub: `:smile:` wird zu :smile:

Dieselben Schaltflächen funktionieren auch in der Ansicht *Quelltext*: Sie fügen die Markdown-Syntax für Sie ein.

### Listen

1. Nummerierte Liste (`Strg+Umschalt+7`)
2. Mit **Tab** und **Umschalt+Tab** wechseln Sie die Ebene
   - Verschachtelte Aufzählung (`Strg+Umschalt+8`)
   - Ein weiterer Eintrag
3. Dritter Punkt

Aufgabenliste (`Strg+Umschalt+9`), mit anklickbaren Kontrollkästchen:

- [x] Eine Markdown-Datei öffnen
- [x] Von der formatierten Ansicht zum Quelltext wechseln
- [ ] Das Dokument als PDF exportieren

### Zitate und Infoboxen

> Ein normales Zitat. Es wird mit der Schaltfläche mit den Anführungszeichen erstellt.

> [!NOTE]
> Infoboxen im GitHub-Stil (Hinweis, Tipp, Wichtig, Warnung, Vorsicht) fügen Sie über die Schaltfläche mit der Sprechblase ein.

> [!WARNING]
> GitHub zeigt sie mit derselben Farbe und demselben Symbol an.

## Tabellen

Fügen Sie über die Schaltfläche **Tabelle ▾** eine Tabelle ein und wählen Sie Zeilen und Spalten. Steht der Cursor in einer Tabelle, können Sie über dasselbe Menü Zeilen und Spalten hinzufügen oder löschen und den Inhalt ausrichten. Wie in Markdown üblich ist die erste Zeile immer die Kopfzeile, und die Ausrichtung gilt für die ganze Spalte.

| Element | Symbol | Atommasse |
| :------- | :-----: | ------------: |
| Wasserstoff | H       |         1,008 |
| Kohlenstoff | C       |        12,011 |
| Sauerstoff | O       |        15,999 |

## Formeln

Formeln verwenden die LaTeX-Syntax, wie auf GitHub. Im Text: $E = mc^2$ oder $\Delta G = \Delta H - T\Delta S$. Als Block:

$$
\int_0^{\infty} e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

Mit einem **Doppelklick** auf eine Formel bearbeiten Sie sie, mit sofortiger Vorschau.

## Code

```python
def saluta(nome: str) -> str:
    """Gibt einen Gruß zurück."""
    return f"Hallo, {nome}!"

print(saluta("Welt"))
```

Die Programmiersprache des Blocks wählen Sie oben rechts im Block selbst.

## Diagramme

[Mermaid](https://mermaid.js.org)-Diagramme werden automatisch gezeichnet:

```mermaid
flowchart LR
    A[.md-Datei] --> B{Ansicht}
    B -->|Formatiert| C[Visuelle Bearbeitung]
    B -->|Quelltext| D[Markdown-Text]
    C --> E[PDF exportieren]
    D --> E
```

## Fußnoten und mehr

Fußnoten[^1] werden unterstützt, ebenso HTML-Inhalte.

<details>
<summary>Zum Aufklappen klicken</summary>

HTML-Inhalte und andere Elemente, die der visuelle Editor nicht bearbeiten kann, erscheinen als **geschützte Blöcke**: Sie werden formatiert angezeigt und lassen sich per Doppelklick bearbeiten.

</details>

[^1]: Das ist eine Fußnote. Im PDF erscheint sie am Ende des Dokuments.

## Kommentare

Für eine Notiz, die weder im PDF noch auf GitHub erscheint, schreiben Sie einen Kommentar: Klicken Sie in der Symbolleiste auf die Sprechblase mit dem **+** (oder `Strg+Alt+M`, oder **Einfügen → Neuer Kommentar**), geben Sie den Text ein und drücken Sie die **Eingabetaste**.<!-- Dies ist ein Kommentar: Ein Klick öffnet ihn, ein Doppelklick bearbeitet ihn. --> In der Datei steht der Kommentar als `<!-- Text -->`, direkt nach dem Wort, in dem der Cursor steht.

Die Kommentare erscheinen wie in Word rechts neben dem Text, auf der Höhe der Stelle, auf die sie sich beziehen; im Text bleibt nur eine kleine Sprechblase. Ein Klick öffnet den Kommentar vollständig, ein Doppelklick (oder der Stift) bearbeitet ihn, der Papierkorb löscht ihn. **Ansicht → Kommentare am Rand** zeigt sie wieder im Text, so wie sie in der Datei stehen.

## Als PDF exportieren

Klicken Sie auf die Schaltfläche **PDF** (oder `Strg+Umschalt+E`) und wählen Sie:

- Papierformat: A4, A3, A5, B5, Letter, Legal, Tabloid oder **benutzerdefiniert**;
- Hoch- oder Querformat und Seitenränder;
- Schriftart (wie GitHub oder wie ein Buch) und Schriftgröße;
- Seitenzahlen, Titel oben und Lesezeichen (das aus den Überschriften erstellte Inhaltsverzeichnis des PDFs).

Um einen Seitenumbruch zu erzwingen, verwenden Sie **Weitere ▾ → Seitenumbruch**.

## Seitenansicht

Um das Dokument **so zu sehen, wie es gedruckt wird**, klicken Sie unten in der Statusleiste auf **Seiten** (oder `Strg+Umschalt+P` oder **Ansicht → Seitenansicht**): Der Text erscheint auf einzelnen Blättern, mit den Seitenrändern, der Seitenzahl und denselben Stellen, an denen jede Seite im PDF endet. Sie schreiben ganz normal weiter; die Statusleiste zeigt an, auf welcher Seite Sie sich befinden.

Format, Ausrichtung, Seitenränder und Schriftart sind die des PDF-Exports: Sie ändern sie mit einem Klick auf das Format unten (zum Beispiel **A4**) oder über **Datei → Seite einrichten…**. Fußnoten erscheinen wie im PDF am Ende des Dokuments; Kommentare, Linkdefinitionen und Seitenumbrüche, die auf Papier nicht vorkommen, sind durch eine kleine Markierung am linken Rand gekennzeichnet.

`Strg+Plus` und `Strg+Minus` vergrößern oder verkleinern das Blatt, ohne zu ändern, wo Zeilen und Seiten enden.

## Helles oder dunkles Design

Die Schaltfläche mit der Sonne oder dem Mond ganz rechts unten (oder `Strg+Umschalt+D`) wechselt zwischen hellem und dunklem Design; über **Ansicht → Design** können Sie auch dem Windows-Design folgen. Das PDF hat immer einen weißen Hintergrund.

## Sprache

Markdown RW spricht Italienisch, Englisch, Französisch, Spanisch, Deutsch und Chinesisch. Zu Beginn wird die Windows-Sprache verwendet; zum Ändern wählen Sie **Ansicht → Sprache** oder **Datei → Einstellungen…**. Geöffnete Fenster wechseln sofort zur neuen Sprache, ohne das Dokument oder nicht gespeicherte Änderungen zu verlieren. Die Sprache der Menüs ändert weder die Sprache Ihrer Dokumente noch die der Rechtschreibprüfung.

## Treue zur Originaldatei

Beim Speichern werden die Teile des Dokuments, die Sie nicht verändert haben, **identisch** zum Original geschrieben: Markdown RW erzeugt nur die geänderten Blöcke neu und liest sie erneut ein, um zu prüfen, dass sie genau das enthalten, was Sie sehen. Codierung, Zeilenende (CRLF/LF) und Leerzeilen bleiben erhalten.

## Nützliche Tastenkombinationen

| Aktion | Tasten |
| :--------------------- | :--------------- |
| Neu / Öffnen / Speichern | `Strg+N` / `Strg+O` / `Strg+S` |
| Speichern unter | `Strg+Umschalt+S` |
| Suchen / Ersetzen | `Strg+F` / `Strg+H` |
| Dokumentgliederung | `Strg+Umschalt+O` |
| Seitenansicht | `Strg+Umschalt+P` |
| Helles / dunkles Design | `Strg+Umschalt+D` |
| PDF exportieren / Drucken | `Strg+Umschalt+E` / `Strg+P` |
| Text vergrößern / verkleinern | `Strg+Plus` / `Strg+Minus` |
| Formel | `Strg+Umschalt+M` |
| Neuer Kommentar | `Strg+Alt+M` |
