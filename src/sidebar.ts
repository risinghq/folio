import { glyph } from "./glyphs.ts";
import type { PageInput } from "./layout.ts";
import {
  firstPage,
  isNested,
  trailTo,
  type NavItem,
  type Section,
} from "./manual.ts";
import type { Borrowed } from "./site.ts";
import { escapeHtml } from "./strings.ts";
import { english, type Language, type Text } from "./text.ts";

/** The section a page belongs to: the one that lists it, else its folder's. */
export function sectionOf(sections: Section[], slug: string): Section {
  const listed = sections.find(({ pages }) =>
    pages.some((page) => page.slug === slug),
  );
  const [nearest] = sections
    .filter(({ folder }) => slug.startsWith(folder))
    .sort((a, b) => b.folder.length - a.folder.length);
  return (
    listed ?? nearest ?? sections[0] ?? { folder: "", groups: [], pages: [] }
  );
}

function nameOf(section: Section, text: Text): string {
  return escapeHtml(section.title ?? text.manual);
}

/** A page's place in its section, or none when the section has branches. */
function numberOf(section: Section, slug: string): string {
  const index = section.pages.findIndex((page) => page.slug === slug);
  return index === -1 || isNested(section)
    ? ""
    : String(index + 1).padStart(2, "0");
}

function currentWhen(isCurrent: boolean): string {
  return isCurrent ? ' aria-current="page"' : "";
}

/** The attributes of text in another language than the page around it. */
export function written({ code, dir }: Language): string {
  return `lang="${code}" dir="${dir}"`;
}

/** The untranslated pages of a section, under the name of their language. */
function untranslatedList(
  { routes, sections, borrowed = new Map<string, Borrowed>() }: PageInput,
  section: Section,
  current: string,
): string {
  const own = [...borrowed.values()].filter(
    ({ slug, alone }) => !alone && sectionOf(sections, slug) === section,
  );
  const number = isNested(section) ? "" : '<span class="num"></span>';
  return [...Map.groupBy(own, (page) => page.language)]
    .map(([language, pages]) => {
      const items = pages
        .map(
          ({ slug, title }) =>
            `<li><a href="${routes.page(slug)}"${currentWhen(slug === current)}>${number}<span>${escapeHtml(title)}</span></a></li>`,
        )
        .join("");
      return `<div ${written(language)}><p class="sidebar-group">${escapeHtml(language.name)}</p><ul>${items}</ul></div>`;
    })
    .join("");
}

/** The section's name. With others to read, it opens a menu of them. */
function sectionMenu(input: PageInput, section: Section, text: Text): string {
  const { sections, routes } = input;
  const name = nameOf(section, text);
  if (sections.length < 2) return `<span>${name}</span>`;
  const links = sections
    .map((other) => {
      const current = other === section ? ' aria-current="true"' : "";
      return `<a href="${routes.page(other.pages[0]?.slug ?? "")}"${current}>${nameOf(other, text)}</a>`;
    })
    .join("");
  return `<button class="section-toggle" type="button" popovertarget="_sections">${name}${glyph("chevronDown")}</button><div class="menu section-menu" id="_sections" popover>${links}</div>`;
}

