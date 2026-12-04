import { existsSync } from "node:fs";
import { join } from "node:path";

import { addressName } from "./aliases.ts";
import { extractFolder, fileHistory, findCommit } from "./checkout.ts";
import type { HeaderLink, VersionLink } from "./layout.ts";
import type { ResolvedOptions } from "./options.ts";
import {
  hasFolder,
  loadSites,
  navPage,
  rootLanguage,
  type Site,
} from "./site.ts";

/** The manual of one version, in each of its languages. */
export interface Edition {
  /** Its folder under `docs/`, such as `1.x/`; `""` for the current manual. */
  folder: string;
  /** The site's options, with the version and the git ref this manual is from. */
  options: ResolvedOptions;
  /** The docs folder it was read from. */
  dir: string;
  sites: [Site, ...Site[]];
}

/** The current manual, then each older version. */
export type Editions = [Edition, ...Edition[]];

export async function loadCurrent(
  root: string,
  options: ResolvedOptions,
  base: string,
): Promise<Edition> {
  const dir = join(root, options.docs);
  const sites = await loadSites(
    { dir, folder: "", history: fileHistory(dir) },
    options,
    base,
  );
  return { folder: "", options, dir, sites };
}

async function loadVersion(
  root: string,
  current: ResolvedOptions,
  base: string,
  cache: string,
  name: string,
  ref: string,
): Promise<Edition> {
  const docs = join(root, current.docs);
  if (!/^v?\d+(?:\.(?:\d+|x))*$/.test(name))
    throw new Error(
      `folio: the version ${name} must be a number such as 1.x or 2.4`,
    );
  const commit = findCommit(docs, ref);
  if (!commit)
    throw new Error(
      `folio: version ${name}: git has no tag or branch named ${ref}`,
    );
  const dir = extractFolder(docs, commit, current.docsPath, cache);
  const label = `${ref}:${current.docsPath}`;
  if (!dir || !existsSync(join(dir, "README.md")))
    throw new Error(`folio: version ${name}: ${label} has no README.md`);
  const main = rootLanguage(docs, current);
  const [first = main, ...others] = current.languages.filter(
    (code) => code === main || hasFolder(dir, code),
  );
  const options: ResolvedOptions = {
    ...current,
    version: name,
    branch: ref,
    docs: label,
    versions: {},
    languages: [first, ...others],
  };
  const folder = `${name}/`;
  const history = fileHistory(docs, commit);
  const sites = await loadSites({ dir, folder, history }, options, base);
  return { folder, options, dir, sites };
}

/** The older versions of the manual, the newest first. */
export function loadVersions(
  root: string,
  options: ResolvedOptions,
  base: string,
  cache: string,
): Promise<Edition[]> {
  // An object lists keys such as `2` before `1.x`, whatever order they were written in.
  const { compare } = new Intl.Collator("en", { numeric: true });
  return Promise.all(
    Object.entries(options.versions)
      .sort(([a], [b]) => compare(b.replace(/^v/, ""), a.replace(/^v/, "")))
      .map(([name, ref]) => loadVersion(root, options, base, cache, name, ref)),
  );
}

function inLanguage({ sites }: Edition, code: string): Site | undefined {
  return sites.find(({ language }) => language.code === code);
}

/** The page a site has at a slug, in its own language or another one. */
export function pageAt(site: Site, slug: string) {
  return site.rendered.get(slug) ?? site.borrowed.get(slug)?.page;
}

/**
 * The slug in `to` of a page of `from`. A page that one of them has under a
 * former name is the same page.
 */
function counterpart(from: Site, to: Site, slug: string): string | undefined {
  const at = (name: string) => `${to.folder}${name.slice(from.folder.length)}`;
  const same = at(slug);
  if (pageAt(to, same)) return same;
  const renamed = to.aliases.get(addressName(same));
  if (renamed) return renamed;
  for (const [old, page] of from.aliases) {
    if (page !== slug) continue;
    const former = [at(old), `${at(old)}/index`].find((s) => pageAt(to, s));
    if (former) return former;
  }
  return undefined;
}

/** Where a page, or the home page with no slug, is in each version. */
export function versionsOf(
  editions: Edition[],
  edition: Edition,
  site: Site,
  slug?: string,
): VersionLink[] {
  return editions.map((other) => {
    const target = inLanguage(other, site.language.code) ?? other.sites[0];
    const { routes, folder } = target;
    const found = slug && counterpart(site, target, slug);
    const place =
      found ?? (slug && `${folder}${slug.slice(site.folder.length)}`);
    return {
      name: other.options.version,
      url: place ? routes.page(place) : routes.home,
      home: routes.home,
      current: other === edition,
      has: !slug || found !== undefined,
    };
  });
}

/**
 * The pages other versions have and this one lacks, as the slug each would
 * have in `site` and its title in the newest version that has it.
 */
export function absentFrom(editions: Edition[], site: Site) {
  const absent = new Map<string, string>();
  for (const edition of editions) {
    const other = inLanguage(edition, site.language.code) ?? edition.sites[0];
    for (const from of [...other.rendered.keys(), ...other.borrowed.keys()]) {
      const slug = `${site.folder}${from.slice(other.folder.length)}`;
      if (absent.has(slug) || counterpart(other, site, from)) continue;
      absent.set(slug, pageAt(other, from)?.title ?? slug);
    }
  }
  return absent;
}

/**
 * The header's links. A Markdown file opens its page in this version, or else
 * in the latest one.
 */
export function navOf(
  [latest]: Editions,
  site: Site,
  { nav }: ResolvedOptions,
  slug?: string,
): HeaderLink[] {
  const newest = inLanguage(latest, site.language.code) ?? latest.sites[0];
  return nav.map(({ text, href }) => {
    const own = navPage(site, href);
    if (own)
      return { text, href: site.routes.page(own), current: own === slug };
    const newer = navPage(newest, href);
    return { text, href: newer ? newest.routes.page(newer) : href };
  });
}

/**
 * The address search engines show for a page: the latest version's, when it
 * has the page in the language the page is written in.
 */
export function canonicalOf(
  [latest]: Editions,
  edition: Edition,
  site: Site,
  slug?: string,
): string {
  const borrowed = slug ? site.borrowed.get(slug) : undefined;
  const { code } = borrowed?.language ?? site.language;
  const newest = inLanguage(latest, code);
  if (!slug) return (newest ?? site).routes.home;
  const current = newest && counterpart(site, newest, slug);
  if (current && newest.rendered.has(current))
    return newest.routes.page(current);
  const origin = borrowed ? (inLanguage(edition, code) ?? site) : site;
  return origin.routes.page(borrowed?.origin ?? slug);
}
