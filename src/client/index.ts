import { render } from "@solidjs/web";
import { createComponent, type Component } from "solid-js";

import type { Search } from "./search.ts";

/** What folio passes to an island. */
export interface IslandProps {
  /** The language of the text around the island, such as `es`. */
  lang: string;
}

/** Maps an island name to a loader of the module whose default export it mounts. */
export type Islands = Record<
  string,
  () => Promise<{ default: Component<IslandProps> }>
>;

const themeKey = "folio-theme";

async function copy(
  button: HTMLButtonElement,
  text: string | Promise<string>,
): Promise<void> {
  // A button with an icon keeps it and changes only its text.
  const caption = button.querySelector("span") ?? button;
  const label = caption.textContent;
  // Safari copies only inside the click, so the write starts before the text
  // arrives and a ClipboardItem waits on it.
  await (typeof text === "string"
    ? navigator.clipboard.writeText(text)
    : navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": text.then(
            (body) => new Blob([body], { type: "text/plain" }),
          ),
        }),
      ]));
  caption.textContent = document.body.dataset.copied ?? "";
  setTimeout(() => (caption.textContent = label), 1500);
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`folio: ${url} answered ${response.status}`);
  return response.text();
}

function setupCopy(): void {
  document.addEventListener("click", (event) => {
    const target = event.target as Element;
    const page = target.closest<HTMLButtonElement>(".copy-page");
    if (page?.dataset.markdown) {
      void copy(page, fetchText(page.dataset.markdown));
      return;
    }
    const button = target.closest<HTMLButtonElement>("figure.code .copy");
    // An island's own `figure.code .copy` is the island's to handle.
    if (!button || button.closest(".island")) return;
    const pre = button.closest("figure")?.querySelector("pre");
    if (pre) void copy(button, codeText(pre));
  });
}

/** A block's code as it should run: a diff's removed lines are left out. */
function codeText(pre: HTMLPreElement): string {
  return [...pre.querySelectorAll(".line:not(.diff.remove)")]
    .map((line) => line.textContent)
    .join("\n");
}

function setupTheme(): void {
  const root = document.documentElement;
  // A prerendered page read the theme on hover; the reader may have switched it since.
  document.addEventListener("prerenderingchange", () => {
    try {
      const stored = localStorage.getItem(themeKey);
      if (stored === "light" || stored === "dark") root.dataset.theme = stored;
    } catch {
      // Storage is off; keep the theme the page started with.
    }
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    ".theme-toggle",
  )) {
    button.addEventListener("click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(themeKey, next);
      } catch {
        // Storage is off in private modes; the choice lasts this page.
      }
      // A view transition cross-fades the whole page, so no part of it
      // changes colour ahead of the rest.
      const switchTheme = () => (root.dataset.theme = next);
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (document.startViewTransition && !still)
        document.startViewTransition(switchTheme);
      else switchTheme();
    });
  }
}

function setupMenu(): void {
  const button = document.querySelector<HTMLButtonElement>(".menu-button");
  const sidebar = document.getElementById("_sidebar");
  if (!button || !sidebar) return;
  const current = sidebar.querySelector<HTMLElement>('[aria-current="page"]');
  if (current) sidebar.scrollTop = current.offsetTop - sidebar.clientHeight / 2;
  const set = (open: boolean) => {
    button.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("menu-open", open);
  };
  button.addEventListener("click", () =>
    set(button.getAttribute("aria-expanded") !== "true"),
  );
  sidebar.addEventListener("click", (event) => {
    if ((event.target as Element).closest("a, .menu-close")) set(false);
  });
  document.querySelector(".scrim")?.addEventListener("click", () => set(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") set(false);
  });
}

/** Prefetches a same-site page on hover where speculation rules do not prerender it. */
function setupPrefetch(): void {
  if (HTMLScriptElement.supports?.("speculationrules")) return;
  const fetched = new Set([location.pathname]);
  document.addEventListener("pointerover", (event) => {
    const link = (event.target as Element).closest?.<HTMLAnchorElement>(
      "a[href]",
    );
    if (!link || link.origin !== location.origin) return;
    if (fetched.has(link.pathname)) return;
    fetched.add(link.pathname);
    const hint = document.createElement("link");
    hint.rel = "prefetch";
    hint.href = link.pathname;
    document.head.append(hint);
  });
}

