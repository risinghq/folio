# Write the manual

A manual is a folder of markdown files and an index, `README.md`, that orders
them.

## The index

The lists in `docs/README.md` name the pages. Each item links to a file in the
folder, and the link text is the page's title in the sidebar. A `##` heading
starts a group: the sidebar and `llms.txt` show it above the pages listed under
it.

```md
- [Getting started](getting-started.md)
- [`createThing`](create-thing.md)

## Guide

- [Writing pages](guide/writing.md)
```

A file name, and each folder above it, is lowercase letters, digits and dashes.
The path without `.md` is the page's route: `guide/writing.md` is
`docs/guide/writing`. Backticks in the link text are dropped from the sidebar
title. The build fails when an item does not link to such a file. A page the
index does not list is not part of the site.

A list inside an item folds under it. The item may be a page of its own, or only
a name. An `index.md` opens at its folder's address. An item can also link to
another site, and a code span after any link is its badge:

```md
- [Routing](routing/index.md) `beta`
  - [Dynamic routes](routing/dynamic.md)
- Reference
  - [Options](reference/options.md)
- [Changelog](https://example.com/changelog)
```

## Sections

An item that links to another folder's `README.md` opens a section. That file is
the section's index, and its pages get a sidebar of their own. The name at the
top of the sidebar opens the list of sections.

```md
- [Getting started](getting-started.md)
- [API](api/README.md)
```

## A page

The page's first `#` heading is its title. The first paragraph after it becomes
the page's meta description. The sidebar numbers the pages in index order,
unless some of them fold.

