import { posix } from "node:path";

import { Marked, type Token, type Tokens } from "marked";

/** A page of the manual. `slug` names the file in the docs folder and the route. */
export interface PageEntry {
  /** The page's path in the docs folder without `.md`, such as `guide/start`. */
  slug: string;
  title: string;
  /** The file it is written in, when that is outside the docs folder. */
  file?: string;
  /** Whether only the header links to it, so it has no place in a sidebar. */
  alone?: boolean;
}

/** A line of the sidebar: a page, a link, a section or the name of its own list. */
export interface NavItem {
  title: string;
  slug?: string;
  /** An address on another site. */
  href?: string;
  /** The folder of the section it opens. */
  section?: string;
  badge?: string;
  items: NavItem[];
}

/** The lists under one heading of an index. */
export interface NavGroup {
  title?: string;
  items: NavItem[];
}

/** The pages of one index, which share a sidebar. */
export interface Section {
  /** The index's folder, such as `guide/`. */
  folder: string;
  /** What the index that links here calls it. The manual's own index has none. */
  title?: string;
  groups: NavGroup[];
  pages: PageEntry[];
}

/** A docs folder's file, in a language that may lack it. */
export interface IndexReader {
  /** An index's markdown. */
  read: (file: string) => string;
  /** A page's title, or none to leave the page out. */
  title?: (page: PageEntry) => string | undefined;
  /** Whether the indexes are the docs folder's, read for a language's folder. */
  follows?: boolean;
}

/** A link to a file: lowercase folders and a file name, joined by `/`, then `.md`. */
const fileLink = /^(?:\.\/)?(?:[a-z0-9-]+\/)*(?:README|[a-z0-9-]+)\.md$/;

/** A link that climbs out of its folder to a file, such as `../CONTRIBUTING.md`. */
const outerLink = /^(?:\.\.\/)+(?:[\w.-]+\/)*([\w-]+)\.md$/;

/**
 * The page in folder `at` that a link opens, or none. The link is written in
 * folder `from`. A file outside the docs folder becomes a page of `at`.
 */
export function linkedPage(
  href: string,
  at = "",
  from = at,
): Omit<PageEntry, "title"> | undefined {
  if (fileLink.test(href)) return { slug: posix.join(at, href.slice(0, -3)) };
  const [, name] = outerLink.exec(href) ?? [];
  const file = posix.join(from, href);
  if (!name || !file.startsWith("../")) return undefined;
  return { slug: at + name.toLowerCase().replaceAll("_", "-"), file };
}

const plain = (text: string) => text.replaceAll("`", "").trim();

/** A list item's link, the code span after it, its words and the lists inside it. */
function partsOf(item: Tokens.ListItem) {
  const line = item.tokens.flatMap((child): Token[] =>
    child.type === "text" || child.type === "paragraph"
      ? (child.tokens ?? [])
      : [],
  );
  const at = line.findIndex((token) => token.type === "link");
  const link = line[at] as Tokens.Link | undefined;
  const next = line.slice(at + 1).find(({ raw }) => raw.trim());
  return {
    link,
    badge:
      link && next?.type === "codespan"
        ? (next as Tokens.Codespan).text
        : undefined,
    words: line.map(({ raw }) => raw).join(""),
    lists: item.tokens.filter(
      (child): child is Tokens.List => child.type === "list",
    ),
  };
}

/**
 * The sections of a manual, in order, from the index in `folder`. Each item of
 * an index's lists links to a page, to a Markdown file outside the docs folder,
 * to another site, or to a folder's `README.md`, which starts a section. A list inside an item belongs to it, and a
 * heading names the lists below it. A page no index lists is not part of the
 * site, and a section without pages is left out.
 */
export function readManual(
  { read, title: titleOf = ({ title }) => title, follows }: IndexReader,
  folder = "",
  docs = "docs",
): Section[] {
  // Each listed file by its address: a folder's index.md opens at the folder.
  const seen = new Map<string, string>();
  const claim = (slug: string, source: string) => {
    const address = slug.replace(/\/index$/, "");
    const other = seen.get(address);
    if (other === slug)
      throw new Error(`${source}: the manual lists ${slug}.md twice`);
    if (other)
      throw new Error(
        `${source}: ${slug}.md and ${other}.md have the same address`,
      );
    seen.set(address, slug);
  };

  const readSection = (at: string, title?: string): Section[] => {
    const file = `${at}README.md`;
    const source = posix.join(docs, file);
    const section: Section = { folder: at, title, groups: [], pages: [] };
    const inner: Section[] = [];

    const readItem = (item: Tokens.ListItem): NavItem[] => {
      const { link, badge, words, lists } = partsOf(item);
      const name = plain(link?.text ?? words);
      const readLists = () =>
        lists.flatMap((list) => list.items.flatMap(readItem));
      const branch = (items: NavItem[]) =>
        items.length > 0 ? [{ title: name, badge, items }] : [];

      if (!link && lists.length > 0) return branch(readLists());
      if (link && /^https?:/.test(link.href))
        return [{ title: name, badge, href: link.href, items: readLists() }];
      const from = follows ? at.slice(folder.length) : at;
      const page = linkedPage(link?.href ?? "", at, from);
      if (!page)
        throw new Error(`${source}: "${item.text}" does not link to a page`);
      const { slug } = page;
      claim(slug, source);

      if (posix.basename(slug) === "README") {
        const opens = slug.slice(0, -"README".length);
        const opened = readSection(opens, name);
        inner.push(...opened);
        if (opened.every(({ pages }) => pages.length === 0))
          return branch(readLists());
        return [{ title: name, badge, section: opens, items: readLists() }];
      }
      const own = titleOf({ ...page, title: name });
      if (own === undefined) return branch(readLists());
      // A language that follows the indexes has the page in a file of its own.
      section.pages.push(
        follows ? { slug, title: own } : { ...page, title: own },
      );
      return [{ title: own, badge, slug, items: readLists() }];
    };

    let group: NavGroup = { items: [] };
    for (const token of new Marked().lexer(read(file))) {
      if (token.type === "heading" && token.depth > 1) {
        group = { title: plain((token as Tokens.Heading).text), items: [] };
        section.groups.push(group);
      }
      if (token.type !== "list") continue;
      if (!section.groups.includes(group)) section.groups.push(group);
      group.items.push(...(token as Tokens.List).items.flatMap(readItem));
    }
    section.groups = section.groups.filter(({ items }) => items.length > 0);
    return [section, ...inner];
  };

  seen.set(`${folder}README`, `${folder}README`);
  return readSection(folder).filter(({ pages }) => pages.length > 0);
}

/** The first page of a manual, or of the section in a folder. */
export function firstPage(sections: Section[], folder = ""): string {
  return (
    sections.find((section) => section.folder.startsWith(folder))?.pages[0]
      ?.slug ?? ""
  );
}

/** The pages among the lines of a sidebar, nested ones included. */
export function pagesIn(items: NavItem[]): PageEntry[] {
  return items.flatMap(({ slug, title, items: inner }) => [
    ...(slug === undefined ? [] : [{ slug, title }]),
    ...pagesIn(inner),
  ]);
}

/** Whether a line of the sidebar has lines of its own. */
export function isNested({ groups }: Section): boolean {
  return groups.some(({ items }) => items.some((item) => item.items.length));
}

/** The lines above a page in its sidebar, outermost first. */
export function trailTo(items: NavItem[], slug: string): NavItem[] | undefined {
  for (const item of items) {
    if (item.slug === slug) return [];
    const trail = trailTo(item.items, slug);
    if (trail) return [item, ...trail];
  }
  return undefined;
}
