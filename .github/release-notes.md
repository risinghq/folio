folio 0.2.0 is out.

It comes soon after 0.1.0 and lets a manual grow much larger. A few mistakes
that used to pass now stop the build; they are under Breaking changes.

```sh
bun add -d @risinghq/folio@0.2.0
```

Pages now credit the people who wrote them. folio reads the names from git, with
co-authors and without bots. Give the build the full history (`fetch-depth: 0`
on GitHub Actions) to see them.

The index can nest. A list inside an item folds under it in the sidebar, and a
link to another folder's `README.md` opens a section with a sidebar of its own.
A manual of 7,200 short pages builds in 13 seconds on a 4-core server.

```md
- [Routing](routing/index.md) `beta`
  - [Dynamic routes](routing/dynamic.md)
- [API](api/README.md)
```

A page can pick a layout in its frontmatter. `layout: wide` gives its islands,
tables and code the room of the right column, and `layout: home` opens a section
like the home page does.

There are new blocks for a page: `::: tabs`, `::: steps`, `::: cards`,
footnotes, and npm commands that also show for pnpm, yarn and bun.
`<!-- include shared/note.md -->` shares text between pages, and
`<!-- pages -->` lists the pages under this one. When you move a page, `aliases`
in its frontmatter keeps the old address working.

Islands are wider on a wide screen. The rest is tests and docs.

## Breaking changes

folio used to ignore `layout`, `aliases` and `authors` in frontmatter, and now
it reads them. A `layout` other than `wide` or `home` stops the build. Remove it
to get the normal page:

```md
---
layout: doc
---
```

An alias is now the page's old path without `.md`. Write `old/page`;
`/old/page/` stops the build.

An index that lists a page twice stops the build. Keep one of the two lines. Two
pages with the same address stop it too, such as `api.md` and `api/index.md`,
where one used to replace the other. Rename one of them.

`::: tabs`, `::: steps` and `::: cards` used to stay as text. Now they stop the
build when they do not hold [the list they need][format].

[format]: https://opensource.rising.sh/folio/docs/format-a-page

## Known problems

- folio does not tell you when a translation is older than its original.
- Vercel clones only the last commits, so pages built there show no authors.

## What to do

Upgrade and run your docs build. Report problems at
https://github.com/risinghq/folio/issues.
