# Languages

A manual can be written in more than one language. Name them in
[`languages`](options.md), as language tags. The first one is the manual you
already have:

```json
{
  "folio": { "languages": ["en", "es", "pt-BR"] }
}
```

Each other language is a folder inside `docs/`, named by its tag in lowercase.
It has its own index, and a page keeps the file name it has in the first
language:

```text
docs/
  README.md
  getting-started.md
  es/
    README.md
    getting-started.md
  pt-br/
    README.md
    getting-started.md
```

`docs/es/getting-started.md` is served at `/docs/es/getting-started`, and
`docs/es/index.md` is the Spanish home page at `/docs/es`. The header gets a
menu that opens the same page in another language.

## A page with no translation

Translate the pages in any order. Until a page has a translation, the sidebar
lists it under the first language's name. A link to it from a translated page
opens the original. The language menu opens the home page of a language that
lacks the current page.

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

A language written from right to left, such as Arabic, mirrors the page. Code
stays left to right.

## Search, agents and link previews

Search covers the language of the page the reader is on. It ignores accents, so
`configuracion` finds "configuración".

Each language has its own `llms.txt`, such as `/docs/es/llms.txt`. The sitemap
lists every translation, and each page tells search engines where its
translations are.

The [cards](build-and-host.md) folio draws for link previews have Latin letters
only, so a page in another script shares the site's card.
