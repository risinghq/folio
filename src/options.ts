import { posix } from "node:path";

import type { Text } from "./text.ts";
import type { ThemeOptions } from "./theme.ts";

/** One text for every language, or one by language tag. */
export type Words = string | Record<string, string>;

/** A link in the site header. */
export interface NavLink {
  text: Words;
  /**
   * An address, or a Markdown file relative to the docs folder. A file the
   * manual does not list becomes a page without the sidebar.
   */
  href: string;
}

/** What a page shows for one of the people who wrote it. */
export interface Author {
  name?: string;
  /** Where the name links. */
  url?: string;
  /** An image's address. */
  avatar?: string;
}

export interface FolioOptions {
  /** The project name: the header brand and the suffix of every page title. */
  title?: string;
  /** The version shown beside the brand. */
  version?: string;
  /**
   * An SVG file, relative to the Vite root. It replaces the accent square in
   * the header and on the social cards, and becomes the tab and home-screen
   * icons.
   */
  logo?: string;
  /** The site's accent colour, fonts and stylesheet. */
  theme?: ThemeOptions;
  /** The home page's meta description. */
  description?: string;
  /** The manual's folder, relative to the Vite root. It holds `README.md`. */
  docs?: string;
  /**
   * The languages the manual is written in, as BCP 47 tags such as `en` and
   * `pt-BR`. The first is the default. One is written in the docs folder itself.
   * Each other one is a folder inside it, named by its lowercase tag.
   */
  languages?: [string, ...string[]];
  /**
   * The interface's words by language, such as `{ fr: { search: "Rechercher" } }`.
   * English and Spanish are built in; a missing word shows in English.
   */
  text?: Record<string, Partial<Text>>;
  /**
   * Older versions of the manual and the git tag or branch each is read from,
   * such as `{ "1.x": "v1.9.0" }`. Each is served under `docs/<name>`.
   */
  versions?: Record<string, string>;
  /** The repository's web address. Adds its icon to the header, and "Edit this page". */
  repository?: string;
  /** The branch "Edit this page" opens. */
  branch?: string;
  /** The docs folder's path inside the repository. */
  docsPath?: string;
  /**
   * What a page shows for the people who wrote it, by GitHub login or by the
   * name they commit under: `{ ana: { name: "Ana Ruiz", url: "https://…" } }`.
   * `false` credits nobody.
   */
  authors?: Record<string, Author> | false;
  /** Whether a page shows when it last changed. On by default. */
  updated?: boolean;
  /**
   * The folder, relative to the Vite root, of the package the site documents.
   * Its `package.json` supplies the title, version, description and npm link.
   */
  package?: string;
  /** The npm package the header links to. `false` links none. */
  npm?: string | false;
  /**
   * A module, relative to the Vite root, whose default export maps an island
   * name to a loader: `{ "hover-tap": () => import("./demos/hover-tap") }`.
   */
  islands?: string;
  /** Extra header links, after "Manual". */
  nav?: NavLink[];
  /** A footer line, as HTML. */
  footer?: Words;
  /**
   * The site's public address, such as `https://example.com`. Enables the
   * canonical link, absolute Open Graph URLs, social cards and the sitemap.
   */
  url?: string;
  /**
   * The social card every page shares: a URL, or a path under the site's base.
   * Unset, folio draws one card per page. `false` shares none.
   */
  ogImage?: string | false;
}

/** The fields of the nearest `package.json` that supply defaults. */
export interface PackageInfo {
  name?: string;
  version?: string;
  description?: string;
  homepage?: string;
  repository?: string | { url?: string };
  private?: boolean;
  /** folio's options, for a site that has no Vite config of its own. */
  folio?: FolioOptions;
}

type Optional =
  | "repository"
  | "islands"
  | "version"
  | "url"
  | "ogImage"
  | "logo"
  | "package";

export type ResolvedOptions = Required<Omit<FolioOptions, Optional | "npm">> &
  Pick<FolioOptions, Optional> & {
    /** The npm package the header links to. */
    npm?: string;
  };

/** A `repository` field as a web address, from `o/r`, `github:o/r` or a git URL. */
export function repositoryUrl(
  field: PackageInfo["repository"],
): string | undefined {
  const raw = typeof field === "string" ? field : field?.url;
  if (!raw) return undefined;
  const shorthand = /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(raw);
  if (shorthand) return `https://github.com/${shorthand[1]}`;
  return raw
    .replace(/^git\+/, "")
    .replace(/^git:\/\//, "https://")
    .replace(/^ssh:\/\/git@/, "https://")
    .replace(/^git@([^:]+):/, "https://$1/")
    .replace(/\.git$/, "");
}

/**
 * A `homepage` field as the site's address. `npm init` points `homepage` at
 * the repository's README, which is not the site, so a GitHub address is none.
 */
export function siteUrl(homepage: string | undefined): string | undefined {
  if (!homepage) return undefined;
  const parsed = URL.parse(homepage);
  if (!parsed || parsed.hostname === "github.com") return undefined;
  return homepage;
}

function defined(options: FolioOptions = {}): FolioOptions {
  return Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined),
  );
}

/** What folio read from the checkout. */
export interface Detected {
  /** The site's public address, from its host's build. */
  url?: string;
  /** The repository's default branch. */
  branch?: string;
  /** The repository's web address, from its `origin` remote or CI. */
  repository?: string;
  /** The docs folder's path inside the repository; `""` at its root. */
  docsPath?: string;
}

/** A docs file on the repository host: to read, to edit, its commits or its bytes. */
export function repositoryFileUrl(
  options: Pick<ResolvedOptions, "repository" | "branch" | "docsPath">,
  view: "blob" | "edit" | "commits" | "raw",
  file: string,
): string | undefined {
  if (!options.repository) return undefined;
  const path = posix.join(options.docsPath, file);
  return `${options.repository}/${view}/${options.branch}/${path}`;
}

/** A published package's npm name; a private or unnamed one has none. */
function npmName(pkg: PackageInfo): string | undefined {
  return pkg.private || !pkg.name ? undefined : pkg.name;
}

/**
 * Fills each option the caller left out from `package.json`'s `folio` field,
 * then from its package fields and the checkout, then from folio's defaults.
 */
export function resolveOptions(
  options: FolioOptions,
  pkg: PackageInfo = {},
  detected: Detected = {},
): ResolvedOptions {
  const { npm, ...given } = { ...defined(pkg.folio), ...defined(options) };
  return {
    title: pkg.name?.replace(/^@[^/]+\//, "") ?? "Docs",
    version: pkg.version,
    description: pkg.description ?? "",
    repository: repositoryUrl(pkg.repository) ?? detected.repository,
    url: siteUrl(pkg.homepage) ?? detected.url,
    docs: "docs",
    languages: ["en"],
    text: {},
    versions: {},
    branch: detected.branch ?? "master",
    docsPath: detected.docsPath ?? "docs",
    authors: {},
    updated: true,
    theme: {},
    nav: [],
    footer: "",
    ...given,
    npm: npm === false ? undefined : (npm ?? npmName(pkg)),
  };
}
