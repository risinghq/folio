# Idiomas

Un manual puede estar escrito en más de un idioma. Nómbralos en
[`languages`](options.md) con sus etiquetas de idioma. El primero es el
predeterminado:

```json
{
  "folio": { "languages": ["en", "es", "pt-BR"] }
}
```

El manual que ya tienes se queda en `docs/`. Cada uno de los otros idiomas es
una carpeta ahí dentro, con su etiqueta en minúsculas como nombre. Una página
tiene el mismo nombre de archivo en todos los idiomas:

```text
docs/
  README.md
  getting-started.md
  es/
    getting-started.md
  pt-br/
    getting-started.md
```

`docs/es/getting-started.md` queda en `/docs/es/getting-started`, y
`docs/es/index.md` es la página de inicio en español, en `/docs/es`. El
encabezado muestra un menú que abre la misma página en otro idioma. Este manual
está en inglés y en español, así que puedes probarlo aquí.

Las páginas de una carpeta siguen el orden de `docs/README.md`, cada una con su
propio título. Agrega un `README.md` a la carpeta para ordenarlas de otra forma
o para traducir los nombres de los grupos.

## Cambiar el idioma predeterminado

El idioma predeterminado es el que recibe el lector en `/` y el que leen los
[agentes](agents.md). Para cambiarlo, pon otro idioma primero:

```json
{
  "folio": { "languages": ["es", "en", "pt-BR"] }
}
```

No hay que mover archivos, y cada página conserva su dirección. La página de
inicio en inglés pasa a estar en `/docs`.

Un manual escrito solo en español no necesita una carpeta: pon `["es"]` en
`languages`.

## Una página sin traducción

Traduce las páginas en el orden que quieras. Mientras una página no tenga
traducción, el lector ve la original en la dirección traducida, como
`/docs/es/settings`. Una nota lo avisa, y los menús siguen en el idioma del
lector. La barra lateral agrupa estas páginas bajo el nombre del idioma en que
están escritas.

## La interfaz

Las palabras que rodean la página, como "Buscar" y "En esta página", vienen
incluidas en inglés y en español. Los demás idiomas las muestran en inglés hasta
que las escribas en `text`:

```json
{
  "folio": {
    "languages": ["en", "fr"],
    "text": { "fr": { "search": "Rechercher", "next": "Suivant" } }
  }
}
```

La lista completa está en [`src/text.ts`](../../src/text.ts).

Tus propios enlaces del encabezado y el pie de página aceptan un texto para
todos los idiomas, o uno para cada idioma:

```json
{
  "folio": {
    "languages": ["en", "es"],
    "nav": [
      { "text": { "en": "Changelog", "es": "Cambios" }, "href": "/changelog" }
    ],
    "footer": { "en": "MIT licensed.", "es": "Con licencia MIT." }
  }
}
```

Una [isla](islands.md#el-idioma-de-la-página) también recibe el idioma de la
página.

Un idioma que se escribe de derecha a izquierda, como el árabe, invierte la
página. El código sigue de izquierda a derecha.

## Búsqueda y vistas previas

La búsqueda cubre el idioma de la página que está abierta. No distingue tildes,
así que `configuracion` encuentra "configuración".

El mapa del sitio incluye todas las traducciones, y cada página indica a los
buscadores dónde están las suyas.

Las [tarjetas](build-and-host.md) que folio dibuja para las vistas previas solo
tienen letras latinas, así que una página en otro alfabeto usa la tarjeta del
sitio.
