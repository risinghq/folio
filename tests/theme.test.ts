import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { wcagContrast } from "culori";
import { JSDOM } from "jsdom";
import { build } from "vite";
import { afterAll, describe, expect, it } from "vitest";

import { folio } from "../src/index.ts";
import { accentOf, palettes, type ThemeOptions } from "../src/theme.ts";

const root = fileURLToPath(new URL("fixture", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "folio-theme-"));

async function buildSite(name: string, theme: ThemeOptions) {
  const outDir = join(dir, name);
  await build({
    root,
    configFile: false,
    logLevel: "silent",
    build: { outDir, emptyOutDir: true },
    plugins: [
      folio({ islands: "src/islands.ts", url: "https://example.com", theme }),
    ],
  });
  const read = (file: string) => readFileSync(join(outDir, file));
  const page = read("docs/getting-started.html").toString();
  const links = [...new JSDOM(page).window.document.querySelectorAll("link")];
  const hrefs = (rel: string) =>
    links
      .filter((link) => link.rel === rel)
      .map((link) => link.getAttribute("href")!);
  return {
    read,
    css: hrefs("stylesheet")
      .map((href) => read(href).toString())
      .join("\n"),
    preloads: hrefs("preload").join("\n"),
  };
}

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("the theme option", () => {
  it("makes any accent readable on both themes", () => {
    for (const accent of ["#ffe600", "navy", "white", "black"]) {
      const { light, dark } = accentOf({ accent });
      expect(wcagContrast(light, palettes.light.bg)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(wcagContrast(dark, palettes.dark.bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("themes the pages, the tab icon and the social cards", async () => {
    const own = join(dir, "own.css");
    writeFileSync(own, ":root { --r-md: 3px; }");
    const accent = { light: "#1d4ed8", dark: "#93c5fd" };
    const plain = await buildSite("plain", {});
    const site = await buildSite("themed", {
      accent,
      font: "geist-mono",
      css: own,
    });

    const last = (token: string) =>
      [...site.css.matchAll(new RegExp(`--${token}:([^;}]+)`, "g"))].at(
        -1,
      )?.[1];
    expect(last("accent")).toBe(accent.light);
    expect(last("font")).toContain("Geist Mono Variable");
    expect(last("r-md")).toBe("3px");

    expect(plain.preloads).toContain("figtree");
    expect(site.preloads).not.toContain("figtree");
    expect(site.preloads).toContain("geist-mono");

    const icon = site.read("favicon.svg").toString();
    expect(icon).toContain(accent.light);
    expect(icon).toContain(accent.dark);
    const card = "og/docs/getting-started.png";
    expect(site.read(card).equals(plain.read(card))).toBe(false);
  });

  it("names the package a font needs", async () => {
    await expect(
      buildSite("missing", { font: "no-such-font" }),
    ).rejects.toThrow("@fontsource-variable/no-such-font");
  });
});
