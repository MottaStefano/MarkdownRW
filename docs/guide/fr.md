# Guide de Markdown RW

Bienvenue ! **Markdown RW** permet de lire et d'écrire des fichiers Markdown (`.md`) sans connaître la syntaxe : vous travaillez directement sur le texte mis en forme, comme dans un traitement de texte, et vous passez au texte source quand vous le souhaitez.

> [!TIP]
> Ce guide est un document d'essai : modifiez-le librement pour vous entraîner. Il n'est pas enregistré tant que vous ne choisissez pas **Fichier → Enregistrer sous…**.

## Les trois vues

| Vue | À quoi elle sert | Raccourci |
| :-------------- | :------------------------------------------------------------- | :---------: |
| **Rendu** | Lire et modifier le document déjà mis en forme (comme sur GitHub) | `Ctrl+1` |
| **Source** | Voir et modifier le texte Markdown d'origine | `Ctrl+2` |
| **Côte à côte** | La source à gauche, l'aperçu mis à jour en temps réel à droite | `Ctrl+3` |

Quand vous passez d'une vue à l'autre, la position dans le document est conservée.

## Mettre en forme sans connaître la syntaxe

Sélectionnez du texte et utilisez la barre du haut, ou les raccourcis :

- **Gras** `Ctrl+B`, *italique* `Ctrl+I`, <ins>souligné</ins> `Ctrl+U`, ~~barré~~ `Ctrl+Maj+X`
- Exposant et indice : E = mc<sup>2</sup>, H<sub>2</sub>O, CO<sub>2</sub> (`Ctrl+.` et `Ctrl+,`)
- <mark>Surligné</mark> `Ctrl+Maj+H` et `code en ligne` `Ctrl+E`
- Titres depuis le menu **Texte normal ▾** ou `Ctrl+Alt+1` … `Ctrl+Alt+6`
- Lien `Ctrl+K` : pour l'ouvrir, maintenez la touche **Ctrl** enfoncée et cliquez
- Symboles spéciaux avec le bouton **Ω** : → ≤ ≥ ± × ÷ ° µ α β γ ∑ ∫ ∞ ✓ €
- Emoji en écrivant leur nom entre deux-points, comme sur GitHub : `:smile:` devient :smile:

Les mêmes boutons fonctionnent aussi dans la vue *Source* : ils insèrent la syntaxe Markdown à votre place.

### Listes

1. Liste numérotée (`Ctrl+Maj+7`)
2. **Tab** et **Maj+Tab** changent de niveau
   - Liste à puces imbriquée (`Ctrl+Maj+8`)
   - Un autre élément
3. Troisième point

Liste de tâches (`Ctrl+Maj+9`), avec des cases à cocher cliquables :

- [x] Ouvrir un fichier Markdown
- [x] Passer de la vue Rendu à la vue Source
- [ ] Exporter le document en PDF

### Citations et encadrés

> Une citation normale. Elle se crée avec le bouton des guillemets.

> [!NOTE]
> Les encadrés de style GitHub (Remarque, Conseil, Important, Avertissement, Attention) s'insèrent avec le bouton en forme de bulle.

> [!WARNING]
> GitHub les affiche avec la même couleur et la même icône.

## Tableaux

Insérez un tableau avec le bouton **Tableau ▾** en choisissant le nombre de lignes et de colonnes. Quand le curseur est dans un tableau, le même menu permet d'ajouter ou de supprimer des lignes et des colonnes, et d'aligner le contenu. Comme en Markdown, la première ligne est toujours l'en-tête et l'alignement s'applique à toute la colonne.

| Élément | Symbole | Masse atomique |
| :------- | :-----: | ------------: |
| Hydrogène | H       |         1,008 |
| Carbone | C       |        12,011 |
| Oxygène | O       |        15,999 |

## Formules

Les formules utilisent la syntaxe LaTeX, comme sur GitHub. Dans le texte : $E = mc^2$, ou $\Delta G = \Delta H - T\Delta S$. En bloc :

$$
\int_0^{\infty} e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

**Double-cliquez** sur une formule pour la modifier, avec un aperçu immédiat.

## Code

```python
def saluer(nom: str) -> str:
    """Renvoie une salutation."""
    return f"Bonjour, {nom} !"

print(saluer("le monde"))
```

Le langage du bloc se choisit en haut à droite du bloc lui-même.

## Diagrammes

