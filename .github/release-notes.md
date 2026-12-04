folio 0.4.0 is out.

It comes right after 0.3.0 and is about large manuals. It also tidies the
header.

```sh
bun add -d @risinghq/folio@0.4.0
```

I built Cloudflare's documentation with folio, about 7,250 pages, and fixed what
got in the way. Social cards are now drawn in up to four threads and use less
memory. A manual of 544 pages builds in 6 seconds instead of 19, with half the
memory.

When pages cannot render, the build now lists all of them by name. It used to
stop at the first one.

The links to npm and to the repository are now icons beside each other in the
header.

An image path that starts with `/` can now start from the docs folder. Headings
inside tabs and other containers no longer share an address.

## Breaking changes

This matters only if your stylesheet uses the class of the header's buttons. It
has a new name:

```css
/* 0.3.0 */
.menu-toggle {
}

/* 0.4.0 */
.icon-button {
}
```

folio now needs Node 22.12 or later.

## Known problems

- Search downloads about 1.5 KB for each page the first time a reader uses it.
  That is too much for a manual of several thousand pages.
- folio does not tell you when a translation is older than its original.
- Vercel clones only the last commits, so pages built there show no authors.

## What to do

Upgrade and run your docs build. Report problems at
https://github.com/risinghq/folio/issues.
