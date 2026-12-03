import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import type { Detected } from "./options.ts";

const immutable = "public, max-age=31536000, immutable";

/**
 * Cloudflare and Netlify read `_headers`. Hashed assets never change, so a
 * browser keeps them instead of revalidating each one on every page.
 */
export function cacheHeaders(base: string, assetsDir: string): string {
  return `${base}${assetsDir}/*\n  Cache-Control: ${immutable}\n`;
}

/** What the environment of a Vercel build says about the project. */
export function readVercel(env = process.env): Detected {
  const { VERCEL_GIT_REPO_OWNER: owner, VERCEL_GIT_REPO_SLUG: name } = env;
  const host = env.VERCEL_PROJECT_PRODUCTION_URL;
  const github = env.VERCEL_GIT_PROVIDER === "github" && owner && name;
  return {
    url: host ? `https://${host}` : undefined,
    repository: github ? `https://github.com/${owner}/${name}` : undefined,
    branch:
      env.VERCEL_ENV === "production" ? env.VERCEL_GIT_COMMIT_REF : undefined,
  };
}

/** Patterns that match `paths`, each short enough for Vercel's limit of 4096 characters. */
function patterns(base: string, paths: string[]): string[] {
  const lists: string[][] = [];
  let length = Infinity;
  for (const path of paths) {
    const name = path.replaceAll(".", "\\.");
    length += name.length + 1;
    if (length > 3500) {
      lists.push([]);
      length = name.length;
    }
    lists.at(-1)?.push(name);
  }
  return lists.map((names) => `^${base}(${names.join("|")})/?$`);
}

/** The routes of Vercel's Build Output API for a site of these built files. */
export function vercelRoutes(base: string, assetsDir: string, files: string[]) {
  const built = new Set(files);
  // Each page is built as both `docs/x.html` and `docs/x/index.html`.
  const paths = files
    .filter((file) => file.endsWith("/index.html"))
    .map((file) => file.slice(0, -"/index.html".length))
    .filter((path) => built.has(`${path}.html`));
  const pages = patterns(base, paths);
  const forAgents = patterns(
    base,
    paths.filter((path) => built.has(`${path}.md`)),
  );
  const home = built.has("index.md") ? [`^${base}$`] : [];
  const vary = [...forAgents, ...home].map((src) => ({
    src,
    headers: { vary: "Accept" },
    continue: true,
  }));
  // A route cannot weigh `q` values as prefersMarkdown does. Agents that want
  // Markdown name it first.
  const has = [
    { type: "header", key: "accept", value: { re: "^text/markdown.*" } },
  ];
  return [
    {
      src: `^${base}${assetsDir}/.+$`,
      headers: { "cache-control": immutable },
      continue: true,
    },
    ...vary,
    ...forAgents.map((src) => ({ src, has, dest: `${base}$1.md` })),
    ...home.map((src) => ({ src, has, dest: `${base}index.md` })),
    ...pages.map((src) => ({ src, dest: `${base}$1.html` })),
    { handle: "filesystem" },
    {
      src: "^/.*$",
      status: 404,
      dest: `${base}404.html`,
      headers: { "cache-control": "no-store" },
    },
  ];
}

/** Writes the site built in `outDir` where Vercel deploys from, under `root`. */
export function writeVercelOutput(
  root: string,
  outDir: string,
  base: string,
  routes: ReturnType<typeof vercelRoutes>,
): void {
  const output = join(root, ".vercel/output");
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  cpSync(outDir, join(output, "static", base), {
    recursive: true,
    filter: (file) => !["_headers", ".nojekyll"].includes(basename(file)),
  });
  writeFileSync(
    join(output, "config.json"),
    JSON.stringify({ version: 3, routes }, null, 2),
  );
}