/** Marks the TOC link of the last heading that has scrolled past the top band. */
function setupScrollSpy(): void {
  const links = new Map<string, HTMLAnchorElement>();
  for (const link of document.querySelectorAll<HTMLAnchorElement>(
    ".toc a[href^='#']",
  )) {
    links.set(decodeURIComponent(link.hash.slice(1)), link);
  }
  const headings = [...links.keys()]
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => el !== null);
  if (headings.length === 0) return;
  const update = () => {
    const line = window.innerHeight * 0.25;
    let current = headings[0];
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= line) current = heading;
    }
    for (const [id, link] of links) {
      if (id === current?.id) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  };
  let frame = 0;
  window.addEventListener(
    "scroll",
    () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    },
    { passive: true },
  );
  update();
}

const tabsKey = "folio-tabs";

/** The tabs the reader chose, the latest first. */
function chosenTabs(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(tabsKey) ?? "[]");
    return Array.isArray(saved) ? saved.map(String) : [];
  } catch {
    // Storage is off or holds something else; every group opens on its first tab.
    return [];
  }
}

/** Opens the same tab in every group that has it, on this page and the next. */
function setupTabs(): void {
  const nameOf = (tab: HTMLInputElement) => tab.labels?.[0]?.textContent ?? "";
  const groups = [...document.querySelectorAll(".code-group, .tabs")]
    .filter((group) => !group.closest(".island"))
    .map((group) => [
      ...group.querySelectorAll<HTMLInputElement>(":scope > input"),
    ]);
  const chosen = chosenTabs();
  for (const tabs of groups) {
    const names = tabs.map(nameOf);
    const latest = chosen.find((name) => names.includes(name));
    const tab = tabs[names.indexOf(latest ?? "")];
    if (tab) tab.checked = true;
  }
  document.addEventListener("change", ({ target }) => {
    const tab = target as HTMLInputElement;
    if (!groups.some((tabs) => tabs.includes(tab))) return;
    const name = nameOf(tab);
    const group = tab.parentElement;
    const top = group?.getBoundingClientRect().top ?? 0;
    for (const tabs of groups) {
      const same = tabs.find((other) => nameOf(other) === name);
      if (same) same.checked = true;
    }
    // A group above may have changed height; keep the reader's tab in place.
    const moved = (group?.getBoundingClientRect().top ?? 0) - top;
    if (moved) scrollBy({ top: moved, behavior: "instant" });
    const recent = [name, ...chosenTabs().filter((other) => other !== name)];
    try {
      localStorage.setItem(tabsKey, JSON.stringify(recent.slice(0, 10)));
    } catch {
      // Storage is off in private modes; the choice lasts this page.
    }
  });
}

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest("input, textarea, select") !== null)
  );
}

/**
 * Loads the search code and index on intent: a hover or focus on the button
 * starts the fetch, so the dialog is usually ready by the click.
 */
function setupSearch(): void {
  const button = document.querySelector<HTMLButtonElement>(".search-button");
  const url = button?.dataset.search;
  if (!button || !url) return;
  const labels = {
    search: button.ariaLabel ?? "",
    results: button.dataset.results ?? "",
    noResults: button.dataset.noResults ?? "",
  };
  let search: Promise<Search> | undefined;
  const load = () => {
    search ??= import("./search.ts").then((module) =>
      module.createSearch(url, labels),
    );
    // A failed load is tried again on the next intent.
    search.catch(() => (search = undefined));
    return search;
  };
  const open = async () => (await load()).open();
  button.addEventListener("pointerenter", load);
  button.addEventListener("focus", load);
  button.addEventListener("click", () => void open());
  document.addEventListener("keydown", (event) => {
    const shortcut =
      (event.key === "/" && !typing(event.target)) ||
      (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey));
    if (!shortcut || event.altKey || event.shiftKey) return;
    event.preventDefault();
    void open();
  });
}

async function mount(el: HTMLElement, islands: Islands): Promise<void> {
  const name = el.dataset.island ?? "";
  const load = islands[name];
  if (!load) {
    console.error(`folio: no island named "${name}"`);
    return;
  }
  const { default: island } = await load();
  el.replaceChildren();
  const lang = el.closest<HTMLElement>("[lang]")?.lang ?? "";
  render(() => createComponent(island, { lang }), el);
  el.dataset.mounted = "";
}

/** Mounts each island as it nears the viewport. */
function setupIslands(islands: Islands): void {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        void mount(entry.target as HTMLElement, islands);
      }
    },
    { rootMargin: "400px 0px" },
  );
  for (const el of document.querySelectorAll<HTMLElement>("[data-island]")) {
    observer.observe(el);
  }
}

export function start(islands: Islands): void {
  setupCopy();
  setupTheme();
  setupMenu();
  setupTabs();
  setupPrefetch();
  setupSearch();
  setupScrollSpy();
  setupIslands(islands);
}
