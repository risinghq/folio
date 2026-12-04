import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { JSDOM } from "jsdom";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { folio, type FolioOptions } from "../src/index.ts";

const root = mkdtempSync(join(tmpdir(), "folio-versions-"));
const out = join(root, "dist");
afterAll(() => rmSync(root, { recursive: true }));

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, stdio: "ignore" });

function write(files: Record<string, string>) {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), content);
  }
}

function commit(tag: string) {
  git("add", "-A");
  git(
    ...["-c", "user.name=Ada", "-c", "user.email=ada@example.com"],
    ...["-c", "commit.gpgsign=false", "commit", "-qm", tag],
  );
  git("-c", "tag.gpgsign=false", "tag", tag);
}

const read = (file: string) => readFileSync(join(out, file), "utf8");
const open = (file: string) => new JSDOM(read(file)).window.document;
const href = (page: Document, selector: string) =>
  page.querySelector(selector)?.getAttribute("href");

const buildManual = (versions: FolioOptions["versions"]) =>
  build({
    root,
    configFile: false,
    logLevel: "silent",
    build: { outDir: out, emptyOutDir: true },
    plugins: [
      folio({
        title: "Boxes",
        version: "2.0.0",
        url: "https://example.com",
        repository: "https://github.com/o/boxes",
        languages: ["en", "es"],
        islands: "islands.ts",
        versions,
      }),
    ],
  });

beforeAll(() => {
  git("init", "-q");
  write({
    "package.json": "{}",
    ".gitignore": "node_modules\ndist\n",
    "islands.ts": "export default {};",
    "docs/README.md":
      "# Boxes\n\n1. [Start](start.md)\n2. [Lids](lids.md)\n3. [Joints](joints.md)\n",
    "docs/joints.md": "# Joints\n",
    "docs/start.md":
      "# Start\n\nThe first way. See [lids](lids.md), [home](index.md), [code](../islands.ts) and [gone](gone.md).\n\n<!-- island old-demo -->\n\n![A box](box.svg)\n",
    "docs/lids.md": "# Lids\n\nLids close boxes.\n",
    "docs/box.svg":
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
  });
  commit("v1.9.0");
  rmSync(join(root, "docs/lids.md"));
  rmSync(join(root, "docs/box.svg"));
  write({
    "docs/README.md":
      "# Boxes\n\n1. [Start](start.md)\n2. [Hinges](hinges.md)\n",
    "docs/start.md": "# Start\n\nThe second way.\n",
    "docs/hinges.md": "---\naliases: joints\n---\n\n# Hinges\n",
    "docs/es/README.md": "# Cajas\n\n1. [Inicio](start.md)\n",
    "docs/es/start.md": "# Inicio\n\nLa segunda forma.\n",
  });
  commit("v2.0.0");
});

describe("a manual with an older version", () => {
  beforeAll(() => buildManual({ "1.x": "v1.9.0" }));

  it("serves each version's own text, links and images", () => {
    expect(read("docs/start.html")).toContain("The second way.");
    const old = open("docs/1.x/start.html");
    const links = [...old.querySelectorAll(".prose a")].map((link) =>
      link.getAttribute("href"),
    );
    expect(old.querySelector(".prose")?.textContent).toContain(
      "The first way.",
    );
    expect(links.slice(0, 3)).toEqual([
      "/docs/1.x/lids",
      "/docs/1.x",
      "https://github.com/o/boxes/blob/v1.9.0/islands.ts",
    ]);
    expect(old.querySelector(".prose img")?.getAttribute("src")).toBe(
      "/docs/1.x/box.svg",
    );
    expect(read("docs/1.x/box.svg")).toContain("<svg");
    expect(read("docs/1.x/start.md")).toContain("The first way.");
  });

  it("links a page to the same page in each version", () => {
    const menu = (file: string) =>
      [...open(file).querySelectorAll("#_versions a")].map((link) => [
        link.textContent,
        link.getAttribute("href"),
      ]);
    expect(menu("docs/start.html")).toEqual([
      ["2.0.0", "/docs/start"],
      ["1.x", "/docs/1.x/start"],
    ]);
    expect(menu("docs/1.x/lids.html")).toEqual([
      ["2.0.0Without this page", "/docs/lids"],
      ["1.x", "/docs/1.x/lids"],
    ]);
    // Hinges were joints in 1.x.
    expect(menu("docs/hinges.html")[1]).toEqual(["1.x", "/docs/1.x/joints"]);
    expect(menu("docs/1.x/joints.html")[0]).toEqual(["2.0.0", "/docs/hinges"]);
    // 1.x was never translated, so its English page is the same page.
    expect(menu("docs/es/start.html")[1]).toEqual(["1.x", "/docs/1.x/start"]);
  });

  it("says a version has no such page, and links the version that has it", () => {
    const page = open("docs/lids.html");
    expect(page.querySelector("h1")?.textContent).toBe("Lids");
    expect(href(page, ".prose .btn-primary")).toBe("/docs/1.x/lids");
    expect(page.querySelector("meta[name=robots]")?.outerHTML).toContain(
      "noindex",
    );
    expect(read("sitemap.xml")).not.toContain("lids");
    const index = page.querySelector("[data-search]")!;
    expect(read(index.getAttribute("data-search")!)).not.toContain("lids");
    expect(read("llms.txt")).not.toContain("lids");
  });

  it("sends readers and search engines of an old page to the latest", () => {
    const old = open("docs/1.x/start.html");
    expect(href(old, ".notice a")).toBe("/docs/start");
    expect(href(old, "link[rel=canonical]")).toBe(
      "https://example.com/docs/start",
    );
    expect(old.querySelector("[data-island], .doc-edit")).toBeNull();
    expect(href(open("docs/1.x/lids.html"), "link[rel=canonical]")).toBe(
      "https://example.com/docs/1.x/lids",
    );
    expect(open("docs/start.html").querySelector(".notice")).toBeNull();
    expect(read("sitemap.xml")).not.toContain("1.x");
  });
});

it("names the version it cannot build", async () => {
  await expect(buildManual({ "1.x": "v1.8.0" })).rejects.toThrow(
    "version 1.x: git has no tag or branch named v1.8.0",
  );
});
