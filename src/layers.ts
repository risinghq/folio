export interface Layer {
  /** The layer's name, as HTML text. */
  name: string;
  /** How many blocks its plate carries. */
  parts: number;
  /** What the figure says about the layer once selected, as HTML. */
  html: string;
}

/** A plate is a square of this side, seen from above one corner. */
const side = 100;
const thickness = 6;
const inset = 10;
const gap = 5;

type Point = [x: number, y: number];

/** Projects a point of the plate, `z` above its face, onto the drawing. */
function at([x, y]: Point, z = 0): string {
  const round = (value: number) => Math.round(value * 100) / 100;
  return `${round(101 + x - y)} ${round(8 + (x + y) * 0.44 - z)}`;
}

/** A box from `a` to `b` with round corners: its front sides, then its top. */
function box(
  [x0, y0]: Point,
  [x1, y1]: Point,
  top: number,
  height: number,
  r: number,
): string {
  const base = top - height;
  // The widest points of the outline, halfway round the side corners.
  const right: Point = [x1 - r / 4, y0 + r / 4];
  const left: Point = [x0 + r / 4, y1 - r / 4];
  const sides = [
    `M${at(right, top)}L${at(right, base)}`,
    `Q${at([x1, y0 + r / 2], base)} ${at([x1, y0 + r], base)}`,
    `L${at([x1, y1 - r], base)}Q${at([x1, y1], base)} ${at([x1 - r, y1], base)}`,
    `L${at([x0 + r, y1], base)}`,
    `Q${at([x0 + r / 2, y1], base)} ${at(left, base)}L${at(left, top)}Z`,
  ];
  const face = [
    `M${at([x0 + r, y0], top)}L${at([x1 - r, y0], top)}`,
    `Q${at([x1, y0], top)} ${at([x1, y0 + r], top)}`,
    `L${at([x1, y1 - r], top)}Q${at([x1, y1], top)} ${at([x1 - r, y1], top)}`,
    `L${at([x0 + r, y1], top)}Q${at([x0, y1], top)} ${at([x0, y1 - r], top)}`,
    `L${at([x0, y0 + r], top)}Q${at([x0, y0], top)} ${at([x0 + r, y0], top)}Z`,
  ];
  return `<path class="side" d="${sides.join("")}"/><path d="${face.join("")}"/>`;
}

/** The blocks of a plate, in rows from the back to the front. */
function blocks(parts: number): string {
  const rows = Math.round(Math.sqrt(parts));
  const span = side - 2 * inset;
  const size = (count: number) => (span - gap * (count - 1)) / count;
  let html = "";
  for (let row = 0; row < rows; row++) {
    const columns =
      Math.floor(((row + 1) * parts) / rows) - Math.floor((row * parts) / rows);
    const [width, depth] = [size(columns), size(rows)];
    const y = inset + row * (depth + gap);
    for (let column = 0; column < columns; column++) {
      const x = inset + column * (width + gap);
      html += box([x, y], [x + width, y + depth], 5, 5, 4);
    }
  }
  return html;
}

function plate(parts: number): string {
  return `<svg viewBox="0 0 202 104" aria-hidden="true">${box([0, 0], [side, side], 0, thickness, 10)}<g>${blocks(parts)}</g></svg>`;
}

/**
 * A stack of plates, the first on top. Each layer is a radio, its label with
 * the plate, and its text, so selecting one needs no script.
 */
export function layerStack(
  id: string,
  title: string,
  fallbackName: string,
  layers: Layer[],
): string {
  const items = layers.map(({ name, parts, html }, index) => {
    const input = `${id}-${index}`;
    const order = `style="--row:${index + 1}"`;
    return `<input type="radio" name="${id}" id="${input}" ${order}${index === 0 ? " checked" : ""}><label for="${input}" ${order}>${plate(parts)}<span>${name}</span></label><div class="layer">${html}</div>`;
  });
  const caption = title
    ? `<p class="layers-title" id="${id}">${title}</p>`
    : "";
  const name = title
    ? `aria-labelledby="${id}"`
    : `aria-label="${fallbackName}"`;
  return `<div class="layers" role="radiogroup" ${name} style="--layers:${layers.length}">${caption}${items.join("")}</div>\n`;
}