/** The pages of the current page's section: a column, or a drawer on a phone. */
export function sidebar(input: PageInput, current: string): string {
  const { sections, routes } = input;
  const { text } = input.language ?? english;
  const section = sectionOf(sections, current);
  const nested = isNested(section);
  const open = new Set(
    section.groups.flatMap(({ items }) => trailTo(items, current) ?? []),
  );

  const target = ({ slug, href, section: folder }: NavItem) => {
    if (slug !== undefined) return routes.page(slug);
    if (folder !== undefined) return routes.page(firstPage(sections, folder));
    return href;
  };
  const link = (item: NavItem, words: string, badge = "") => {
    const url = target(item);
    if (url === undefined) return "";
    const number = nested
      ? ""
      : `<span class="num">${numberOf(section, item.slug ?? "")}</span>`;
    const leaves = item.href ? ' rel="noreferrer"' : "";
    const arrow = item.href ? glyph("arrowUpRight") : "";
    return `<li><a href="${escapeHtml(url)}"${currentWhen(item.slug === current)}${leaves}>${number}<span>${escapeHtml(words)}</span>${badge}${arrow}</a></li>`;
  };
  const line = (item: NavItem): string => {
    const badge = item.badge
      ? `<span class="badge">${escapeHtml(item.badge)}</span>`
      : "";
    if (item.items.length === 0) return link(item, item.title, badge);
    const isOpen = open.has(item) || item.slug === current;
    return `<li><details${isOpen ? " open" : ""}><summary><span>${escapeHtml(item.title)}</span>${badge}${glyph("chevronDown")}</summary><ul>${link(item, text.overview)}${item.items.map(line).join("")}</ul></details></li>`;
  };

  const list = nested ? "ul" : "ol";
  const groups = section.groups
    .map(({ title, items }) => {
      const heading = title
        ? `<p class="sidebar-group">${escapeHtml(title)}</p>`
        : "";
      return `${heading}<${list}>${items.map(line).join("")}</${list}>`;
    })
    .join("\n");
  return `<nav class="sidebar" id="_sidebar" aria-label="${nameOf(section, text)}">
<div class="sidebar-head">${sectionMenu(input, section, text)}<span>${section.pages.length}</span><button class="menu-close" type="button" aria-label="${escapeHtml(text.closeManual)}"></button></div>
${groups}
${untranslatedList(input, section, current)}</nav>
<div class="scrim" aria-hidden="true"></div>`;
}

/** The bar that opens the sidebar on a phone, and names the page. */
export function menuBar(input: PageInput, slug: string, title: string): string {
  const { text } = input.language ?? english;
  const section = sectionOf(input.sections, slug);
  const page = `${numberOf(section, slug)} ${escapeHtml(title)}`.trim();
  return `<div class="menu-bar"><button class="menu-button" type="button" aria-controls="_sidebar" aria-expanded="false"><span class="menu-icon" aria-hidden="true"></span>${nameOf(section, text)}</button><span class="menu-crumb">/ ${page}</span></div>`;
}

/** Where a page is: its section, and the lines of the sidebar above it. */
export function breadcrumb(input: PageInput, slug: string): string {
  const { routes, sections } = input;
  const { text } = input.language ?? english;
  const section = sectionOf(sections, slug);
  const first = routes.page(section.pages[0]?.slug ?? "");
  const trail = section.groups.flatMap(
    ({ items }) => trailTo(items, slug) ?? [],
  );
  const parts = [
    `<a href="${first}">${nameOf(section, text)}</a>`,
    ...trail.map((item) =>
      item.slug === undefined
        ? escapeHtml(item.title)
        : `<a href="${routes.page(item.slug)}">${escapeHtml(item.title)}</a>`,
    ),
    numberOf(section, slug),
  ];
  return `<p class="crumb">${parts.filter(Boolean).join(" / ")}</p>`;
}

/** Links to the pages before and after one in its section. */
export function pager(input: PageInput, slug: string): string {
  const { routes, sections } = input;
  const { text, dir } = input.language ?? english;
  const section = sectionOf(sections, slug);
  const index = section.pages.findIndex((page) => page.slug === slug);
  if (index === -1) return "";
  const [back, forward] = dir === "rtl" ? ["→", "←"] : ["←", "→"];
  const link = (offset: number, rel: string) => {
    const page = section.pages[index + offset];
    if (!page) return "";
    const number = numberOf(section, page.slug);
    const caption =
      rel === "prev"
        ? [`${back} ${escapeHtml(text.previous)}`, number]
        : [number, `${escapeHtml(text.next)} ${forward}`];
    return `<a href="${routes.page(page.slug)}" rel="${rel}"><span>${caption.filter(Boolean).join(" · ")}</span>${escapeHtml(page.title)}</a>`;
  };
  return `<nav class="pager" aria-label="${escapeHtml(text.pages)}">${link(-1, "prev")}${link(1, "next")}</nav>`;
}
