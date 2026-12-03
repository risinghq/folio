import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import { join, relative, sep } from "node:path";

import { readVercel } from "./hosts.ts";
import { repositoryUrl, type Detected } from "./options.ts";

function git(cwd: string, ...args: string[]): string | undefined {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * actions/checkout leaves no `origin/HEAD`, but the event that started the
 * workflow names the repository's default branch.
 */
function actionsDefaultBranch(): string | undefined {
  const path = process.env.GITHUB_EVENT_PATH;
  if (!path) return undefined;
  try {
    const event = JSON.parse(readFileSync(path, "utf8")) as {
      repository?: { default_branch?: unknown };
    };
    const branch = event.repository?.default_branch;
    return typeof branch === "string" && branch ? branch : undefined;
  } catch {
    return undefined;
  }
}

function actionsRepository(): string | undefined {
  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repo } = process.env;
  return server && repo ? `${server}/${repo}` : undefined;
}

/** The default branch of the repository that holds `dir`, when git or CI names it. */
export function defaultBranch(dir: string): string | undefined {
  return (
    git(dir, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")?.replace(
      /^origin\//,
      "",
    ) ?? actionsDefaultBranch()
  );
}

function isShallow(dir: string): boolean {
  return git(dir, "rev-parse", "--is-shallow-repository") !== "false";
}

/**
 * The commit a tag or branch names. CI clones often lack the tags and the other
 * branches, so a missing one is fetched.
 */
export function findCommit(dir: string, ref: string): string | undefined {
  const commit = (name: string) =>
    git(dir, "rev-parse", "--verify", "--quiet", `${name}^{commit}`);
  const local = commit(ref) ?? commit(`origin/${ref}`);
  if (local) return local;
  // `--depth` on a full clone would cut its history short.
  const depth = isShallow(dir) ? ["--depth=1"] : [];
  const fetched = git(dir, "fetch", ...depth, "origin", ref);
  return fetched === undefined ? undefined : commit("FETCH_HEAD");
}

/**
 * Writes the folder `path` as it was at `commit` inside `cache`, and returns
 * where. A folder's tree id names its exact content, so a copy stays valid.
 */
export function extractFolder(
  dir: string,
  commit: string,
  path: string,
  cache: string,
): string | undefined {
  const top = git(dir, "rev-parse", "--show-toplevel");
  const tree = git(
    dir,
    "rev-parse",
    "--verify",
    "--quiet",
    `${commit}:${path}`,
  );
  if (!top || !tree) return undefined;
  const target = join(cache, tree);
  if (existsSync(target)) return target;
  mkdirSync(cache, { recursive: true });
  const partial = mkdtempSync(`${target}-`);
  try {
    // A separate index leaves the checkout's own untouched.
    const env = { ...process.env, GIT_INDEX_FILE: join(partial, "index") };
    const files = join(partial, "files");
    const run = (...args: string[]) =>
      execFileSync("git", args, { cwd: top, env, stdio: "pipe" });
    run("read-tree", tree);
    run("checkout-index", "--all", `--prefix=${files}/`);
    renameSync(files, target);
  } finally {
    rmSync(partial, { recursive: true });
  }
  return target;
}

/**
 * The date of the last commit up to `ref` that changed each file under `dir`,
 * keyed by its path inside `dir`. A shallow clone has lost the commits that
 * would date most files, so it dates none rather than give every file its last
 * commit's date.
 */
export function commitDates(dir: string, ref = "HEAD"): Map<string, string> {
  const dates = new Map<string, string>();
  if (isShallow(dir)) return dates;
  const log = git(
    dir,
    ...["-c", "core.quotePath=false", "log", "--format=@%cs"],
    ...["--name-only", "--relative", ref, "--", "."],
  );
  let date = "";
  for (const line of log?.split("\n") ?? []) {
    if (line.startsWith("@")) date = line.slice(1);
    else if (line && !dates.has(line)) dates.set(line, date);
  }
  return dates;
}

/** What the git checkout that holds the docs folder says about it. */
export function readCheckout(docs: string): Detected {
  const top = git(docs, "rev-parse", "--show-toplevel");
  const path = top
    ? relative(realpathSync(top), realpathSync(docs)).split(sep).join("/")
    : undefined;
  const vercel = readVercel();
  return {
    url: vercel.url,
    branch: defaultBranch(docs) ?? vercel.branch,
    repository:
      repositoryUrl(git(docs, "remote", "get-url", "origin")) ??
      actionsRepository() ??
      vercel.repository,
    docsPath: path,
  };
}
