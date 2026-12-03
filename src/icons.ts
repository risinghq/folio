import { readFile } from "node:fs/promises";
import { extname } from "node:path";

import { Resvg } from "@resvg/resvg-js";
import { imageSize } from "image-size";

import type { Accent } from "./theme.ts";

/** A file the site serves at its base. */
export interface IconFile {
  file: string;
  type: string;
  body: string | Buffer;
  /** The attributes of its `<link>` besides `href`. */
  link: string;
}

/** The project's logo, read once per build. */
export interface Logo {
  svg: string;
  width: number;
  height: number;
}

/**
 * The header's brand mark as the tab icon, in the theme's accent. A browser
 * colors it by its own color scheme, since an icon cannot read the page's
 * chosen theme.
 */
const mark = ({ light, dark }: Accent) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18"><style>rect{fill:${dark}}@media (prefers-color-scheme:light){rect{fill:${light}}}</style><rect width="18" height="18" rx="5"/></svg>
`;

export async function readLogo(path: string): Promise<Logo> {
  if (extname(path).toLowerCase() !== ".svg")
    throw new Error(`folio: logo must be an SVG file, got ${path}`);
  const svg = await readFile(path, "utf8");
  const { width, height } = imageSize(Buffer.from(svg));
  if (!width || !height)
    throw new Error(`folio: logo ${path} has no viewBox or size`);
  return { svg, width, height };
}

/** The logo as a `data:` URI, for an `<img>` that cannot fetch a file. */
export function logoUri(logo: Logo): string {
  return `data:image/svg+xml;base64,${Buffer.from(logo.svg).toString("base64")}`;
}

/** The logo centred on a transparent square of `size` pixels, as a PNG. */
function square(logo: Logo, size: number): Buffer {
  const frame = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><image href="${logoUri(logo)}" width="${size}" height="${size}"/></svg>`;
  return new Resvg(frame).render().asPng();
}

/**
 * One PNG in an ICO container. Every browser since Internet Explorer 11 reads
 * PNG entries, and crawlers that ignore `<link rel="icon">` ask for
 * `/favicon.ico`.
 */
function ico(png: Buffer, size: number): Buffer {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head.writeUInt8(size, 6);
  head.writeUInt8(size, 7);
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(head.length, 18);
  return Buffer.concat([head, png]);
}

/** The tab and home-screen icons: the logo, or the accent square without one. */
export function iconFiles(logo: Logo | undefined, accent: Accent): IconFile[] {
  const svg = { file: "favicon.svg", type: "image/svg+xml" };
  const vector = 'rel="icon" type="image/svg+xml"';
  if (!logo) return [{ ...svg, body: mark(accent), link: vector }];
  return [
    {
      file: "favicon.ico",
      type: "image/x-icon",
      body: ico(square(logo, 32), 32),
      link: 'rel="icon" sizes="32x32"',
    },
    { ...svg, body: logo.svg, link: vector },
    {
      file: "apple-touch-icon.png",
      type: "image/png",
      body: square(logo, 180),
      link: 'rel="apple-touch-icon"',
    },
  ];
}

/** The head tags that link the icons `iconFiles` writes. */
export function iconLinks(base: string, files: IconFile[]): string {
  return files
    .map(({ file, link }) => `<link ${link} href="${base}${file}">`)
    .join("\n");
}
