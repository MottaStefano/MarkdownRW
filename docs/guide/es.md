# Guía de Markdown RW

¡Te damos la bienvenida! **Markdown RW** sirve para leer y escribir archivos Markdown (`.md`) sin necesidad de conocer la sintaxis: puedes trabajar directamente sobre el texto con formato, como en un procesador de textos, y pasar al código fuente cuando quieras.

> [!TIP]
> Esta guía es un documento de prueba: modifícala libremente para practicar. No se guarda hasta que eliges **Archivo → Guardar como…**.

## Las tres vistas

| Vista | Para qué sirve | Método abreviado |
| :-------------- | :------------------------------------------------------------- | :---------: |
| **Formateada** | Lees y editas el documento ya formateado (como en GitHub) | `Ctrl+1` |
| **Código** | Ves y editas el texto Markdown original | `Ctrl+2` |
| **Dividida** | Código a la izquierda, vista previa actualizada en tiempo real a la derecha | `Ctrl+3` |

Al pasar de una vista a otra se mantiene la posición en el documento.

## Dar formato sin conocer la sintaxis

Selecciona texto y usa la barra superior, o bien los métodos abreviados:

- **Negrita** `Ctrl+B`, *cursiva* `Ctrl+I`, <ins>subrayado</ins> `Ctrl+U`, ~~tachado~~ `Ctrl+Mayús+X`
- Superíndice y subíndice: E = mc<sup>2</sup>, H<sub>2</sub>O, CO<sub>2</sub> (`Ctrl+.` y `Ctrl+,`)
- <mark>Resaltado</mark> `Ctrl+Mayús+H` y `código en línea` `Ctrl+E`
- Títulos desde el menú **Texto normal ▾** o `Ctrl+Alt+1` … `Ctrl+Alt+6`
- Vínculo `Ctrl+K`: para abrirlo, mantén presionada la tecla **Ctrl** y haz clic
- Símbolos especiales con el botón **Ω**: → ≤ ≥ ± × ÷ ° µ α β γ ∑ ∫ ∞ ✓ €
- Emoji escribiendo su nombre entre dos puntos, como en GitHub: `:smile:` se convierte en :smile:

Los mismos botones funcionan también en la vista *Código*: insertan la sintaxis Markdown por ti.

### Listas

1. Lista numerada (`Ctrl+Mayús+7`)
2. Con **Tab** y **Mayús+Tab** cambias de nivel
   - Lista con viñetas anidada (`Ctrl+Mayús+8`)
   - Otro elemento
3. Tercer punto

Lista de tareas (`Ctrl+Mayús+9`), con casillas en las que se puede hacer clic:

- [x] Abrir un archivo Markdown
- [x] Pasar de la vista formateada a la de código
- [ ] Exportar el documento a PDF

### Citas y alertas

> Una cita normal. Se crea con el botón de las comillas.

> [!NOTE]
> Las alertas al estilo de GitHub (Nota, Sugerencia, Importante, Advertencia, Precaución) se insertan desde el botón del bocadillo.

> [!WARNING]
> GitHub las muestra con el mismo color y el mismo icono.

## Tablas

Inserta una tabla desde el botón **Tabla ▾** eligiendo filas y columnas. Cuando el cursor está dentro de una tabla, el mismo menú permite añadir o eliminar filas y columnas y alinear el contenido. Como en Markdown, la primera fila es siempre el encabezado y la alineación se aplica a toda la columna.

| Elemento | Símbolo | Masa atómica |
| :------- | :-----: | ------------: |
| Hidrógeno | H       |         1,008 |
| Carbono  | C       |        12,011 |
| Oxígeno  | O       |        15,999 |

## Fórmulas

Las fórmulas usan la sintaxis LaTeX, como en GitHub. En el texto: $E = mc^2$, o bien $\Delta G = \Delta H - T\Delta S$. En bloque:

$$
\int_0^{\infty} e^{-x^2}\,dx = \frac{\sqrt{\pi}}{2}
$$

Haz **doble clic** en una fórmula para editarla, con vista previa inmediata.

## Código

```python
def saluda(nombre: str) -> str:
    """Devuelve un saludo."""
    return f"¡Hola, {nombre}!"

print(saluda("mundo"))
```

El lenguaje del bloque se elige en la esquina superior derecha del propio bloque.

## Diagramas

