import MiniSearch from "minisearch";
import { describe, expect, it } from "vitest";

import { renderPage } from "../src/markdown.ts";
import { indexOptions, type SearchSection } from "../src/search-options.ts";
import { pageSections } from "../src/search.ts";

const context = {
  pages: new Map<string, string>(),
  pageUrl: (slug: string) => `/docs/${slug}`,
  homeUrl: () => "/",
  sourceUrl: (file: string) => file,
  fileUrl: (file: string) => `/docs/${file}`,
  siteUrl: (path: string) => `/${path}`,
  hasFile: () => false,
};

const source = `# Motion

Animate an element when its props or layout change.

## Gestures

Hover & press start a gesture.

### Drag

Drag an element with \`drag\`:

\`\`\`ts [drag.ts]
drag(box);
\`\`\`

## Layout

Boxes slide to their new place.
`;

const sections = pageSections(
  await renderPage(source, context),
  "/docs/motion",
);

describe("pageSections", () => {
  it("splits a page at each ## and ### heading, under the headings above it", () => {
    expect(
      sections.map(({ id, title, trail }) => ({ id, title, trail })),
    ).toEqual([
      { id: "/docs/motion", title: "Motion", trail: "" },
      { id: "/docs/motion#gestures", title: "Gestures", trail: "Motion" },
      { id: "/docs/motion#drag", title: "Drag", trail: "Motion › Gestures" },
      { id: "/docs/motion#layout", title: "Layout", trail: "Motion" },
    ]);
  });

  it("keeps the text a reader sees: code, not the Copy button or caption", () => {
    expect(sections[1]?.text).toBe("Hover & press start a gesture.");
    expect(sections[2]?.text).toBe("Drag an element with drag: drag(box);");
  });
});

describe("the index", () => {
  const search = new MiniSearch<SearchSection>(indexOptions);
  search.addAll(sections);
  const loaded = MiniSearch.loadJSON<SearchSection>(
    JSON.stringify(search),
    indexOptions,
  );
  const first = (query: string) => loaded.search(query)[0]?.id as string;

  it("ranks a heading match above a match in the text", () => {
    expect(first("layout")).toBe("/docs/motion#layout");
  });

  it("finds a word from its start and through a typo", () => {
    expect(first("gestu")).toBe("/docs/motion#gestures");
    expect(first("animte")).toBe("/docs/motion");
  });
});
