# Languages

A manual can be written in more than one language. Name them in
[`languages`](options.md), as language tags. The first one is the default:

```json
{
  "folio": { "languages": ["en", "es", "pt-BR"] }
}
```

The manual you already have stays in `docs/`. Each other language is a folder
inside it, named by its tag in lowercase. A page has the same file name in every
language:

```text
docs/
  README.md
  getting-started.md
  es/
    getting-started.md
  pt-br/
    getting-started.md
```

`docs/es/getting-started.md` is served at `/docs/es/getting-started`, and
`docs/es/index.md` is the Spanish home page at `/docs/es`. The header gets a
menu that opens the same page in another language. This manual is in English and
Spanish, so you can try it here.

The pages of a folder follow the order of `docs/README.md`, each under its own
title. Give the folder a `README.md` to order them another way, or to translate
the names of the groups.

## Change the default

The default language is the one a reader gets at `/`, and the one
[agents](agents.md) read. To change it, put another language first:

```json
{
  "folio": { "languages": ["es", "en", "pt-BR"] }
}
```

No file moves, and every page keeps its address. The English home page is now at
`/docs`.

A manual written only in Spanish needs no folder: set `languages` to `["es"]`.

## A page with no translation

Translate the pages in any order. Until a page has a translation, the reader
gets the original at the translated address, such as `/docs/es/settings`. A note
above it says so, and the menus around it stay in the reader's language. The
sidebar lists these pages under the name of the language they are in.

## The interface

The words around a page, such as "Search" and "On this page", are built in for
English and Spanish. Other languages show them in English until `text` gives
them:

```json
{
  "folio": {
    "languages": ["en", "fr"],
    "text": { "fr": { "search": "Rechercher", "next": "Suivant" } }
  }
}
```

[`src/text.ts`](../src/text.ts) lists every word.

Your own header links and footer take one text for every language, or one for
each:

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

An [island](islands.md#the-pages-language) learns the page's language too.

A language written from right to left, such as Arabic, mirrors the page. Code
stays left to right.

## Search and link previews

Search covers the language of the page the reader is on. It ignores accents, so
`configuracion` finds "configuración".

The sitemap lists every translation, and each page tells search engines where
its translations are.

The [cards](build-and-host.md) folio draws for link previews have Latin letters
only, so a page in another script shares the site's card.
