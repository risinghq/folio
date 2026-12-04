import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import MiniSearch from "minisearch";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { folio, type FolioOptions } from "../src/index.ts";
import { indexOptions, type SearchSection } from "../src/search-options.ts";

const root = fileURLToPath(new URL("translated", import.meta.url));
const out = mkdtempSync(join(tmpdir(), "folio-languages-"));
afterAll(() => rmSync(out, { recursive: true }));

const read = (file: string) => readFileSync(join(out, file), "utf8");
const open = (file: string) => new JSDOM(read(file)).window.document;

/** Each link's text and address. */
const links = (document: Document, selector: string) =>
  [...document.querySelectorAll(selector)].map((link) => [
    link.textContent,
    link.getAttribute("href"),
  ]);

async function buildManual(languages: FolioOptions["languages"]) {
  await build({
    root,
    base: "/boxes/",
    configFile: false,
    logLevel: "silent",
    build: { outDir: out, emptyOutDir: true },
    plugins: [
      folio({
        title: "Boxes",
        url: "https://example.com/boxes",
        languages,
        nav: [{ text: { en: "Changes", es: "Cambios" }, href: "/changes" }],
        footer: { en: "Free to use.", es: "De uso libre." },
      }),
    ],
  });
}

function search(page: string, query: string) {
  const index = open(page)
    .querySelector("[data-search]")!
    .getAttribute("data-search")!;
  return MiniSearch.loadJSON<SearchSection>(
    read(index.replace("/boxes/", "")),
    indexOptions,
  )
    .search(query)
    .map(({ id }) => id as string);
}

describe("a manual in three languages", () => {
  beforeAll(() => buildManual(["en", "es", "ar"]));

  it("names each page's language and writes its interface in it", () => {
    const page = open("docs/es/start.html");
    expect(page.documentElement.lang).toBe("es");
    expect(page.querySelector(".callout-title")?.textContent).toBe("Consejo");
    expect(open("docs/ar/start.html").documentElement.dir).toBe("rtl");
    expect(open("docs/start.html").documentElement.lang).toBe("en");
  });

  it("writes the header links and footer in the page's language, or the default", () => {
    const words = (file: string) => {
      const page = open(file);
      return [
        page.querySelector(".site-nav a[href='/changes']")?.textContent,
        page.querySelector(".site-footer")?.textContent,
      ];
    };
    expect(words("docs/es/start.html")).toEqual(["Cambios", "De uso libre."]);
    expect(words("docs/ar/start.html")).toEqual(["Changes", "Free to use."]);
  });

  it("switches to the same page, translated or not", () => {
    expect(links(open("docs/start.html"), "#_languages a")).toEqual([
      ["English", "/boxes/docs/start"],
      ["Español", "/boxes/docs/es/start"],
      ["العربية", "/boxes/docs/ar/start"],
    ]);
    expect(links(open("docs/settings.html"), "#_languages a")).toEqual([
      ["English", "/boxes/docs/settings"],
      ["Español", "/boxes/docs/es/settings"],
      ["العربية", "/boxes/docs/ar/settings"],
    ]);
  });

  it("lists a folder with no index in the default order, by its own titles", () => {
    expect(links(open("docs/ar/start.html"), ".sidebar ol a")).toEqual([
      ["01البداية", "/boxes/docs/ar/start"],
    ]);
  });

  it("tells a search engine only about translations that exist", () => {
    const alternates = [
      ...open("docs/guide/writing.html").querySelectorAll("link[hreflang]"),
    ].map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")]);
    expect(alternates).toEqual([
      ["en", "https://example.com/boxes/docs/guide/writing"],
      ["es", "https://example.com/boxes/docs/es/guide/writing"],
      ["x-default", "https://example.com/boxes/docs/guide/writing"],
    ]);
  });

  it("shows an untranslated page in the language it has, inside the reader's", () => {
    const start = open("docs/es/start.html");
    expect(links(start, ".prose p a")).toEqual([
      ["los ajustes", "/boxes/docs/es/settings"],
    ]);
    expect(links(start, ".sidebar [lang=en] a")).toEqual([
      ["Settings", "/boxes/docs/es/settings"],
    ]);
    const page = open("docs/es/settings.html");
    expect(page.documentElement.lang).toBe("es");
    expect(page.querySelector(".notice")?.textContent).toContain(
      "Esta página todavía no está traducida.",
    );
    const article = page.querySelector("article");
    expect(article?.lang).toBe("en");
    expect(article?.textContent).toContain("Every setting has a default.");
    expect(read("sitemap.xml")).not.toContain("/docs/es/settings");
  });

  it("searches its own language, with or without the accents", () => {
    const section = "/boxes/docs/es/start#la-configuración";
    expect(search("docs/es/start.html", "configuracion")[0]).toBe(section);
    expect(search("docs/es/start.html", "configuración")[0]).toBe(section);
    expect(search("docs/start.html", "configuracion")).toEqual([]);
  });

  it("gives agents the default language only", () => {
    expect(read("llms.txt")).toContain(
      "(https://example.com/boxes/docs/start.md)",
    );
    expect(read("llms.txt")).not.toContain("/docs/es/");
    expect(existsSync(join(out, "docs/es/llms.txt"))).toBe(false);
    expect(existsSync(join(out, "docs/es/start.md"))).toBe(false);
  });
});

it("makes the first language the default and keeps each page's address", async () => {
  await buildManual(["es", "en", "ar"]);
  expect(open("index.html").documentElement.lang).toBe("es");
  expect(open("docs.html").documentElement.lang).toBe("en");
  expect(open("docs/start.html").documentElement.lang).toBe("en");
  expect(open("docs/es/start.html").documentElement.lang).toBe("es");
  expect(read("llms.txt")).toContain(
    "(https://example.com/boxes/docs/es/start.md)",
  );
});

it("a manual in one language has no switcher", async () => {
  await buildManual(["en"]);
  expect(open("docs/start.html").querySelector("#_languages")).toBeNull();
  expect(read("docs/start.html")).not.toContain("hreflang");
});
