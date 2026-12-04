import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Browser, type Page } from "playwright";
import { build, preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("fixture", import.meta.url));
const outDir = mkdtempSync(join(tmpdir(), "folio-browser-"));
let server: PreviewServer;
let browser: Browser;
let page: Page;
let url: string;

beforeAll(async () => {
  await build({
    root,
    logLevel: "silent",
    build: { outDir, emptyOutDir: true },
  });
  server = await preview({
    root,
    logLevel: "silent",
    build: { outDir },
    preview: { port: 0 },
  });
  url = server.resolvedUrls?.local[0] ?? "";
  browser = await chromium.launch();
  page = await browser.newPage();
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
  rmSync(outDir, { recursive: true, force: true });
});

describe("the built site in a browser", () => {
  it("mounts an island on the home page", async () => {
    await page.goto(url);
    const island = page.locator(".home [data-island=counter]");
    await island.scrollIntoViewIfNeeded();
    await island.locator("p").waitFor();
    await expect(island.textContent()).resolves.toBe("counter mounted");
  });

  it("sets the island that ends index.md beside the text, and under it on a phone", async () => {
    const boxes = async () => {
      await page.goto(url);
      const text = await page.locator(".home h1").boundingBox();
      const island = await page.locator(".home .island").boundingBox();
      return { text: text!, island: island! };
    };
    await page.setViewportSize({ width: 1280, height: 800 });
    const wide = await boxes();
    expect(wide.island.x).toBeGreaterThan(wide.text.x + wide.text.width);
    await page.setViewportSize({ width: 390, height: 800 });
    const narrow = await boxes();
    expect(narrow.island.y).toBeGreaterThan(narrow.text.y + narrow.text.height);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  it("gives an island the column beside the text, and the text's width on a phone", async () => {
    const widths = async (width: number) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${url}docs/getting-started`);
      const text = await page.locator(".prose > p").first().boundingBox();
      const island = await page.locator(".prose > .island").boundingBox();
      return { text: text!.width, island: island!.width };
    };
    const wide = await widths(1600);
    expect(wide.island).toBeGreaterThan(wide.text + 200);
    const narrow = await widths(390);
    expect(narrow.island).toBe(narrow.text);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  it("keeps the article's styles out of an island", async () => {
    await page.goto(`${url}docs/getting-started`);
    const island = page.locator(".prose [data-island=counter]");
    await island.scrollIntoViewIfNeeded();
    await island.locator("p").waitFor();
    const margins = await page.evaluate(() => {
      const bottom = (el: Element) => getComputedStyle(el).marginBottom;
      const plain = document.body.appendChild(document.createElement("p"));
      const result = {
        island: bottom(document.querySelector(".island p")!),
        article: bottom(document.querySelector(".prose > p")!),
        plain: bottom(plain),
      };
      plain.remove();
      return result;
    });
    expect(margins.article).not.toBe(margins.plain);
    expect(margins.island).toBe(margins.plain);
  });

  it("mounts an article island as it nears the viewport", async () => {
    await page.goto(`${url}docs/getting-started`);
    const island = page.locator(".prose [data-island=counter]");
    await island.scrollIntoViewIfNeeded();
    await island.locator("p").waitFor();
    await expect(island.textContent()).resolves.toBe("counter mounted");
  });

  // Chrome starts the prerender but stops it because DevTools is attached,
  // so the test sees the attempt, not a prerendered page.
  it("starts prerendering a page when its link is hovered", async () => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Preload.enable");
    const attempted: string[] = [];
    cdp.on("Preload.prerenderStatusUpdated", (event) =>
      attempted.push(event.key.url),
    );
    await page.goto(`${url}docs/getting-started`);
    expect(attempted).toEqual([]);
    await page.locator(".sidebar a[href$='/docs/create-thing']").hover();
    await expect.poll(() => attempted).toContain(`${url}docs/create-thing`);
    await cdp.detach();
  });

  it("keeps the chosen theme across a reload", async () => {
    await page.goto(`${url}docs/getting-started`);
    const before = await page.evaluate(
      () => document.documentElement.dataset.theme,
    );
    await page.click(".theme-toggle");
    await page.reload();
    const after = await page.evaluate(
      () => document.documentElement.dataset.theme,
    );
    expect(after).not.toBe(before);
    expect(["light", "dark"]).toContain(after);
  });

  it("copies the page's markdown to the clipboard", async () => {
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
    await page.goto(`${url}docs/getting-started`);
    const button = page.locator(".copy-page");
    await button.click();
    await expect.poll(() => button.textContent()).toBe("Copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const served = await (await fetch(`${url}docs/getting-started.md`)).text();
    expect(copied).toBe(served);
  });

  it("searches the manual from the keyboard and opens a section", async () => {
    await page.goto(`${url}docs/getting-started`);
    await page.keyboard.press("/");
    const input = page.locator(".search-dialog input");
    await input.fill("dee");
    const selected = page.locator(".search-results [aria-selected] a");
    await expect(selected.getAttribute("href")).resolves.toBe(
      `${new URL(url).pathname}docs/getting-started#deep`,
    );
    await input.press("Enter");
    await expect.poll(() => page.evaluate(() => location.hash)).toBe("#deep");
    await expect
      .poll(() => page.locator(".search-dialog").isVisible())
      .toBe(false);
  });

  it("closes the search on the first Escape, with a query typed", async () => {
    await page.goto(`${url}docs/getting-started`);
    await page.keyboard.press("Control+K");
    await page.locator(".search-dialog input").fill("dee");
    await page.keyboard.press("Escape");
    await expect
      .poll(() => page.locator(".search-dialog").isVisible())
      .toBe(false);
  });

  it("opens the page menu under its control and closes it on Escape", async () => {
    await page.goto(`${url}docs/getting-started`);
    const menu = page.locator(".page-menu");
    await page.click(".page-menu-toggle");
    await expect.poll(() => menu.isVisible()).toBe(true);
    await menu.evaluate((el) =>
      Promise.all(el.getAnimations().map((animation) => animation.finished)),
    );
    const control = (await page.locator(".page-actions").boundingBox())!;
    const box = (await menu.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(control.y + control.height);
    expect(box.x + box.width).toBeCloseTo(control.x + control.width, 0);
    await page.keyboard.press("Escape");
    await expect.poll(() => menu.isVisible()).toBe(false);
  });

  it("shows a layer's text when its plate is clicked or reached by arrow key", async () => {
    await page.goto(`${url}docs/guide/writing`);
    const shown = () =>
      page
        .locator(".layer")
        .evaluateAll((layers) =>
          layers
            .filter((layer) => getComputedStyle(layer).visibility === "visible")
            .map((layer) => layer.textContent!.trim().split(".")[0]),
        );
    await expect(shown()).resolves.toEqual(["App"]);
    // The plate above covers the back of this one, so click its front.
    const plate = page.locator(".layers svg").nth(1);
    const { width, height } = (await plate.boundingBox())!;
    await plate.click({ position: { x: width / 2, y: height * 0.9 } });
    await expect(shown()).resolves.toEqual(["Store"]);
    await page.keyboard.press("ArrowUp");
    await expect(shown()).resolves.toEqual(["App"]);
  });

  it("switches code tabs and copies a diff without its removed lines", async () => {
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
    await page.goto(`${url}docs/guide/writing`);
    const blocks = page.locator(".code-group > figure");
    await expect(blocks.nth(0).isVisible()).resolves.toBe(true);
    await expect(blocks.nth(1).isVisible()).resolves.toBe(false);
    await page.click(".code-group > label:has-text('diff.js')");
    await expect(blocks.nth(0).isVisible()).resolves.toBe(false);
    const copy = blocks.nth(1).locator(".copy");
    await copy.click();
    await expect.poll(() => copy.textContent()).toBe("Copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe("next();");
  });

  it("opens the tabs of one name together, and again on the next page view", async () => {
    await page.goto(`${url}docs/guide/writing`);
    const shown = page.locator(".tab:visible");
    await expect(shown.textContent()).resolves.toContain("comes with Node.js.");
    await page.click(".code-group > label:has-text('bun')");
    await expect(shown.textContent()).resolves.toContain("is a runtime.");
    await page.reload();
    await expect.poll(() => shown.textContent()).toContain("is a runtime.");
  });
});
