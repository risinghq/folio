import { describe, expect, it } from "vitest";

import { readManual } from "../src/manual.ts";

/** Reads a manual from its indexes, by file name. */
const manual = (indexes: Record<string, string>) =>
  readManual({ read: (file) => indexes[file] ?? "" });

describe("readManual", () => {
  it("reads pages in order, under the headings and items they are in", () => {
    const [section] = manual({
      "README.md":
        "# M\n\n- [`start`](start.md)\n\n## Guide\n\n- [A](./guide/a.md) `new`\n  - [B](guide/b.md)\n- More\n  - [Site](https://example.com)\n",
    });
    expect(section?.pages).toEqual([
      { slug: "start", title: "start" },
      { slug: "guide/a", title: "A" },
      { slug: "guide/b", title: "B" },
    ]);
    expect(section?.groups).toEqual([
      { items: [{ slug: "start", title: "start", items: [] }] },
      {
        title: "Guide",
        items: [
          {
            slug: "guide/a",
            title: "A",
            badge: "new",
            items: [{ slug: "guide/b", title: "B", items: [] }],
          },
          {
            title: "More",
            items: [{ href: "https://example.com", title: "Site", items: [] }],
          },
        ],
      },
    ]);
  });

  it("starts a section at a link to a folder's index", () => {
    const sections = manual({
      "README.md": "- [Start](start.md)\n- [API](api/README.md)\n",
      "api/README.md": "- [Call](call.md)\n",
    });
    expect(
      sections.map(({ folder, title, pages }) => [folder, title, pages]),
    ).toEqual([
      ["", undefined, [{ slug: "start", title: "Start" }]],
      ["api/", "API", [{ slug: "api/call", title: "Call" }]],
    ]);
  });

  it.each([
    ["a link out of the docs folder", "- [Up](../up.md)", "does not link"],
    ["an item without a link or a list", "- Words", "does not link"],
    ["a page listed twice", "- [A](a.md)\n- [B](a.md)", "lists a.md twice"],
    [
      "two pages at one address",
      "- [A](a.md)\n- [B](a/index.md)",
      "have the same address",
    ],
  ])("rejects %s", (_, index, message) => {
    expect(() => manual({ "README.md": index })).toThrow(message);
  });
});
