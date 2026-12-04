import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { folio } from "../src/index.ts";

const root = fileURLToPath(new URL("fixture", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "folio-sections-"));

const files = {
  "README.md":
    "# Manual\n\n- [Start](start.md)\n- [Workers](workers/README.md)\n",
  "start.md":
    "---\naliases: begin, workers/first\n---\n\n# Start\n\nGo to [limits](workers/limits/cpu.md).\n\n```md\n<!-- pages -->\n```\n\n<!-- pages -->\n",
  "shared/plan.md":
    "---\ntitle: Plan\n---\n\nSee the [CPU limit](../workers/limits/cpu.md).\n\n<!-- include more.md -->\n",
  "shared/more.md": "![A dot](dot.svg)\n",
  "shared/dot.svg":
    '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>',
  "workers/README.md":
    "# Workers\n\n- [About](index.md)\n- [Limits](limits/index.md) `new`\n  - [CPU](limits/cpu.md)\n- [Status](https://example.com/status)\n",
  "workers/index.md":
    "# About\n\nText.\n\n1. Pick a plan\n\n   <!-- include ../shared/plan.md -->\n",
  "workers/limits/index.md":
    "# Limits\n\nSee [CPU](cpu.md).\n\n<!-- pages -->\n",
  "workers/limits/cpu.md": "# CPU\n\nBack to [limits](index.md).\n",
};

beforeAll(async () => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    build: { outDir: join(dir, "out"), emptyOutDir: true },
    plugins: [folio({ title: "Sections", docs: relative(root, dir) })],
  });
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const open = (file: string) =>
  new JSDOM(readFileSync(join(dir, "out/docs", file), "utf8")).window.document;
const links = (document: Document, selector: string) =>
  [...document.querySelectorAll(selector)].map((link) => [
    link.textContent,
    link.getAttribute("href"),
  ]);

describe("a manual in sections", () => {
  it("shows a page the sidebar of its own section", () => {
    const start = open("start.html");
    expect(links(start, ".sidebar li a")).toEqual([
      ["01Start", "/docs/start"],
      ["Workers", "/docs/workers"],
    ]);

    const cpu = open("workers/limits/cpu.html");
    expect(links(cpu, ".sidebar li a")).toEqual([
      ["About", "/docs/workers"],
      ["Overview", "/docs/workers/limits"],
      ["CPU", "/docs/workers/limits/cpu"],
      ["Status", "https://example.com/status"],
    ]);
    expect(links(cpu, ".section-menu a")).toEqual([
      ["Manual", "/docs/start"],
      ["Workers", "/docs/workers"],
    ]);
  });

  it("opens the current page's branch and names it above the title", () => {
    const cpu = open("workers/limits/cpu.html");
    expect(cpu.querySelector(".sidebar details")?.hasAttribute("open")).toBe(
      true,
    );
    expect(links(cpu, ".crumb a")).toEqual([
      ["Workers", "/docs/workers"],
      ["Limits", "/docs/workers/limits"],
    ]);
    expect(
      open("workers.html").querySelector(".sidebar details[open]"),
    ).toBeNull();
  });

  it("serves a folder's index.md at the folder, and links to it there", () => {
    expect(links(open("workers/limits.html"), ".prose p a")).toEqual([
      ["CPU", "/docs/workers/limits/cpu"],
    ]);
    expect(links(open("workers/limits/cpu.html"), ".prose p a")).toEqual([
      ["limits", "/docs/workers/limits"],
    ]);
  });

  it("puts a shared file in a page, with the file's own links and images", () => {
    const step = open("workers.html").querySelector(".prose li")!;
    expect(step.querySelector("a")?.getAttribute("href")).toBe(
      "/docs/workers/limits/cpu",
    );
    expect(step.querySelector("img")?.getAttribute("src")).toBe(
      "/docs/shared/dot.svg",
    );
    expect(step.textContent).not.toContain("title:");
  });

  it("lists the pages under a page, or beside it when it has none", () => {
    const cards = (file: string) =>
      [...open(file).querySelectorAll(".cards a")].map((link) =>
        link.getAttribute("href"),
      );
    expect(cards("workers/limits.html")).toEqual(["/docs/workers/limits/cpu"]);
    expect(cards("start.html")).toEqual(["/docs/workers"]);
    expect(open("start.html").querySelector("pre")?.textContent).toContain(
      "<!-- pages -->",
    );
    expect(
      open("workers/limits.html").querySelector(".cards")?.textContent,
    ).toContain("Back to limits.");
  });

  it("sends a page's former addresses to it", () => {
    for (const file of ["begin.html", "workers/first.html"]) {
      const page = open(file);
      expect(page.querySelector("a")?.getAttribute("href")).toBe("/docs/start");
      expect(page.querySelector("title")?.textContent).toContain("Start");
    }
  });
});

it.each([
  ["includes itself", "<!-- include a.md -->", "a.md, which includes it"],
  ["includes a missing file", "<!-- include no.md -->", "not a Markdown file"],
  ["takes another page's address", "", "is the address of a page"],
])("names the page that %s", async (_, body, message) => {
  const docs = mkdtempSync(join(tmpdir(), "folio-sources-"));
  const alias = body ? "" : "---\naliases: b\n---\n\n";
  writeFileSync(join(docs, "README.md"), "- [A](a.md)\n- [B](b.md)\n");
  writeFileSync(join(docs, "a.md"), `${alias}# A\n\n${body}\n`);
  writeFileSync(join(docs, "b.md"), "# B\n");
  const plugins = [folio({ title: "Sources", docs: relative(root, docs) })];
  await expect(
    build({ root, configFile: false, logLevel: "silent", plugins }),
  ).rejects.toThrow(message);
  rmSync(docs, { recursive: true });
});
