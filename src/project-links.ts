import { glyph, type GlyphName } from "./glyphs.ts";
import type { ResolvedOptions } from "./options.ts";
import { escapeHtml } from "./strings.ts";

interface ProjectLink {
  name: string;
  icon: GlyphName;
  href: string;
}

const hosts: Record<string, Omit<ProjectLink, "href">> = {
  "github.com": { name: "GitHub", icon: "github" },
  "gitlab.com": { name: "GitLab", icon: "gitlab" },
};

/** The repository's link, named by its host when folio has no icon for it. */
function repositoryLink(href: string): ProjectLink {
  const { hostname = href } = URL.parse(href) ?? {};
  return { ...(hosts[hostname] ?? { name: hostname, icon: "git" }), href };
}

function projectLinks({ npm, repository }: ResolvedOptions): ProjectLink[] {
  const links = repository ? [repositoryLink(repository)] : [];
  if (npm)
    links.unshift({
      name: "npm",
      icon: "npm",
      href: `https://www.npmjs.com/package/${npm}`,
    });
  return links;
}

/** The project's package and repository as icons, for the header. */
export function projectIcons(options: ResolvedOptions): string {
  const icons = projectLinks(options).map(({ name, icon, href }) => {
    const label = escapeHtml(name);
    return `<a class="icon-button" href="${escapeHtml(href)}" rel="noreferrer" aria-label="${label}" title="${label}">${glyph(icon)}</a>`;
  });
  return icons.length
    ? `<div class="project-links">${icons.join("")}</div>`
    : "";
}

/** The same links as rows of the menu a phone shows. */
export function projectRows(options: ResolvedOptions): string {
  return projectLinks(options)
    .map(
      ({ name, icon, href }) =>
        `<a href="${escapeHtml(href)}" rel="noreferrer">${escapeHtml(name)}${glyph(icon)}</a>`,
    )
    .join("");
}
