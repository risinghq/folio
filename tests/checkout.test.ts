import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { defaultBranch, fileHistory, readCheckout } from "../src/checkout.ts";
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

describe("fileHistory", () => {
  const ana = { name: "Ana", email: "ana@example.com" };
  const ben = { name: "Ben", email: "ben@example.com" };
  const commit = (date: string, author = ana, message = date) => {
    git("add", ".");
    execFileSync(
      "git",
      ["-c", "commit.gpgsign=false", "commit", "-q", "-m", message],
      {
        cwd: dir,
        stdio: "ignore",
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: author.name,
          GIT_AUTHOR_EMAIL: author.email,
          GIT_COMMITTER_NAME: "c",
          GIT_COMMITTER_EMAIL: "c@c",
          GIT_AUTHOR_DATE: `${date}T12:00:00Z`,
          GIT_COMMITTER_DATE: `${date}T12:00:00Z`,
        },
      },
    );
  };
  const history = () => Object.fromEntries(fileHistory(join(dir, "docs")));

  beforeEach(() => {
    git("init", "-q");
    write("docs/a.md", "one");
    write("docs/guide/b.md", "one\ntwo\nthree");
    write("src/x.ts", "");
    commit("2026-01-02");
  });

  it("dates each committed docs file by the last commit that changed it", () => {
    write("docs/a.md", "two");
    commit("2026-03-04");
    write("docs/new.md", "not committed");
    expect(history()).toEqual({
      "a.md": { updated: "2026-03-04", people: [ana] },
      "guide/b.md": { updated: "2026-01-02", people: [ana] },
    });
  });

  it("credits who committed most first, co-authors too, and no machine", () => {
    write("docs/a.md", "two");
    commit("2026-01-03", ben);
    write("docs/a.md", "three");
    commit(
      "2026-01-04",
      ben,
      [
        "Third\n",
        "Co-authored-by: Cy <cy@example.com>",
        "Co-authored-by: Tool <noreply@example.com>",
      ].join("\n"),
    );
    write("docs/a.md", "four");
    commit("2026-01-05", { name: "fix[bot]", email: "fix@example.com" });
    expect(history()["a.md"]?.people.map(({ name }) => name)).toEqual([
      "Ben",
      "Ana",
      "Cy",
    ]);
  });

  it("credits a person once, by the address that names their GitHub account", () => {
    const email = "7+ana@users.noreply.github.com";
    write("docs/a.md", "two");
    commit("2026-01-03", { name: "Ana Ruiz", email: ana.email });
    write("docs/a.md", "three");
    commit("2026-01-04", { name: "Ana Ruiz", email });
    expect(history()["a.md"]?.people).toEqual([{ name: "Ana Ruiz", email }]);
  });

  it("keeps a moved file's history", () => {
    git("mv", "docs/guide/b.md", "docs/b.md");
    commit("2026-02-02", ben);
    expect(history()["b.md"]).toEqual({
      updated: "2026-01-02",
      people: [ana],
    });
  });

  it("knows nothing in a shallow clone", () => {
    // Git reads this file to know where a shallow clone's history ends.
    const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dir });
    write(".git/shallow", head.toString());
    expect(history()).toEqual({});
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
