import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { relative, sep } from "node:path";

import { readVercel } from "./hosts.ts";
import { repositoryUrl, type Detected } from "./options.ts";

function git(cwd: string, ...args: string[]): string | undefined {
  try {
    return (
      execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim() || undefined
    );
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

/**
 * The date of the last commit that changed each file under `dir`, keyed by its
 * path inside `dir`. A shallow clone has lost the commits that would date most
 * files, so it dates none rather than give every file its last commit's date.
 */
export function commitDates(dir: string): Map<string, string> {
  const dates = new Map<string, string>();
  if (git(dir, "rev-parse", "--is-shallow-repository") !== "false")
    return dates;
  const log = git(
    dir,
    ...["-c", "core.quotePath=false", "log", "--format=@%cs"],
    ...["--name-only", "--relative", "--", "."],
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
