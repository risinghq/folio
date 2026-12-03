import MiniSearch, { type SearchResult } from "minisearch";

import { fold, indexOptions, type SearchSection } from "../search-options.ts";

const maxResults = 16;

/** The dialog's words, in the page's language. */
export interface SearchLabels {
  search: string;
  results: string;
  noResults: string;
}

export interface Search {
  open(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/** The text with each matched term in a `<mark>`. */
function marked(text: string, terms: string[]): (Node | string)[] {
  if (terms.length === 0) return [text];
  const escaped = terms.map((term) =>
    term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  // Terms are folded. A match's place holds in the text while both are as long.
  const folded = fold(text);
  const searched = folded.length === text.length ? folded : text;
  let from = 0;
  return searched
    .split(new RegExp(`(${escaped.join("|")})`, "gi"))
    .map(({ length }, i) => {
      const part = text.slice(from, (from += length));
      return i % 2 ? element("mark", {}, part) : part;
    });
}

function resultItem(result: SearchResult, index: number): HTMLLIElement {
  const trail = result.trail as string;
  const excerpt = result.excerpt as string;
  return element(
    "li",
    { id: `search-result-${index}`, role: "option" },
    element(
      "a",
      { href: result.id as string, tabIndex: -1 },
      trail ? element("span", { className: "search-trail" }, trail) : "",
      element(
        "strong",
        { className: "search-title" },
        ...marked(result.title as string, result.terms),
      ),
      excerpt
        ? element(
            "span",
            { className: "search-excerpt" },
            ...marked(excerpt, result.terms),
          )
        : "",
    ),
  );
}

/** The search dialog over a loaded index. Results update on every keystroke. */
function searchDialog(
  index: MiniSearch<SearchSection>,
  labels: SearchLabels,
): {
  dialog: HTMLDialogElement;
  input: HTMLInputElement;
} {
  const input = element("input", {
    type: "search",
    placeholder: labels.search,
    autocomplete: "off",
    spellcheck: false,
  });
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-label", labels.search);
  input.setAttribute("aria-controls", "search-results");
  input.setAttribute("aria-expanded", "false");
  const list = element("ul", {
    id: "search-results",
    className: "search-results",
  });
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", labels.results);
  const empty = element(
    "p",
    { className: "search-empty", hidden: true },
    labels.noResults,
  );
  const close = element(
    "button",
    { className: "search-close", type: "button" },
    "Esc",
  );
  const dialog = element(
    "dialog",
    { className: "search-dialog" },
    element("div", { className: "search-bar" }, input, close),
    list,
    empty,
  );
  dialog.setAttribute("aria-label", labels.search);

  let active = -1;
  const items = () => list.querySelectorAll<HTMLLIElement>("[role=option]");
  const select = (next: number) => {
    const all = items();
    all[active]?.removeAttribute("aria-selected");
    active = all.length ? (next + all.length) % all.length : -1;
    const item = all[active];
    if (!item) return input.removeAttribute("aria-activedescendant");
    item.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", item.id);
    item.scrollIntoView({ block: "nearest" });
  };
  const update = () => {
    const query = input.value.trim();
    const results = query ? index.search(query).slice(0, maxResults) : [];
    list.replaceChildren(...results.map(resultItem));
    empty.hidden = !query || results.length > 0;
    input.setAttribute("aria-expanded", String(results.length > 0));
    active = -1;
    select(0);
  };

  input.addEventListener("input", update);
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      select(active + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter") {
      items()[active]?.querySelector("a")?.click();
    } else if (event.key === "Escape") {
      // A search input spends the first Escape on clearing itself.
      event.preventDefault();
      dialog.close();
    }
  });
  list.addEventListener("pointermove", (event) => {
    const item = (event.target as Element).closest<HTMLLIElement>(
      "[role=option]",
    );
    const next = item ? [...items()].indexOf(item) : -1;
    if (next >= 0 && next !== active) select(next);
  });
  // A result on the open page only moves to its anchor, so the dialog closes.
  list.addEventListener("click", (event) => {
    if ((event.target as Element).closest("a")) dialog.close();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  return { dialog, input };
}

/** Loads the index at `url`; the dialog is built when it first opens. */
export async function createSearch(
  url: string,
  labels: SearchLabels,
): Promise<Search> {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`folio: ${url} answered ${response.status}`);
  const index = MiniSearch.loadJSON<SearchSection>(
    await response.text(),
    indexOptions,
  );
  let built: ReturnType<typeof searchDialog> | undefined;
  return {
    open() {
      if (!built) {
        built = searchDialog(index, labels);
        document.body.append(built.dialog);
      }
      if (built.dialog.open) return;
      built.dialog.showModal();
      built.input.select();
    },
  };
}
