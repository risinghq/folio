import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { build, createServer } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { folio } from "../src/index.ts";

const root = fileURLToPath(new URL("fixture", import.meta.url));
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "folio-links-"));
  mkdirSync(join(dir, "guide"));
  mkdirSync(join(dir, "public"));
  writeFileSync(
    join(dir, "README.md"),
    "# Manual\n\n- [Start](start.md)\n- [Deep](guide/deep.md)\n",
  );
  writeFileSync(join(dir, "start.md"), "# Start\n\nText.\n");
  writeFileSync(join(dir, "draft.md"), "# Draft\n");
  writeFileSync(join(dir, "public/demo.html"), "<p>Demo</p>\n");
  writeFileSync(
    join(dir, "shot.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="2"/>',
  );
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Builds a manual at `/base/` whose page in a folder holds `body`. */
async function buildWith(body: string, repository?: string) {
  writeFileSync(join(dir, "guide/deep.md"), `# Deep\n\nText.\n\n${body}\n`);
  await build({
    root,
    base: "/base/",
    configFile: false,
    logLevel: "silent",
    publicDir: join(dir, "public"),
    build: { outDir: join(dir, "out"), emptyOutDir: true },
    plugins: [folio({ title: "Links", docs: relative(root, dir), repository })],
  });
  return {
    html: readFileSync(join(dir, "out/docs/guide/deep.html"), "utf8"),
    markdown: readFileSync(join(dir, "out/docs/guide/deep.md"), "utf8"),
  };
}

describe("a link", () => {
  it("fails the build when nothing is there, naming every page and link", async () => {
    await expect(
      buildWith('[One](../gone.md#top)\n\n<a href="/nowhere">Two</a>'),
    ).rejects.toThrow(
      /guide\/deep\.md: nothing to serve at \.\.\/gone\.md#top\n.*guide\/deep\.md: nothing to serve at \/nowhere/,
    );
  });

  it("reaches a file of the public folder", async () => {
    const { html } = await buildWith("[Demo](/demo)");
    expect(html).toContain('href="/base/demo"');

    const server = await createServer({
      root,
      base: "/base/",
      configFile: false,
      logLevel: "silent",
      publicDir: join(dir, "public"),
      server: { port: 0 },
      plugins: [folio({ docs: relative(root, dir) })],
    });
    try {
      await server.listen();
      const { origin } = new URL(server.resolvedUrls?.local[0] ?? "");
      const response = await fetch(`${origin}/base/demo`);
      expect(await response.text()).toContain("<p>Demo</p>");
    } finally {
      await server.close();
    }
  });

  it("opens an image from the docs folder when its path starts with a slash", async () => {
    const { html } = await buildWith("![Shot](/shot.svg)");
    expect(html).toContain('src="/base/docs/shot.svg"');
  });

  it("opens an unlisted page on the repository's host", async () => {
    const { html } = await buildWith(
      "[Draft](../draft.md)",
      "https://github.com/o/r",
    );
    expect(html).toMatch(
      /href="https:\/\/github\.com\/o\/r\/blob\/.*draft\.md"/,
    );
  });
});

describe("a page that cannot render", () => {
  it("is named in the build's error", async () => {
    await expect(buildWith("::: steps\n\nText.\n\n:::")).rejects.toThrow(
      /guide\/deep\.md: .*numbered list/,
    );
  });
});

describe("raw HTML on a page in a folder", () => {
  it("links and embeds as markdown does, in the page and its Markdown copy", async () => {
    const { html, markdown } = await buildWith(
      '<p><a href="../start.md#x"><img src="../shot.svg" alt="Shot"></a></p>\n\n<!-- <a href="../gone.md"> -->',
    );
    expect(html).toContain('<a href="/base/docs/start#x">');
    expect(html).toContain('<img src="/base/docs/shot.svg" alt="Shot">');
    expect(markdown).toContain('/base/docs/start.md#x">');
    expect(markdown).toContain('/base/docs/shot.svg" alt="Shot">');
    expect(existsSync(join(dir, "out/docs/shot.svg"))).toBe(true);
  });
});
