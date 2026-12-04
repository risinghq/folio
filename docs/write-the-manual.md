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

The index can also list a markdown file from outside the folder, such as the
repository's contributing guide. Its name in lowercase is its address, so this
one opens at `docs/contributing`:

```md
- [Contributing](../CONTRIBUTING.md)
```

The file stays where GitHub looks for it, and its links work in both places.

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
[people git names](#authors). `layout` picks the page's [layout](#layouts), and
`aliases` keeps its [old addresses](#move-a-page). Other keys are ignored.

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

[Format a page](format-a-page.md) lists what a page can hold: code, tabs, steps,
cards, callouts and more.

## Layouts

A page looks like this one unless its frontmatter names another layout:

| `layout` | The page                                                                                                                                 |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `wide`   | gives its islands, tables, code and cards more width. Its contents fold into the top.                                                    |
| `home`   | drops the sidebar and the contents, like [the home page](#the-home-page), and a line of links becomes buttons. Use it to open a section. |

## A page outside the manual

A showcase or a changelog reads better on its own. Leave it out of `README.md`
and link it from the header with [`nav`](options.md):

```json
"nav": [{ "text": "Showcase", "href": "showcase.md" }]
```

The page opens at `docs/showcase`, without the sidebar, the authors or the links
to the next page. Search finds it. With `layout: wide`, its demos get more
width.

## Move a page

When you rename or move a page, put its old path in `aliases`, without `.md`:

```md
---
aliases: start, guide/install
---
```

Each old address then opens the page, in every language, and the
[version menu](versions.md) finds the page under its old name.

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

For a cleaner page, `authors: false` in its frontmatter names nobody. In the
[options](options.md), `authors: false` does that for every page, and
`updated: false` hides the dates.

## Search

The header's Search button, the `/` key and Ctrl+K or Cmd+K open a search of the
whole manual. Each `##` and `###` section is a result under its page title, so a
match opens at its heading. A match in a heading ranks above a match in the
text. A word matches from its start and through a small typo. The search reads
the text a reader sees, code included.

The search loads when the reader first reaches for it, so a page costs nothing
extra until then. It then downloads about 1.5 KB for each page of the manual.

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

The path is relative to the page, or to the docs folder when it starts with `/`.
It stays inside the docs folder and ends in `.png`, `.jpg`, `.jpeg`, `.gif`,
`.svg`, `.webp` or `.avif`. The build copies only the images a page shows, and
fails when one is missing. Each `<img>` carries the file's width and height, so
the page does not move when it loads. An image with an `http` or `https` address
stays as written.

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
