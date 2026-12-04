import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { Resvg } from "@resvg/resvg-js";
import satori from "satori";

import type { Logo } from "./icons.ts";
import { palettes, type Palette } from "./theme.ts";

const require = createRequire(import.meta.url);

/** What one page's social card shows. */
export interface Card {
  /** The brand above the title. The home card leaves it out: its title is the site. */
  site?: string;
  title: string;
  summary: string;
  /** The site's address without its scheme, in the card's footer. */
  host?: string;
  /** The project's logo, drawn in place of the accent square. */
  logo?: Logo & { src: string };
}

interface Node {
  type: string;
  props: { style?: Record<string, string | number>; children?: unknown };
}

const div = (style: Record<string, string | number>, children?: unknown) => ({
  type: "div",
  props: { style, children },
});

/** Cuts text to `max` characters at a word boundary. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max).replace(/\s+\S*$/, "");
  return `${cut}…`;
}

export const cardSize = { width: 1200, height: 630 };
const inset = { x: 80, y: 72 };

function layout(card: Card, color: Palette): Node {
  const brand = div({ display: "flex", alignItems: "center", gap: 20 }, [
    card.logo
      ? {
          type: "img",
          props: {
            src: card.logo.src,
            width: (44 * card.logo.width) / card.logo.height,
            height: 44,
          },
        }
      : div({
          width: 36,
          height: 36,
          borderRadius: 9,
          backgroundColor: color.accent,
        }),
    card.site
      ? div({ fontSize: 34, fontWeight: 600, color: color.text }, card.site)
      : null,
  ]);
  const body = div(
    { display: "flex", flexDirection: "column", gap: 28, width: "100%" },
    [
      div(
        {
          fontSize: card.title.length > 32 ? 68 : 84,
          fontWeight: 700,
          lineHeight: 1.05,
          letterSpacing: "-0.02em",
          color: color.text,
        },
        clip(card.title, 60),
      ),
      card.summary
        ? div(
            { fontSize: 32, lineHeight: 1.4, color: color.muted },
            clip(card.summary, 140),
          )
        : null,
    ],
  );
  const foot = div(
    {
      display: "flex",
      paddingTop: 28,
      borderTop: `2px solid ${color.line}`,
      fontSize: 26,
      color: color.faint,
    },
    card.host ?? "",
  );
  const frame = div(
    {
      width: cardSize.width - 2 * inset.x,
      height: cardSize.height - 2 * inset.y,
      margin: `${inset.y}px ${inset.x}px`,
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
    },
    [brand, body, foot],
  );
  return div(
    {
      ...cardSize,
      display: "flex",
      backgroundColor: color.bg,
      fontFamily: "Figtree",
    },
    [frame],
  );
}

type Weight = 400 | 600 | 700;
let fonts:
  | Promise<{ name: string; data: Buffer; weight: Weight }[]>
  | undefined;

function loadFonts() {
  const face = (weight: Weight) =>
    readFile(
      require.resolve(
        `@fontsource/figtree/files/figtree-latin-${weight}-normal.woff`,
      ),
    ).then((data) => ({ name: "Figtree", data, weight }));
  fonts ??= Promise.all([face(400), face(600), face(700)]);
  return fonts;
}

/** A page's social card in the dark theme, as a PNG of 1200 by 630. */
export async function renderCard(
  card: Card,
  accent: string,
): Promise<Uint8Array> {
  const color = { ...palettes.dark, accent };
  const svg = await satori(layout(card, color) as never, {
    ...cardSize,
    fonts: await loadFonts(),
  });
  // satori draws the card's words as paths, so only a logo can need a font. The
  // system's fonts take longer to load than the card takes to draw.
  const loadSystemFonts = card.logo?.svg.includes("<text") ?? false;
  return new Resvg(svg, { font: { loadSystemFonts } }).render().asPng();
}