Los diagramas [Mermaid](https://mermaid.js.org) se dibujan automáticamente:

```mermaid
flowchart LR
    A[Archivo .md] --> B{Vista}
    B -->|Formateada| C[Edición visual]
    B -->|Código| D[Texto Markdown]
    C --> E[Exportar PDF]
    D --> E
```

## Notas al pie y más

Las notas al pie[^1] son compatibles, al igual que el contenido HTML.

<details>
<summary>Haz clic para expandir</summary>

El contenido HTML y los demás elementos que el editor visual no sabe modificar aparecen como **bloques protegidos**: se ven con formato y se editan con un doble clic.

</details>

[^1]: Esta es una nota. En el PDF aparece al final del documento.

## Comentarios

Para dejar una nota que no aparezca ni en el PDF ni en GitHub, escribe un comentario: pulsa el bocadillo con el **+** de la barra de herramientas (o `Ctrl+Alt+M`, o **Insertar → Nuevo comentario**), escribe el texto y pulsa **Intro**.<!-- Esto es un comentario: un clic lo abre, un doble clic lo edita. --> En el archivo, el comentario se escribe como `<!-- texto -->`, justo después de la palabra en la que está el cursor.

Los comentarios aparecen a la derecha del texto, como en Word, a la altura del punto al que se refieren; en el texto solo queda un pequeño bocadillo. Un clic abre el comentario completo, un doble clic (o el lápiz) lo edita y la papelera lo elimina. **Vista → Comentarios en el margen** los devuelve al texto, tal como están escritos en el archivo.

## Exportar a PDF

Pulsa el botón **PDF** (o `Ctrl+Mayús+E`) y elige:

- tamaño de página: A4, A3, A5, B5, Letter, Legal, Tabloid o **personalizado**;
- orientación vertical u horizontal y márgenes;
- fuente (como GitHub o estilo libro) y tamaño del texto;
- números de página, título arriba y marcadores (el índice del PDF obtenido de los títulos).

Para forzar un salto de página, usa **Más ▾ → Salto de página (PDF)**.

## Vista de páginas

Para ver el documento **tal como se imprimirá**, pulsa **Páginas** en la barra de estado inferior (o `Ctrl+Mayús+P`, o **Vista → Vista de páginas**): el texto aparece en hojas separadas, con los márgenes, el número de página y los mismos puntos en los que termina cada página en el PDF. Puedes seguir escribiendo con normalidad; la barra de estado indica la página en la que te encuentras.

El tamaño, la orientación, los márgenes y la fuente son los de la exportación a PDF: se cambian haciendo clic en el tamaño de página de abajo (por ejemplo **A4**) o con **Archivo → Configurar página…**. Las notas al pie aparecen al final del documento, como en el PDF; los comentarios, las definiciones de vínculos y los saltos de página, que no existen en el papel, se indican con una pequeña marca en el margen izquierdo.

`Ctrl+Más` y `Ctrl+Menos` amplían o reducen la hoja sin cambiar dónde terminan las líneas y las páginas.

## Tema claro u oscuro

El botón con el sol o la luna abajo a la derecha (o `Ctrl+Mayús+D`) cambia del tema claro al oscuro y viceversa; **Vista → Tema** también permite seguir el tema de Windows. El PDF tiene siempre fondo blanco.

## Idioma

Markdown RW habla italiano, inglés, francés, español, alemán y chino. Al principio usa el idioma de Windows; para cambiarlo, elige **Vista → Idioma** o **Archivo → Configuración…**. Las ventanas abiertas pasan enseguida al nuevo idioma sin perder el documento ni los cambios sin guardar. El idioma de los menús no cambia el de tus documentos ni el del corrector ortográfico.

## Fidelidad al archivo original

Al guardar, las partes del documento que no has tocado se vuelven a escribir **idénticas** al original: Markdown RW solo regenera los bloques modificados, y los vuelve a leer para comprobar que dicen lo que ves. La codificación, los finales de línea (CRLF/LF) y las líneas vacías se conservan.

## Métodos abreviados útiles

| Acción | Teclas |
| :--------------------- | :--------------- |
| Nuevo / Abrir / Guardar | `Ctrl+N` / `Ctrl+O` / `Ctrl+S` |
| Guardar como | `Ctrl+Mayús+S` |
| Buscar / Reemplazar | `Ctrl+F` / `Ctrl+H` |
| Esquema del documento | `Ctrl+Mayús+O` |
| Vista de páginas | `Ctrl+Mayús+P` |
| Tema claro / oscuro | `Ctrl+Mayús+D` |
| Exportar PDF / Imprimir | `Ctrl+Mayús+E` / `Ctrl+P` |
| Ampliar / reducir texto | `Ctrl+Más` / `Ctrl+Menos` |
| Fórmula | `Ctrl+Mayús+M` |
| Nuevo comentario | `Ctrl+Alt+M` |
