import { listOf, splitFrontmatter } from "./markdown.ts";
import { escapeHtml } from "./strings.ts";

/** A page's path below its language. A folder's index.md opens at the folder. */
export const addressName = (slug: string) => slug.replace(/\/index$/, "");

/**
 * The page each former address opens, from the `aliases` of every page's
 * frontmatter. Both are paths below the language's folder, so a page renamed in
 * one language has moved in all of them.
 */
export function readAliases(
  manuals: { folder: string; sources: Map<string, string> }[],
  reserved: string[],
): Map<string, string> {
  const pages = manuals.flatMap(({ folder, sources }) =>
    [...sources].map(([slug, source]) => ({
      file: `${slug}.md`,
      name: slug.slice(folder.length),
      aliases: listOf(splitFrontmatter(source).fields.aliases),
    })),
  );
  const taken = new Set(pages.map(({ name }) => addressName(name)));
  const found = new Map<string, string>();
  for (const { file, name, aliases } of pages) {
    for (const alias of aliases) {
      const fail = (reason: string) => {
        throw new Error(`folio: ${file}: the alias ${alias} ${reason}`);
      };
      if (!/^(?:[a-z0-9-]+\/)*[a-z0-9-]+$/.test(alias))
        fail("must be a page's old path without .md, such as guide/start");
      if (taken.has(addressName(alias))) fail("is the address of a page");
      if (reserved.some((folder) => folder && `${alias}/`.startsWith(folder)))
        fail("is in the folder of a language or a version");
      const other = found.get(addressName(alias)) ?? name;
      if (other !== name) fail(`is also an alias of ${other}.md`);
      found.set(addressName(alias), name);
    }
  }
  return found;
}

/**
 * The page at a former address. A static host cannot redirect, so the page
 * does, and keeps the part of the address a reader's link points at.
 */
export function redirectPage(
  url: string,
  title: string,
  canonical: string,
): string {
  const to = JSON.stringify(url).replaceAll("<", "\\u003c");
  const href = escapeHtml(url);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${escapeHtml(title)}</title>
<link rel="canonical" href="${escapeHtml(canonical)}">
<script>location.replace(${to} + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0; url=${href}"></noscript>
</head>
<body><a href="${href}">${escapeHtml(title)}</a></body>
</html>
`;
}