A page may open with YAML frontmatter. `title` stands in for a missing `#`
heading, `description` for the first paragraph, and `authors` for the
[people git names](#authors). Other keys are ignored.

```md
---
title: Writing pages
description: How a page links, warns and labels code.
---
```

Every `##` and `###` heading gets an anchor and an entry in the page's table of
contents. On a wide screen the contents sit in a right rail; on a narrow one
they fold into the top of the page.

With the site's [`url`](options.md), the menu beside Copy page also opens
ChatGPT or Claude with a prompt to read the page's Markdown.

## Authors

Under its title, a page names the people who committed to its file and dates it
by the last change. Whoever committed most comes first. Co-authors count, bots
do not, and a moved file keeps its history. A shallow clone has no history, so
its pages name nobody.

A person who commits with their GitHub noreply address gets their picture and a
link to their profile. [`authors`](options.md) adds them for anyone else, by
GitHub login or by the name in git:

```json
"authors": {
  "Ana": { "name": "Ana Ruiz", "url": "https://ana.example", "avatar": "https://ana.example/me.png" }
}
```

When git does not tell who wrote a page, name them in its frontmatter:

```md
---
authors: Ana, octocat
---
```

`authors: false` in the options names nobody on any page.

## Search

The header's Search button, the `/` key and Ctrl+K or Cmd+K open a search of the
whole manual. Each `##` and `###` section is a result under its page title, so a
match opens at its heading. A match in a heading ranks above a match in the
text. A word matches from its start and through a small typo. The search reads
the text a reader sees, code included.

The search loads when the reader first reaches for it, so a page costs nothing
extra until then.

## The home page

`docs/index.md` is the page at `/`. It has no sidebar. Its `#` heading is the
large title, and a paragraph that holds only links becomes a row of buttons, the
first one filled:

```md
# my-package

What my-package does, in one line.

[Get started](getting-started.md) [GitHub](https://github.com/o/my-package)
```

An [island](islands.md) on the last line of `index.md` stands beside the text on
a wide screen and under it on a narrow one: a place for the project's showcase
demo.

Without `index.md`, the home page shows the title and a link to the first page.
Leave `index.md` out of `README.md`'s list.

## Images

An image whose path is inside the docs folder is served with the site:

```md
![The settings panel](images/settings.png)
```

The path is relative to the page, stays inside the docs folder, and ends in
`.png`, `.jpg`, `.jpeg`, `.gif`, `.svg`, `.webp` or `.avif`. The build copies
only the images a page shows, and fails when one is missing. Each `<img>`
carries the file's width and height, so the page does not move when it loads. An
image with an `http` or `https` address stays as written.

## Public files

The site serves each file in `docs/public/` as it is, from its root:
`docs/public/demo.html` opens at `/demo`. A file there replaces the one folio
writes under the same name, such as `favicon.svg`, `robots.txt`, `llms.txt` or
`_headers`. A project with its own Vite config uses Vite's `public/` folder
instead.

## Links

A link to another page, `[Islands](islands.md)`, becomes that page's route and
keeps its `#hash`. A relative link resolves from the page's folder, so
`guide/writing.md` reaches the first page with `../getting-started.md`. A link
that starts with `/` resolves from the docs folder and may leave out `.md`:
`/create-thing#options`. A link to any other file in the repository, such as
`../src/index.ts` or a page the index does not list, opens it on GitHub when the
`repository` option is set. An image in the docs folder is served with the site.

Any other path is a path of the site, such as `/demo` for a
[public file](#public-files). The build fails when nothing is served there, and
names the page and the link.

The same rules apply to `href`, `src`, `srcset` and `poster` in raw HTML. A
markdown link to an `http` or `https` address gets `rel="noreferrer"`.

## Code blocks

Shiki highlights a fenced block in any language it knows. A language Shiki does
not know renders as plain text. Each block shows its language and a Copy button.
A label in brackets after the language replaces it, to name a file:

````md
```ts [vite.config.ts]
export default {};
```
````

Line numbers in braces after the language mark lines, as in `ts {1,3-5}`. A
comment at the end of a line marks that line:

| Comment              | The line                                    |
| -------------------- | ------------------------------------------- |
| `// [!code ++]`      | is added, in green.                         |
| `// [!code --]`      | is removed, in red. Copy leaves it out.     |
| `// [!code focus]`   | stays sharp; the others blur until hovered. |
| `// [!code hl]`      | is highlighted.                             |
| `// [!code error]`   | is marked as an error.                      |
| `// [!code warning]` | is marked as a warning.                     |

The comment takes the language's own syntax, such as `# [!code ++]` in a shell
block. folio removes it from the page.

`::: code-group` shows the code blocks inside it as tabs, labelled by each
block's language or file name. The tabs switch without JavaScript.

````md
::: code-group

```sh [npm]
npm install @risinghq/folio
```

```sh [bun]
bun add @risinghq/folio
```

:::
````

## Callouts

A GitHub alert becomes a callout titled with its kind: `NOTE`, `TIP`,
`IMPORTANT`, `WARNING` or `CAUTION`.

```md
> [!WARNING]
> This deletes the folder.
```

A container does the same with `::: note`, `info`, `tip`, `important`,
`warning`, `caution` or `danger`. Text after the kind replaces the title and may
hold inline markdown. `::: details` folds its body under the title, and
`::: code-group` shows code blocks as tabs (see [Code blocks](#code-blocks)),
and `::: layers` draws a list as a stack (see [Layers](#layers)). A container
with any other kind stays as text.

```md
::: tip Keep it short
One idea per page.
:::
```

A quote without a marker stays a quote.

## Layers

`::: layers` draws a list as a stack of plates, the first item on top. Selecting
a plate shows its text. The text after `layers` is the caption.

```md
::: layers A request

- **Router.** Matches the URL to a handler.
  - Routes
  - Middleware
- **Handler.** Runs your code.
- **Database.** Answers the query.

:::
```

::: layers A request

- **Router.** Matches the URL to a handler.
  - Routes
  - Middleware
- **Handler.** Runs your code.
- **Database.** Answers the query.

:::

Each item starts with the layer's name in bold. A list inside an item puts one
block on the plate for each of its items. The list stays a list on GitHub and in
the page's Markdown copy, and the figure works without JavaScript.

## Tables

A markdown table scrolls sideways on a narrow screen instead of overflowing the
page.

| Column | Meaning            |
| ------ | ------------------ |
| `a`    | The first column.  |
| `b`    | The second column. |
