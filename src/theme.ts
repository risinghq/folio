import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import { converter, formatHex, parse, toGamut, wcagContrast } from "culori";

const require = createRequire(import.meta.url);

/** One colour for each theme. */
export interface Accent {
  light: string;
  dark: string;
}

/** The site's colours and fonts. Each unset field keeps folio's own. */
export interface ThemeOptions {
  /**
   * The accent, as any CSS colour. folio darkens it for the light theme and
   * lightens it for the dark one until it reads as text. A pair is used as given.
   */
  accent?: string | Accent;
  /**
   * The text font: the name of a Fontsource variable font the site installed,
   * such as `inter` for `@fontsource-variable/inter`. `false` loads none, for
   * a stylesheet that sets `--font` itself.
   */
  font?: string | false;
  /** The code font, named as `font` is. `false` leaves `--mono` to a stylesheet. */
  mono?: string | false;
  /** A stylesheet, relative to the Vite root, loaded after folio's. */
  css?: string;
}

const tokens = readFileSync(
  new URL("../theme/tokens.css", import.meta.url),
  "utf8",
);

export type Palette = Record<
  "bg" | "line" | "text" | "muted" | "faint" | "accent",
  string
>;

function palette(selector: string): Palette {
  const start = tokens.indexOf(`\n${selector} {`);
  const body = tokens.slice(start, tokens.indexOf("}", start));
  const token = (name: string) => {
    const value = new RegExp(`--${name}:\\s*([^;]+);`).exec(body)?.[1];
    if (!value) throw new Error(`folio: tokens.css has no --${name}`);
    return value;
  };
  return {
    bg: token("bg"),
    line: token("line"),
    text: token("text"),
    muted: token("muted"),
    faint: token("faint"),
    accent: token("accent"),
  };
}

/** Each theme's colours in theme/tokens.css. */
export const palettes = {
  dark: palette(":root"),
  light: palette(':root[data-theme="light"]'),
};

const oklch = converter("oklch");
const toRgb = toGamut("rgb", "oklch");

/** `color` moved along its lightness until it has WCAG AA contrast on `background`. */
function legible(color: string, background: string, step: number): string {
  const parsed = parse(color);
  if (!parsed) throw new Error(`folio: theme.accent is not a colour: ${color}`);
  const moved = oklch(parsed);
  let hex = formatHex(toRgb(moved));
  while (wcagContrast(hex, background) < 4.5) {
    moved.l += step;
    hex = formatHex(toRgb(moved));
  }
  return hex;
}

/** The accent of each theme, which the tab icon and the social cards share. */
export function accentOf({ accent }: ThemeOptions): Accent {
  const { light, dark } = palettes;
  if (!accent) return { light: light.accent, dark: dark.accent };
  if (typeof accent !== "string") return accent;
  return {
    light: legible(accent, light.bg, -0.01),
    dark: legible(accent, dark.bg, 0.01),
  };
}

const fonts = {
  font: { own: "figtree", fallback: "system-ui, sans-serif" },
  mono: { own: "geist-mono", fallback: "ui-monospace, monospace" },
};

interface Font {
  token: keyof typeof fonts;
  /** The Fontsource name, which its files start with. */
  name: string;
  /** The absolute path of its stylesheet. */
  css: string;
}

/** The fonts the site loads: its own from `root`, folio's from folio. */
export function fontsOf(theme: ThemeOptions, root: string): Font[] {
  const site = createRequire(join(root, "package.json"));
  return (["font", "mono"] as const).flatMap((token) => {
    const chosen = theme[token];
    if (chosen === false) return [];
    const name = chosen ?? fonts[token].own;
    const pkg = `@fontsource-variable/${name}`;
    try {
      return [{ token, name, css: (chosen ? site : require).resolve(pkg) }];
    } catch {
      throw new Error(`folio: theme.${token} needs ${pkg}. Install it first.`);
    }
  });
}

/** The tokens the theme option changes, as a stylesheet. */
export function themeCss(theme: ThemeOptions, root: string): string {
  const rules = fontsOf(theme, root)
    .filter(({ token }) => theme[token])
    .map(({ token, css }) => {
      const family = /font-family:\s*([^;]+);/.exec(readFileSync(css, "utf8"));
      return `:root { --${token}: ${family?.[1]}, ${fonts[token].fallback}; }`;
    });
  if (theme.accent) {
    const { light, dark } = accentOf(theme);
    rules.push(
      `:root { --accent: ${dark}; }`,
      `:root[data-theme="light"] { --accent: ${light}; }`,
    );
  }
  return rules.join("\n");
}
