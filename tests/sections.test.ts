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
  "start.md": "# Start\n\nGo to [limits](workers/limits/cpu.md).\n",
  "workers/README.md":
    "# Workers\n\n- [About](index.md)\n- [Limits](limits/index.md) `new`\n  - [CPU](limits/cpu.md)\n- [Status](https://example.com/status)\n",
  "workers/index.md": "# About\n\nText.\n",
  "workers/limits/index.md": "# Limits\n\nSee [CPU](cpu.md).\n",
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
});
