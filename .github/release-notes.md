folio 0.3.0 is out.

It comes right after 0.2.0 and changes how wide demos are. It also adds two
kinds of page.

```sh
bun add -d @risinghq/folio@0.3.0
```

Islands were too wide in 0.2.0, and most of them had nothing to put in that
space. They now stop at 880 px, or 960 px on a page with `layout: wide`.

The index can list a markdown file from outside the docs folder. Your
contributing guide stays where GitHub looks for it and becomes a page too:

```md
- [Contributing](../CONTRIBUTING.md)
```

A page can stand alone, such as a showcase or a changelog. Leave it out of the
index and link it from the header. It has no sidebar and no authors:

```json
"nav": [{ "text": "Showcase", "href": "showcase.md" }]
```

`authors: false` in a page's frontmatter now hides its authors. The option of
the same name still hides them everywhere, and the new `updated: false` option
hides the dates.

On a phone, the header had no room for its links and hid them. They are now in a
menu. A heading named "Versions" or "Content" no longer clashes with a part of
folio's own page.

## Breaking changes

This matters only if your stylesheet or scripts use folio's own ids. They now
start with an underscore:

```css
/* 0.2.0 */
#sidebar {
}

/* 0.3.0 */
#_sidebar {
}
```

The class `language-toggle` is now `menu-toggle`.

## Known problems

- folio does not tell you when a translation is older than its original.
- Vercel clones only the last commits, so pages built there show no authors.

## What to do

Upgrade and run your docs build. Report problems at
https://github.com/risinghq/folio/issues.
