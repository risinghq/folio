# Format a page

Every format here is plain markdown, so the source still reads well on GitHub
and in the page's Markdown copy.

A container opens with `:::` and its kind, and closes with `:::`. A container
that holds another one opens and closes with more colons, as in `::::`. A
container of a kind this page does not name stays as text.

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
block's language or file name:

````md
::: code-group

```ts [vite.config.ts]
export default {};
```

```json [package.json]
{ "type": "module" }
```

:::
````

## Package managers

Write a block of npm commands and mark it `packages`. The page shows it for npm,
pnpm, yarn and bun:

````md
```sh packages
npm install -D @risinghq/folio
npm exec folio build
```
````

```sh packages
npm install -D @risinghq/folio
npm exec folio build
```

The block takes `npm install`, `uninstall`, `run`, `test`, `start`, `create` and
`exec`, and `npx`. Use `npm exec` for a tool the project installs, and `npx` for
one to download and run once. The build fails on a command it cannot translate.

## Tabs

`::: tabs` turns a list into tabs. Each item starts with the tab's name in bold
and may hold anything a page can:

```md
::: tabs

- **Dashboard**

  Open **Settings** and select **New key**.

- **API**

  Send a `POST` request to `/keys`.

:::
```

::: tabs

- **Dashboard**

  Open **Settings** and select **New key**.

- **API**

  Send a `POST` request to `/keys`.

:::

Choosing a tab opens the tabs with the same name all over the site, and the next
page remembers it. Tabs also switch without JavaScript.

## Steps

`::: steps` draws a numbered list as a path:

```md
::: steps

1. Create the `docs` folder.

2. Write the first page.

   Start it with a `#` heading.

3. List the page in `README.md`.

:::
```

::: steps

1. Create the `docs` folder.

2. Write the first page.

   Start it with a `#` heading.

3. List the page in `README.md`.

:::

## Cards

`::: cards` draws a list of links as cards. Each item starts with the link, and
the rest is its text:

```md
::: cards

- [Islands](islands.md): Put a live component on a page.
- [Theme](theme.md): Change the colors and the fonts.

:::
```

::: cards

- [Islands](islands.md): Put a live component on a page.
- [Theme](theme.md): Change the colors and the fonts.

:::

A line with only `<!-- pages -->` becomes cards for the pages that the index
[lists under this one](write-the-manual.md#the-index), each with its first
paragraph. A page with none under it gets the pages beside it.

## Shared text

A line with only an `include` comment becomes the text of another file:

```md
<!-- include shared/requirements.md -->
```

The path works like a link's: it is relative to the page, or starts with `/` for
the docs folder. Links and images in the shared file resolve from that file's
folder. Leave the file out of the index, so that it is not a page of its own. A
translation that lacks the file uses the one in the docs folder.

## Callouts

A GitHub alert becomes a callout titled with its kind: `NOTE`, `TIP`,
`IMPORTANT`, `WARNING` or `CAUTION`.

```md
> [!WARNING]
> This deletes the folder.
```

> [!WARNING]
> This deletes the folder.

A container does the same with `::: note`, `info`, `tip`, `important`,
`warning`, `caution` or `danger`. Text after the kind replaces the title and may
hold inline markdown. `::: details` folds its body under the title.

```md
::: tip Keep it short
One idea per page.
:::
```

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
block on the plate for each of its items.

## Tables

A markdown table scrolls sideways on a narrow screen instead of overflowing the
page.

| Column | Meaning            |
| ------ | ------------------ |
| `a`    | The first column.  |
| `b`    | The second column. |

## Footnotes

`[^name]` in the text cites a note, and `[^name]:` at the start of a line writes
it. The notes go at the end of the page, numbered in the order the text cites
them.

```md
The build takes 13 seconds.[^build]

[^build]: Measured with 7,200 pages on 4 cores.
```

The build takes 13 seconds.[^build]

[^build]: Measured with 7,200 pages on 4 cores.
