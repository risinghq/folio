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
      maxBuffer: Infinity,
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

export interface Person {
  name: string;
  email: string;
}

/** What git knows about a file. */
export interface FileHistory {
  /** The date, `YYYY-MM-DD`, of the last commit that changed it. */
  updated: string;
  /** Who wrote it, the one with the most commits first. */
  people: Person[];
}

/** The address GitHub gives an account. It holds the login, and often the id. */
export const githubAddress =
  /^(?:(\d+)\+)?([a-z\d-]+)@users\.noreply\.github\.com$/i;

/** Bots, and the tools that add themselves as co-authors. */
const isMachine = ({ name, email }: Person) =>
  name.endsWith("[bot]") || /^no-?reply@/i.test(email);

/**
 * Finds the one record of a person who commits under several names or
 * addresses. It keeps the address that names their GitHub account.
 */
function peopleIndex() {
  const known = new Map<string, Person>();
  return (person: Person): Person => {
    const { name, email } = person;
    const found = known.get(email) ?? known.get(name) ?? { ...person };
    if (githubAddress.test(email)) found.email = email;
    known.set(email, found).set(name, found);
    return found;
  };
}

/** The author and co-authors in a commit's line of `fileHistory`'s log. */
function writers([name = "", email = "", ...trailers]: string[]): Person[] {
  const others = trailers.flatMap((trailer) => {
    const [, other, address] = /^(.+?)\s*<(.+)>$/.exec(trailer) ?? [];
    return other && address ? [{ name: other, email: address }] : [];
  });
  return [{ name, email }, ...others].filter((person) => !isMachine(person));
}

/**
 * The history up to `ref` of each file under `dir`, or of the one at `only`,
 * keyed by its path inside `dir`. A renamed file keeps its history. A shallow
 * clone has lost most commits, so it gives none rather than credit every file to
 * the last one.
 */
export function fileHistory(
  dir: string,
  ref = "HEAD",
  only = ".",
): Map<string, FileHistory> {
  if (isShallow(dir)) return new Map();
  const trailers = "%(trailers:key=Co-authored-by,valueonly,separator=%x1f)";
  const log = git(
    dir,
    ...["-c", "core.quotePath=false", "log", "--name-status", "--find-renames"],
    ...[`--format=%x00%cs%x1f%aN%x1f%aE%x1f${trailers}`, "--relative"],
    ...[ref, "--", only],
  );
  const identify = peopleIndex();
  const files = new Map<
    string,
    { updated: string; commits: Map<Person, number> }
  >();
  const renamed = new Map<string, string>();
  let date = "";
  let people: Person[] = [];
  for (const line of log?.split("\n") ?? []) {
    if (line.startsWith("\0")) {
      const [day = "", ...rest] = line.slice(1).split("\x1f");
      date = day;
      people = [...new Set(writers(rest).map(identify))];
      continue;
    }
    const [status = "", from, to = from] = line.split("\t");
    if (!from || !to) continue;
    const path = renamed.get(to) ?? to;
    if (from !== to) renamed.set(from, path);
    if (status === "R100") continue;
    const file = files.get(path) ?? { updated: date, commits: new Map() };
    files.set(path, file);
    for (const person of people) {
      const count = file.commits.get(person) ?? 0;
      // Commits come newest first, so the last entry is the first writer's.
      file.commits.delete(person);
      file.commits.set(person, count + 1);
    }
  }
  return new Map(
    [...files].map(([path, { updated, commits }]) => {
      const ranked = [...commits].toReversed().toSorted((a, b) => b[1] - a[1]);
      return [path, { updated, people: ranked.map(([person]) => person) }];
    }),
  );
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
