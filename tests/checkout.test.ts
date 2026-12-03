import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { commitDates, defaultBranch, readCheckout } from "../src/checkout.ts";
import { repositoryFileUrl, resolveOptions } from "../src/options.ts";
import { siteOptions } from "../src/plugin.ts";

let dir: string;
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: dir, stdio: "ignore" });
const write = (file: string, content: string) => {
  mkdirSync(join(dir, file, ".."), { recursive: true });
  writeFileSync(join(dir, file), content);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "folio-checkout-"));
  // No CI context unless a test sets one.
  vi.stubEnv("GITHUB_EVENT_PATH", "");
  vi.stubEnv("GITHUB_REPOSITORY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe("defaultBranch", () => {
  it("reads the branch origin/HEAD points at", () => {
    git("init", "-q");
    git(
      "symbolic-ref",
      "refs/remotes/origin/HEAD",
      "refs/remotes/origin/trunk",
    );
    expect(defaultBranch(dir)).toBe("trunk");
  });

  it("reads the default branch from a GitHub Actions event", () => {
    const event = join(dir, "event.json");
    writeFileSync(
      event,
      JSON.stringify({ repository: { default_branch: "main" } }),
    );
    vi.stubEnv("GITHUB_EVENT_PATH", event);
    expect(defaultBranch(dir)).toBe("main");
  });

  it("is unknown outside a repository and outside CI", () => {
    expect(defaultBranch(dir)).toBeUndefined();
  });
});

describe("the branch Edit this page opens", () => {
  it("is the detected branch, unless the option names one", () => {
    expect(resolveOptions({}, {}, { branch: "trunk" }).branch).toBe("trunk");
    expect(
      resolveOptions({ branch: "docs" }, {}, { branch: "trunk" }).branch,
    ).toBe("docs");
    expect(resolveOptions({}, {}).branch).toBe("master");
  });
});

describe("readCheckout", () => {
  it("finds a nested docs folder's path and the origin's web address", () => {
    git("init", "-q");
    git("remote", "add", "origin", "git@github.com:o/mono.git");
    write("packages/thing/docs/README.md", "");
    expect(readCheckout(join(dir, "packages/thing/docs"))).toMatchObject({
      repository: "https://github.com/o/mono",
      docsPath: "packages/thing/docs",
    });
  });

  it("names the repository a GitHub Actions run checked out", () => {
    vi.stubEnv("GITHUB_SERVER_URL", "https://github.com");
    vi.stubEnv("GITHUB_REPOSITORY", "o/r");
    expect(readCheckout(dir).repository).toBe("https://github.com/o/r");
  });

  it("reads the address, repository and branch from a Vercel build", () => {
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "docs.example.com");
    vi.stubEnv("VERCEL_GIT_PROVIDER", "github");
    vi.stubEnv("VERCEL_GIT_REPO_OWNER", "o");
    vi.stubEnv("VERCEL_GIT_REPO_SLUG", "r");
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "main");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(readCheckout(dir)).toEqual({
      url: "https://docs.example.com",
      repository: "https://github.com/o/r",
      branch: "main",
    });

    // A preview builds a pull request's branch, which Edit links must not open.
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(readCheckout(dir).branch).toBeUndefined();
  });

  it("knows nothing outside a repository", () => {
    expect(readCheckout(dir)).toEqual({});
  });
});

describe("commitDates", () => {
  const commitOn = (date: string, ...files: string[]) => {
    for (const file of files) write(file, `${date} ${file}`);
    git("add", ".");
    execFileSync(
      "git",
      ["-c", "commit.gpgsign=false", "commit", "-q", "-m", date],
      {
        cwd: dir,
        stdio: "ignore",
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: "a",
          GIT_AUTHOR_EMAIL: "a@a",
          GIT_COMMITTER_NAME: "a",
          GIT_COMMITTER_EMAIL: "a@a",
          GIT_AUTHOR_DATE: `${date}T12:00:00Z`,
          GIT_COMMITTER_DATE: `${date}T12:00:00Z`,
        },
      },
    );
  };

  beforeEach(() => {
    git("init", "-q");
    commitOn("2026-01-02", "docs/a.md", "docs/guide/b.md", "src/x.ts");
    commitOn("2026-03-04", "docs/a.md", "src/x.ts");
    write("docs/new.md", "not committed");
  });

  it("dates each committed docs file by the last commit that changed it", () => {
    expect(Object.fromEntries(commitDates(join(dir, "docs")))).toEqual({
      "a.md": "2026-03-04",
      "guide/b.md": "2026-01-02",
    });
  });

  it("dates nothing in a shallow clone", () => {
    // Git reads this file to know where a shallow clone's history ends.
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir });
    write(".git/shallow", head.toString());
    expect(commitDates(join(dir, "docs")).size).toBe(0);
  });
});

describe("an Edit this page link", () => {
  const options = { repository: "https://github.com/o/r", branch: "main" };

  it("opens the page under the docs folder's path", () => {
    expect(
      repositoryFileUrl(
        { ...options, docsPath: "packages/thing/docs" },
        "edit",
        "start.md",
      ),
    ).toBe("https://github.com/o/r/edit/main/packages/thing/docs/start.md");
  });

  it("opens the page at the repository root when the docs live there", () => {
    expect(
      repositoryFileUrl({ ...options, docsPath: "" }, "edit", "start.md"),
    ).toBe("https://github.com/o/r/edit/main/start.md");
  });
});

describe("a docs site in a monorepo", () => {
  beforeEach(() => {
    git("init", "-q");
    git("remote", "add", "origin", "https://github.com/o/mono.git");
    write(
      "packages/thing/package.json",
      JSON.stringify({ name: "@o/thing", version: "2.0.0" }),
    );
    write(
      "site/package.json",
      JSON.stringify({
        name: "thing-site",
        private: true,
        folio: { docs: "../docs", package: "../packages/thing" },
      }),
    );
    write("docs/README.md", "");
  });

  it("describes the package its folio field names", () => {
    expect(siteOptions({}, join(dir, "site"))).toMatchObject({
      title: "thing",
      version: "2.0.0",
      npm: "@o/thing",
      repository: "https://github.com/o/mono",
      docsPath: "docs",
    });
  });

  it("describes its own private package with no npm link otherwise", () => {
    const options = siteOptions({ package: "." }, join(dir, "site"));
    expect(options.title).toBe("thing-site");
    expect(options.npm).toBeUndefined();
  });
});

describe("the npm link", () => {
  it("names a public package, or the option's, or none when false", () => {
    expect(resolveOptions({}, { name: "@o/thing" }).npm).toBe("@o/thing");
    expect(
      resolveOptions({}, { name: "x", private: true }).npm,
    ).toBeUndefined();
    expect(resolveOptions({ npm: "other" }, { name: "x" }).npm).toBe("other");
    expect(resolveOptions({ npm: false }, { name: "x" }).npm).toBeUndefined();
  });
});
