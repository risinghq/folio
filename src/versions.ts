import { existsSync } from "node:fs";
import { join } from "node:path";

import { commitDates, extractFolder, findCommit } from "./checkout.ts";
import type { VersionLink } from "./layout.ts";
import type { ResolvedOptions } from "./options.ts";
import { loadSites, type Site } from "./site.ts";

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

export async function loadCurrent(
  root: string,
  options: ResolvedOptions,
  base: string,
): Promise<Edition> {
  const dir = join(root, options.docs);
  const sites = await loadSites(
    { dir, folder: "", updated: commitDates(dir) },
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
  const [main, ...others] = current.languages;
  const options: ResolvedOptions = {
    ...current,
    version: name,
    branch: ref,
    docs: label,
    versions: {},
    languages: [
      main,
      ...others.filter((code) =>
        existsSync(join(dir, code.toLowerCase(), "README.md")),
      ),
    ],
  };
  const folder = `${name}/`;
  const updated = commitDates(docs, commit);
  const sites = await loadSites({ dir, folder, updated }, options, base);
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

/** Where a page, or the home page with no slug, is in each version. */
export function versionsOf(
  editions: Edition[],
  edition: Edition,
  site: Site,
  slug?: string,
): VersionLink[] {
  return editions.map((other) => {
    const sameLanguage = other.sites.find(
      ({ language }) => language.code === site.language.code,
    );
    const { routes, rendered } = sameLanguage ?? other.sites[0];
    const found = slug === undefined || rendered.has(slug);
    return {
      name: other.options.version,
      url: found && slug !== undefined ? routes.page(slug) : routes.home,
      current: other === edition,
      same: found && sameLanguage !== undefined,
    };
  });
}
