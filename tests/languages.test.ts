import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
      folio({ title: "Boxes", url: "https://example.com/boxes", languages }),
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

  it("switches to the same page, or to the home of a language without it", () => {
    expect(links(open("docs/start.html"), "#languages a")).toEqual([
      ["English", "/boxes/docs/start"],
      ["Español", "/boxes/docs/es/start"],
      ["العربية", "/boxes/docs/ar/start"],
    ]);
    expect(links(open("docs/settings.html"), "#languages a")).toEqual([
      ["English", "/boxes/docs/settings"],
      ["Español", "/boxes/docs/es"],
      ["العربية", "/boxes/docs/ar"],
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

  it("links an untranslated page to the default language, in text and sidebar", () => {
    const page = open("docs/es/start.html");
    expect(links(page, ".prose p a")).toEqual([
      ["los ajustes", "/boxes/docs/settings"],
    ]);
    expect(links(page, ".sidebar [lang=en] a")).toEqual([
      ["Settings", "/boxes/docs/settings"],
    ]);
    expect(links(open("docs/es/guide/writing.html"), ".prose p a")).toEqual([
      ["inicio", "/boxes/docs/es/start"],
    ]);
  });

  it("searches its own language, with or without the accents", () => {
    const section = "/boxes/docs/es/start#la-configuración";
    expect(search("docs/es/start.html", "configuracion")[0]).toBe(section);
    expect(search("docs/es/start.html", "configuración")[0]).toBe(section);
    expect(search("docs/start.html", "configuracion")).toEqual([]);
  });

  it("gives agents an index of each language", () => {
    expect(read("docs/es/llms.txt")).toContain(
      "(https://example.com/boxes/docs/es/start.md)",
    );
    expect(read("llms.txt")).not.toContain("/docs/es/start.md");
  });
});

it("a manual in one language has no switcher", async () => {
  await buildManual(["en"]);
  expect(open("docs/start.html").querySelector("#languages")).toBeNull();
  expect(read("docs/start.html")).not.toContain("hreflang");
});
