---
title: Documento di prova
tags: [markdown, test]
---

# Titolo principale

Paragrafo con **grassetto**, *corsivo*, ~~barrato~~, `codice`, [link](https://example.com "titolo")
e un a capo morbido. Testo con H<sub>2</sub>O e E = mc<sup>2</sup>, <ins>sottolineato</ins> e <mark>evidenziato</mark>.
Riga con a capo forzato  
dopo due spazi e un altro\
con backslash.

Setext heading
--------------

## Elenchi

- primo
- secondo con **grassetto**
  - annidato
  - altro annidato
- terzo

* asterisco
* lista diversa

1. uno
2. due
3. tre

10) dieci
11) undici

Attività:

- [ ] da fare
- [x] fatto con `codice`

Lista mista:

- [ ] attività
- normale

Lista "loose":

- elemento A

- elemento B
  con seconda riga

## Codice

```js
const x = 1 // commento
console.log(`template ${x}`)
```

~~~
tilde fence
~~~

    codice indentato
    seconda riga

## Citazioni

> Citazione semplice
> su due righe

> [!NOTE]
> Nota stile GitHub.

> [!WARNING]
> Attenzione!
> - con elenco

## Tabelle

| Sinistra | Centro | Destra |
|:---------|:------:|-------:|
| a        | b      | c      |
| `x\|y`   | **z**  | 1\|2   |

## Matematica

Formula in linea $E = mc^2$ e $`a+b`$ e un prezzo di $5 e $10.

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$

```math
a^2 + b^2 = c^2
```

## HTML e altro

<div align="center">
  <img src="logo.png" width="100">
</div>

<!-- commento HTML -->

<details>
<summary>Dettagli</summary>

Contenuto nascosto.

</details>

Testo con nota[^1] e un'altra[^nota].

[^1]: Prima nota.
[^nota]: Seconda nota
    con continuazione.

Emoji :smile: e :+1: e scorciatoia :) non convertita.

Immagine ![alt testo](img/foto.png "Titolo") e link riferimento [GitHub][gh].

[gh]: https://github.com

Autolink <https://example.org> e URL nudo https://example.net/path e email info@example.com.

***

Testo con \*asterischi\* letterali, \_underscore\_, 1\. non lista e \# non titolo.
Entità &copy; &amp; e <kbd>Ctrl</kbd>+<kbd>C</kbd>, <span style="color:red">rosso</span>.
Link con codice [`npm install`](https://npmjs.com) e **grassetto con `codice`**.

<div style="page-break-after: always;"></div>

Fine.
