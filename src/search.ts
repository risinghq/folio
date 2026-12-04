import { createHash } from "node:crypto";

import MiniSearch from "minisearch";

import type { RenderedPage } from "./markdown.ts";
import { indexOptions, type SearchSection } from "./search-options.ts";
import type { Site } from "./site.ts";

const excerptLength = 160;

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};

/** A tag that breaks a line; any other tag sits inside one, as `<code>` does. */
const blockTag =
  /<\/?(p|li|ul|ol|div|pre|h[1-6]|table|tr|td|th|blockquote|figure|details|summary|dl|dt|dd|br|hr)\b[^>]*>/g;

/** Rendered HTML as the words a reader sees: no tags, buttons, captions or note numbers. */
function visibleText(html: string): string {
  return html
    .replace(
      /<(button|figcaption|label|script|style|sup)\b[\s\S]*?<\/\1>/g,
      " ",
    )
    .replace(blockTag, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => entities[name]!)
    .replace(/\s+/g, " ")
    .trim();
}

/** A page's sections, split at each `##` and `###` heading. */
export function pageSections(page: RenderedPage, url: string): SearchSection[] {
  const parts = page.html.split(/(?=<h[23] id=")/);
  const titles = new Map(page.headings.map((h) => [h.id, h.title]));
  const sections: SearchSection[] = [];
  let parent: string | undefined;
  for (const part of parts) {
    const heading = /^<h([23]) id="([^"]+)">[\s\S]*?<\/h\1>/.exec(part);
    const id = heading?.[2];
    const title = heading
      ? (titles.get(id!) ?? visibleText(heading[0]))
      : page.title;
    const trail =
      heading?.[1] === "3" && parent ? [page.title, parent] : [page.title];
    if (heading?.[1] === "2") parent = title;
    const text = visibleText(heading ? part.slice(heading[0].length) : part);
    if (!heading && !text) continue;
    sections.push({
      id: id ? `${url}#${id}` : url,
      title,
      trail: heading ? trail.join(" › ") : "",
      text,
      excerpt:
        text.length > excerptLength
          ? `${text.slice(0, excerptLength).replace(/\s\S*$/, "")}…`
          : text,
    });
  }
  return sections;
}

/** The search index of one language's pages, as the JSON the browser loads. */
export function searchIndex(site: Site): string {
  const search = new MiniSearch<SearchSection>(indexOptions);
  for (const [slug, page] of site.rendered) {
    for (const section of pageSections(page, site.routes.page(slug))) {
      // A page's own HTML can repeat a heading's id. The address opens the first.
      if (!search.has(section.id)) search.add(section);
    }
  }
  return JSON.stringify(search);
}

/** The built index's file name: a new index gets a new name, so it caches forever. */
export function searchFile(assetsDir: string, index: string): string {
  const hash = createHash("sha256").update(index).digest("hex").slice(0, 8);
  return `${assetsDir}/search-${hash}.json`;
}