Les diagrammes [Mermaid](https://mermaid.js.org) sont dessinés automatiquement :

```mermaid
flowchart LR
    A[Fichier .md] --> B{Vue}
    B -->|Rendu| C[Édition visuelle]
    B -->|Source| D[Texte Markdown]
    C --> E[Exporter en PDF]
    D --> E
```

## Notes de bas de page et autres

Les notes de bas de page[^1] sont prises en charge, tout comme le contenu HTML.

<details>
<summary>Cliquez pour développer</summary>

Le contenu HTML et les autres éléments que l'éditeur visuel ne sait pas modifier apparaissent comme des **blocs protégés** : ils s'affichent mis en forme et se modifient d'un double-clic.

</details>

[^1]: Voici une note. Dans le PDF, elle apparaît à la fin du document.

## Commentaires

Pour laisser une note qui n'apparaît ni dans le PDF ni sur GitHub, écrivez un commentaire : appuyez sur la bulle avec le **+** dans la barre d'outils (ou `Ctrl+Alt+M`, ou **Insertion → Nouveau commentaire**), tapez le texte et appuyez sur **Entrée**.<!-- Ceci est un commentaire : un clic l'ouvre, un double-clic le modifie. --> Dans le fichier, le commentaire est écrit `<!-- texte -->`, juste après le mot où se trouve le curseur.

Les commentaires apparaissent à droite du texte, comme dans Word, à la hauteur de l'endroit auquel ils se rapportent ; le texte ne garde qu'une petite bulle. Un clic ouvre le commentaire en entier, un double-clic (ou le crayon) le modifie, la corbeille le supprime. **Affichage → Commentaires dans la marge** les remet dans le texte, tels qu'ils sont écrits dans le fichier.

## Exporter en PDF

Appuyez sur le bouton **PDF** (ou `Ctrl+Maj+E`) et choisissez :

- le format de la page : A4, A3, A5, B5, Letter, Legal, Tabloid ou **personnalisé** ;
- l'orientation portrait ou paysage et les marges ;
- la police (comme GitHub ou en style livre) et la taille du texte ;
- les numéros de page, le titre en haut et les signets (le sommaire du PDF tiré des titres).

Pour forcer un saut de page, utilisez **Plus ▾ → Saut de page**.

## Vue paginée

Pour voir le document **tel qu'il sera imprimé**, appuyez sur **Pages** dans la barre d'état en bas (ou `Ctrl+Maj+P`, ou **Affichage → Vue paginée**) : le texte apparaît sur des feuilles séparées, avec les marges, le numéro de page et les mêmes endroits où chaque page se termine dans le PDF. Vous continuez à écrire normalement ; la barre d'état indique la page où vous vous trouvez.

Le format, l'orientation, les marges et la police sont ceux de l'exportation PDF : ils se changent d'un clic sur le format en bas (par exemple **A4**) ou avec **Fichier → Mise en page…**. Les notes de bas de page apparaissent à la fin du document, comme dans le PDF ; les commentaires, les définitions de liens et les sauts de page, qui n'existent pas sur le papier, sont signalés par une petite marque dans la marge de gauche.

`Ctrl+Plus` et `Ctrl+Moins` agrandissent ou réduisent la feuille sans changer l'endroit où se terminent les lignes et les pages.

## Thème clair ou sombre

Le bouton avec le soleil ou la lune en bas à droite (ou `Ctrl+Maj+D`) passe du thème clair au thème sombre et inversement ; **Affichage → Thème** permet aussi de suivre le thème de Windows. Le PDF est toujours sur fond blanc.

## Langue

Markdown RW parle italien, anglais, français, espagnol, allemand et chinois. Au départ, il utilise la langue de Windows ; pour la changer, choisissez **Affichage → Langue** ou **Fichier → Paramètres…**. Les fenêtres ouvertes passent immédiatement à la nouvelle langue sans perdre le document ni les modifications non enregistrées. La langue des menus ne change ni celle de vos documents ni celle du correcteur orthographique.

## Fidélité au fichier d'origine

Quand vous enregistrez, les parties du document que vous n'avez pas touchées sont réécrites **à l'identique** : Markdown RW ne régénère que les blocs modifiés, et les relit pour vérifier qu'ils disent bien ce que vous voyez. L'encodage, les fins de ligne (CRLF/LF) et les lignes vides sont conservés.

## Raccourcis utiles

| Action | Touches |
| :--------------------- | :--------------- |
| Nouveau / Ouvrir / Enregistrer | `Ctrl+N` / `Ctrl+O` / `Ctrl+S` |
| Enregistrer sous | `Ctrl+Maj+S` |
| Rechercher / Remplacer | `Ctrl+F` / `Ctrl+H` |
| Plan du document | `Ctrl+Maj+O` |
| Vue paginée | `Ctrl+Maj+P` |
| Thème clair / sombre | `Ctrl+Maj+D` |
| Exporter en PDF / Imprimer | `Ctrl+Maj+E` / `Ctrl+P` |
| Agrandir / réduire le texte | `Ctrl+Plus` / `Ctrl+Moins` |
| Formule | `Ctrl+Maj+M` |
| Nouveau commentaire | `Ctrl+Alt+M` |
