import { githubAddress, type Person } from "./checkout.ts";
import type { Author, ResolvedOptions } from "./options.ts";
import { escapeHtml } from "./strings.ts";
import type { Language } from "./text.ts";

/** A person a page credits. */
export type Credit = Author & { name: string };

/** More names than this end in a count. */
const shownNames = 5;

const githubLogin = /^[a-z\d]+(?:-[a-z\d]+)*$/i;

function onGitHub(login: string, id?: string): Author {
  return {
    url: `https://github.com/${login}`,
    avatar: id
      ? `https://avatars.githubusercontent.com/u/${id}?s=64`
      : `https://github.com/${login}.png?size=64`,
  };
}

/**
 * The people a page credits: those its frontmatter names, or else those who
 * committed to its file.
 */
export function creditsOf(
  named: string[] | false,
  people: Person[],
  { authors, repository }: Pick<ResolvedOptions, "authors" | "repository">,
): Credit[] {
  if (authors === false || named === false) return [];
  const committers = people.map(({ name, email }) => {
    const [, id, login] = githubAddress.exec(email) ?? [];
    const account = login ? onGitHub(login, id) : {};
    const given = authors[login ?? name] ?? authors[name];
    return { keys: [name, login], credit: { name, ...account, ...given } };
  });
  if (named.length === 0) return committers.map(({ credit }) => credit);
  const hosted = repository?.startsWith("https://github.com/");
  return named.map((key) => {
    const known = committers.find(({ keys }) => keys.includes(key));
    if (known) return known.credit;
    const account = hosted && githubLogin.test(key) ? onGitHub(key) : {};
    return { name: key, ...account, ...authors[key] };
  });
}

function avatar({ name, avatar: src }: Credit): string {
  return src
    ? `<img src="${escapeHtml(src)}" alt="" width="32" height="32" loading="lazy">`
    : `<span>${escapeHtml([...name][0]?.toUpperCase() ?? "")}</span>`;
}

function link(html: string, url: string | undefined): string {
  return url
    ? `<a href="${escapeHtml(url)}" rel="noreferrer">${html}</a>`
    : `<span>${html}</span>`;
}

function dateLine(date: string, { code, text }: Language): string {
  const shown = new Intl.DateTimeFormat(code, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  return `<p class="byline-date">${escapeHtml(text.updated)} <time datetime="${date}">${shown}</time></p>`;
}

/** Who wrote the page and when it last changed. `commits` lists everyone. */
export function byline(
  credits: Credit[],
  updated: string | undefined,
  commits: string | undefined,
  language: Language,
): string {
  if (credits.length === 0 && !updated) return "";
  const shown = credits.slice(0, shownNames);
  const items = shown.map(({ name, url }) => link(escapeHtml(name), url));
  const hidden = credits.length - shown.length;
  if (hidden > 0) {
    const more = language.text.moreAuthors.replace("{count}", `${hidden}`);
    items.push(link(escapeHtml(more), commits));
  }
  const names = new Intl.ListFormat(language.code).format(items);
  const faces = `<div class="byline-faces" aria-hidden="true">${shown.map(avatar).join("")}</div>`;
  const people = items.length ? `<p class="byline-names">${names}</p>` : "";
  const date = updated ? dateLine(updated, language) : "";
  return `<div class="byline">${items.length ? faces : ""}<div>${people}${date}</div></div>`;
}
