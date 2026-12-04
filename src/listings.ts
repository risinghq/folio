import { replaceComments } from "./comments.ts";
import { firstPage, type NavItem, type Section } from "./manual.ts";
import { pageHead } from "./markdown.ts";

/** The lines under a page in its index, or beside it when it has none. */
function linesAt(items: NavItem[], slug: string): NavItem[] | undefined {
  for (const item of items) {
    if (item.slug === slug)
      return item.items.length > 0
        ? item.items
        : items.filter((other) => other !== item);
    const lines = linesAt(item.items, slug);
    if (lines) return lines;
  }
  return undefined;
}

/** Plain text as markdown on one line. */
const inline = (text: string) =>
  text.replace(/\s+/g, " ").replace(/\\?([[\]<])/g, "\\$1");

/**
 * Turns `<!-- pages -->` into cards that link to the pages the index lists
 * under this one. The home page lists those of the manual's first section.
 */
export function expandListings(
  markdown: string,
  slug: string,
  folder: string,
  sections: Section[],
  sources: Map<string, string>,
): string {
  const card = (item: NavItem): string[] => {
    const { title, section } = item;
    const page =
      item.slug ??
      (section === undefined ? undefined : firstPage(sections, section));
    const url = item.href ?? (page && `/${page.slice(folder.length)}.md`);
    if (!url) return item.items.flatMap(card);
    const { summary } = pageHead(sources.get(page ?? "") ?? "");
    return [
      `- [${inline(title)}](${url})${summary ? `: ${inline(summary)}` : ""}`,
    ];
  };
  return replaceComments(markdown, "pages", () => {
    const lists = sections.map(({ groups }) =>
      groups.flatMap(({ items }) => items),
    );
    const lines = lists.map((items) => linesAt(items, slug)).find(Boolean);
    const cards = (lines ?? lists[0] ?? []).flatMap(card);
    return cards.length > 0 ? `::: cards\n\n${cards.join("\n")}\n\n:::` : "";
  });
}
