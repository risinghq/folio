import MiniSearch, { type Options, type SearchOptions } from "minisearch";

/** One `##` or `###` section of a manual page, or the text above its first. */
export interface SearchSection {
  /** The section's address: the page's route and the heading's anchor. */
  id: string;
  /** The section's heading, or the page's title above the first heading. */
  title: string;
  /** The headings above the section, from the page's title down, joined by ` › `. */
  trail: string;
  text: string;
  /** The start of the text, shown under a result. */
  excerpt: string;
}

/** Lower case without accents, so `configuracion` finds `configuración`. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .normalize("NFC");
}

/** Scripts that write words without spaces between them. */
const unspaced =
  /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Khmer}\p{sc=Lao}\p{sc=Myanmar}]/u;

function tokenize(text: string): string[] {
  const words = MiniSearch.getDefault("tokenize")(text) as string[];
  return words.flatMap((word) =>
    unspaced.test(word)
      ? Array.from(
          new Intl.Segmenter(undefined, { granularity: "word" }).segment(word),
          ({ segment }) => segment,
        )
      : word,
  );
}

/**
 * The index's options. `MiniSearch.loadJSON` needs the same options the index
 * was built with, so the build and the browser share these.
 */
export const indexOptions: Options<SearchSection> = {
  fields: ["title", "trail", "text"],
  storeFields: ["title", "trail", "excerpt"],
  tokenize,
  processTerm: fold,
  searchOptions: {
    boost: { title: 4, text: 2, trail: 1 },
    fuzzy: 0.2,
    prefix: true,
  } satisfies SearchOptions,
};
