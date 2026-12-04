/** The words folio writes around a page. Words in braces are filled in. */
const en = {
  skip: "Skip to content",
  site: "Site",
  manual: "Manual",
  readManual: "Read the manual",
  closeManual: "Close the manual's pages",
  language: "Language",
  version: "Version {name}",
  latest: "Latest",
  oldVersion: "This is the manual for version {name}.",
  readLatest: "Open the latest version",
  readVersion: "Open version {name}",
  notInVersion: "This version does not have this page.",
  withoutPage: "Without this page",
  untranslated: "This page is not translated yet.",
  liveDemo: "See the live demo in the latest version",
  theme: "Switch between light and dark",
  search: "Search",
  searchManual: "Search the manual",
  results: "Results",
  noResults: "No results",
  onThisPage: "On this page",
  backToTop: "Back to top",
  overview: "Overview",
  pages: "Pages",
  previous: "Previous",
  next: "Next",
  copy: "Copy",
  copied: "Copied",
  copyPage: "Copy page",
  morePage: "More ways to read this page",
  viewMarkdown: "View as Markdown",
  ask: "Ask {name}",
  askPrompt: "Read {url}, I want to ask questions about it.",
  edit: "Edit this page",
  updated: "Last updated",
  moreAuthors: "{count} more",
  notFound: "Page not found",
  pagesExist: "These pages exist:",
  layers: "Layers",
  footnotes: "Footnotes",
  backToText: "Back to the text",
  note: "Note",
  info: "Info",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
  danger: "Danger",
  details: "Details",
};

export type Text = typeof en;

const es: Text = {
  skip: "Ir al contenido",
  site: "Sitio",
  manual: "Manual",
  readManual: "Leer el manual",
  closeManual: "Cerrar las páginas del manual",
  language: "Idioma",
  version: "Versión {name}",
  latest: "Actual",
  oldVersion: "Este es el manual de la versión {name}.",
  readLatest: "Abrir la versión actual",
  readVersion: "Abrir la versión {name}",
  notInVersion: "Esta versión no tiene esta página.",
  withoutPage: "Sin esta página",
  untranslated: "Esta página todavía no está traducida.",
  liveDemo: "Ver la demostración en la versión actual",
  theme: "Cambiar entre claro y oscuro",
  search: "Buscar",
  searchManual: "Buscar en el manual",
  results: "Resultados",
  noResults: "Sin resultados",
  onThisPage: "En esta página",
  backToTop: "Volver arriba",
  overview: "Resumen",
  pages: "Páginas",
  previous: "Anterior",
  next: "Siguiente",
  copy: "Copiar",
  copied: "Copiado",
  copyPage: "Copiar página",
  morePage: "Más formas de leer esta página",
  viewMarkdown: "Ver como Markdown",
  ask: "Preguntar a {name}",
  askPrompt: "Lee {url}, quiero hacer preguntas sobre esa página.",
  edit: "Editar esta página",
  updated: "Última actualización:",
  moreAuthors: "{count} más",
  notFound: "Página no encontrada",
  pagesExist: "Estas páginas existen:",
  layers: "Capas",
  footnotes: "Notas",
  backToText: "Volver al texto",
  note: "Nota",
  info: "Información",
  tip: "Consejo",
  important: "Importante",
  warning: "Advertencia",
  caution: "Precaución",
  danger: "Peligro",
  details: "Detalles",
};

const builtIn: Record<string, Text> = { en, es };

/** A language the manual is written in. */
export interface Language {
  /** The BCP 47 tag, such as `es` or `pt-BR`. */
  code: string;
  /** The language's name in itself, such as `Español`. */
  name: string;
  dir: "ltr" | "rtl";
  text: Text;
}

const rtlScripts = new Set(["Arab", "Hebr", "Thaa", "Syrc", "Nkoo", "Adlm"]);

/** The script a language is written in, such as `Latn`. */
function scriptOf(code: string): string | undefined {
  return new Intl.Locale(code).maximize().script;
}

export function isLatin(language: Language): boolean {
  return scriptOf(language.code) === "Latn";
}

/** The language's name in itself, as a menu shows it: `Español`. */
function nameOf(code: string): string {
  const name = new Intl.DisplayNames([code], { type: "language" }).of(code);
  const [first = "", ...rest] = name ?? code;
  return first.toLocaleUpperCase(code) + rest.join("");
}

/** A language by its tag. `text` replaces folio's words, or adds a language's. */
export function languageOf(
  code: string,
  text: Record<string, Partial<Text>> = {},
): Language {
  const base = new Intl.Locale(code).language;
  return {
    code,
    name: nameOf(code),
    dir: rtlScripts.has(scriptOf(code) ?? "") ? "rtl" : "ltr",
    text: { ...en, ...builtIn[base], ...text[base], ...text[code] },
  };
}

export const english = languageOf("en");
