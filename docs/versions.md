# Versions

A reader on an older release needs the manual for that release. Name each older
version in [`versions`](options.md), with the git tag or branch that holds it:

```json
{
  "folio": { "versions": { "2.x": "v2.8.1", "1.x": "v1.9.0" } }
}
```

folio reads the `docs/` folder of that tag, so there is no copy to keep in the
repository. `docs/start.md` at `v1.9.0` is served at `/docs/1.x/start`. The
manual in your working tree is the latest version and keeps its addresses.

The version in the header becomes a menu that opens the same page in another
version. When a version lacks the page, the menu says so, and the reader gets a
page that links to the newest version that has it.

## Fix an old manual

A tag never changes. To correct an old manual, point its version at a branch:

```json
{
  "folio": { "versions": { "1.x": "1.x-docs" } }
}
```

The next build of the site uses the branch's newest commit.

## What an old page leaves out

Each old page says which version it is for and links to the latest one. Search
covers the version the reader is in. Search engines are sent to the latest
version of a page when it still exists.

[Islands](islands.md) run the code of the latest version, so an old page links
to the latest page in their place.

A dead link in an old version does not fail the build.

## In CI

A CI clone often has no tags. The build fetches the ones it needs from `origin`,
and fails when a version's tag or branch does not exist.
