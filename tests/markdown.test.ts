import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { renderPage } from "../src/markdown.ts";

const markdown = readFileSync(
  new URL("fixture/docs/getting-started.md", import.meta.url),
  "utf8",
);
const context = {
  pages: new Map([
    ["getting-started", "getting-started"],
    ["create-thing", "create-thing"],
  ]),
  pageUrl: (slug: string) => `/base/docs/${slug}`,
  homeUrl: () => "/base/",
  sourceUrl: (file: string) =>
    `https://github.com/o/r/blob/master/docs/${file}`,
  fileUrl: (file: string) => `/base/docs/${file}`,
  siteUrl: (path: string) => `/base/${path}`,
  hasFile: (file: string) => file === "changelog.md",
};
const page = await renderPage(markdown, context);

describe("renderPage", () => {
  it("takes the title and summary from the page and leaves h1 out of the body", () => {
    expect(page.title).toBe("Getting started");
    expect(page.summary).toBe(
      "Install it with npm. See createThing and the changelog.",
    );
    expect(page.html).not.toContain("<h1");
  });

  it("gives repeated headings unique ids", () => {
    expect(page.headings).toEqual([
      { id: "options", title: "Options", depth: 2 },
      { id: "options-1", title: "Options", depth: 2 },
      { id: "deep", title: "Deep", depth: 3 },
    ]);
    expect(page.html).toContain('<h2 id="options-1">');
  });

  it("gives headings inside containers and headings of symbols their own ids", async () => {
    const { html } = await renderPage(
      "# T\n\n> ## Use\n\n## Use\n\n## `>`\n",
      context,
    );
    const ids = [...html.matchAll(/<h2 id="([^"]*)"/g)].map(([, id]) => id);
    expect(ids).toEqual(["use-1", "use", "section"]);
  });

  it("routes page links and sends other .md links to the source", () => {
    expect(page.html).toContain('href="/base/docs/create-thing#options"');
    expect(page.html).toContain(
      'href="https://github.com/o/r/blob/master/docs/changelog.md"',
    );
  });

  it("highlights code with a copy button", () => {
    expect(page.html).toMatch(
      /<figure class="code"><figcaption><span>ts<\/span><button class="copy"[^>]*>Copy<\/button><\/figcaption><pre/,
    );
  });

  it("wraps tables and places islands", () => {
    expect(page.html).toContain('<div class="table"><table>');
    expect(page.islands).toEqual(["counter"]);
    expect(page.html).toContain(
      '<div class="island" data-island="counter"></div>',
    );
  });

  it("serves a docs folder image and leaves a remote one alone", async () => {
    const shown = await renderPage(
      "# T\n\n![Shot](./images/shot.png) ![Badge](https://x.dev/b.svg)",
      context,
    );
    expect(shown.files).toEqual(["images/shot.png"]);
    expect(shown.html).toContain(
      '<img src="/base/docs/images/shot.png" alt="Shot" loading="lazy">',
    );
    expect(shown.html).toContain('src="https://x.dev/b.svg"');
  });

  it("turns a paragraph of links into buttons only on the home page", async () => {
    const source = "# T\n\n[Start](getting-started.md)\n[Repo](https://x.dev)";
    const home = await renderPage(source, { ...context, actions: true });
    expect(home.html).toContain(
      '<p class="actions"><a class="btn btn-primary" href="/base/docs/getting-started">Start</a>',
    );
    expect(home.html).toContain(
      '<a class="btn btn-ghost" href="https://x.dev" rel="noreferrer">Repo</a>',
    );
    expect((await renderPage(source, context)).html).not.toContain("btn");
  });
});

describe("code blocks", () => {
  const lines = (html: string) =>
    [...html.matchAll(/<span class="line([^"]*)">/g)].map((match) =>
      (match[1] ?? "").trim(),
    );

  it("highlights a language outside the browser highlighter's four", async () => {
    const { html } = await renderPage(
      "# T\n\n```python\ndef f():\n    return 1\n```",
      context,
    );
    expect(html).toContain("<span>python</span>");
    expect(html).toMatch(/style="color:var\(--code-keyword\)">def</);
  });

  it("renders an unknown language as plain text", async () => {
    const { html } = await renderPage("# T\n\n```nope\na < b\n```", context);
    expect(html).toContain("<span>nope</span>");
    expect(html).toContain("a &#x3C; b");
  });

  it("marks the lines a {1,3} range names", async () => {
    const { html } = await renderPage(
      "# T\n\n```ts{1,3} [a.ts]\nconst a = 1;\nconst b = 2;\nconst c = 3;\n```",
      context,
    );
    expect(html).toContain("<span>a.ts</span>");
    expect(lines(html)).toEqual(["highlighted", "", "highlighted"]);
  });

  it("marks diff and focus comments and drops the comments", async () => {
    const { html } = await renderPage(
      [
        "# T",
        "",
        "```js",
        "old(); // [!code --]",
        "next(); // [!code ++]",
        "keep(); // [!code focus]",
        "```",
      ].join("\n"),
      context,
    );
    expect(lines(html)).toEqual(["diff remove", "diff add", "focused"]);
    expect(html).not.toContain("[!code");
  });

  it("keeps an empty line's height", async () => {
    const { html } = await renderPage("# T\n\n```ts\na\n\nb\n```", context);
    expect(html).toContain('<span class="line"><wbr></span>');
  });

  it("turns a code group into radio tabs with the first checked", async () => {
    const { html } = await renderPage(
      [
        "# T",
        "",
        "::: code-group",
        "```sh [npm]",
        "npm i folio",
        "```",
        "",
        "```sh [bun]",
        "bun add folio",
        "```",
        ":::",
        "",
        "::: code-group",
        "```sh [pnpm]",
        "pnpm add folio",
        "```",
        ":::",
      ].join("\n"),
      context,
    );
    const tabs = [
      ...html.matchAll(
        /<input type="radio" name="([\w-]+)" id="([\w-]+)"( checked)?><label for="\2">([^<]+)<\/label><figure class="code">/g,
      ),
    ].map((match) => [match[1], match[3] ? "checked" : "", match[4]]);
    expect(tabs).toEqual([
      ["code-group-1", "checked", "npm"],
      ["code-group-1", "", "bun"],
      ["code-group-2", "checked", "pnpm"],
    ]);
    expect(html).not.toContain(":::");
  });

  it.each([
    ["layers", "No list.", "`::: layers` holds no list"],
    ["layers", "- **App.** Yours.\n- Plain", 'name in bold: "Plain"'],
    ["tabs", "- Plain", 'name in bold: "Plain"'],
    ["cards", "- Plain", 'starts with a link: "Plain"'],
    ["steps", "- Plain", "holds no numbered list"],
  ])("refuses %s made of %j", async (kind, body, message) => {
    const source = `# T\n\n::: ${kind}\n\n${body}\n\n:::`;
    await expect(renderPage(source, context)).rejects.toThrow(message);
  });

  it("makes tabs and cards from lists, with the markdown each item holds", async () => {
    const { html } = await renderPage(
      [
        "# T",
        "",
        ":::: tabs",
        "",
        "- **App:** Open it.",
        "- **API**",
        "",
        "  ::: tip",
        "  Send a `POST`.",
        "  :::",
        "",
        "::::",
        "",
        "::: cards",
        "",
        "- [Start](getting-started.md): The **first** page.",
        "",
        ":::",
      ].join("\n"),
      context,
    );
    expect(html).toContain(
      '>App</label><div class="tab"><p>Open it.</p>\n</div>',
    );
    expect(html).toMatch(/>API<\/label><div class="tab"><div class="callout"/);
    expect(html).toContain(
      '<li><a href="/base/docs/getting-started">Start</a><p>The <strong>first</strong> page.</p>\n</li>',
    );
  });

  it("translates npm commands for each package manager", async () => {
    const commands = async (code: string) => {
      const { html } = await renderPage(
        `# T\n\n\`\`\`sh packages\n${code}\n\`\`\``,
        context,
      );
      return [...html.matchAll(/<code[^>]*>(.*?)<\/code>/gs)].map((match) =>
        (match[1] ?? "").replace(/<[^>]+>/g, ""),
      );
    };
    await expect(commands("npm install -D vite\nnpm run dev")).resolves.toEqual(
      [
        "npm install -D vite\nnpm run dev",
        "pnpm add -D vite\npnpm run dev",
        "yarn add -D vite\nyarn run dev",
        "bun add -d vite\nbun run dev",
      ],
    );
    await expect(commands("npm create vite@latest -- --yes")).resolves.toEqual([
      "npm create vite@latest -- --yes",
      "pnpm create vite@latest --yes",
      "yarn create vite@latest --yes",
      "bun create vite@latest --yes",
    ]);
    await expect(commands("npm publish")).rejects.toThrow(
      'cannot translate "npm publish"',
    );
  });

  it("numbers footnotes in the order the page cites them", async () => {
    const { html } = await renderPage(
      "# T\n\n[^a]: First written.\n[^b]: First cited.\n[^c]: Never cited.\n\nOne.[^b] Two.[^a] Again.[^b] Not a note: [^d].",
      context,
    );
    const marks = [...html.matchAll(/<sup>.*?(\d)<\/a><\/sup>/g)];
    expect(marks.map((mark) => mark[1])).toEqual(["1", "2", "1"]);
    expect(html).toContain("[^d]");
    expect(html).toMatch(/id="fn-1"><p>First cited\..*id="fn-2"><p>First wri/s);
    expect(html).not.toContain("Never cited");
  });

  it("reads a page's layout and refuses an unknown one", async () => {
    const withLayout = (layout: string) =>
      renderPage(
        `---\nlayout: ${layout}\n---\n\n# T\n\n[Start](getting-started.md)`,
        context,
      );
    await expect(withLayout("wide")).resolves.toMatchObject({
      layout: "wide",
      html: expect.not.stringContaining('class="actions"'),
    });
    await expect(withLayout("home")).resolves.toMatchObject({
      layout: "home",
      html: expect.stringContaining('class="actions"'),
    });
    await expect(withLayout("splash")).rejects.toThrow("Use home or wide");
  });

  it("keeps a container shown inside a longer fence as code", async () => {
    const { html } = await renderPage(
      "# T\n\n`::: code-group` shows tabs.\n\n````md\n::: code-group\n\n```sh\nnpm i\n```\n\n:::\n````\n\nAfter.",
      context,
    );
    expect(html).toContain("<p><code>::: code-group</code> shows tabs.</p>");
    expect(html).not.toContain('class="code-group"');
    expect(html.match(/<figure class="code">/g)).toHaveLength(1);
    expect(html).toContain("<p>After.</p>");
  });

  it("highlights code inside an alert", async () => {
    const { html } = await renderPage(
      "# T\n\n> [!TIP]\n> Run:\n>\n> ```sh\n> bun add folio\n> ```",
      context,
    );
    expect(html).toContain('data-kind="tip"');
    expect(html).toContain('<figure class="code">');
  });
});

const nested = await renderPage(
  readFileSync(
    new URL("fixture/docs/guide/writing.md", import.meta.url),
    "utf8",
  ),
  {
    ...context,
    pages: new Map([...context.pages, ["guide/writing", "guide/writing"]]),
    sourceUrl: (file: string) => `source:${file}`,
    hasFile: (file: string) => file === "../vite.config.ts",
    slug: "guide/writing",
  },
);
const hrefs = [...nested.html.matchAll(/href="([^"]+)"/g)].map(
  (match) => match[1],
);

describe("a page in a folder", () => {
  it("takes its title and summary from frontmatter and does not show it", () => {
    expect(nested.title).toBe("Writing pages");
    expect(nested.summary).toBe(
      "How a page in a folder links, warns and labels code.",
    );
    expect(nested.html).not.toContain("outline");
  });

  it("resolves relative links from its folder and root links from the docs folder", () => {
    expect(hrefs).toEqual([
      "/base/docs/getting-started",
      "/base/docs/create-thing#options",
      "source:../vite.config.ts",
      "/base/docs/create-thing",
    ]);
  });

  it("serves an image from a parent folder", () => {
    expect(nested.files).toEqual(["images/shot.svg"]);
  });

  it("turns alerts and containers into callouts and keeps a plain quote", () => {
    const callouts = [
      ...nested.html.matchAll(/class="callout" data-kind="([a-z]+)"/g),
    ].map((match) => match[1]);
    expect(callouts).toEqual(["warning", "tip", "details"]);
    expect(nested.html).toContain('<p class="callout-title">Keep it short</p>');
    expect(nested.html).toContain("<blockquote>\n<p>A plain quote.</p>");
    expect(nested.html).not.toMatch(/\[!WARNING\]|:::/);
  });

  it("labels a code block with its file name", () => {
    expect(nested.html).toMatch(/<figcaption><span>vite\.config\.ts<\/span>/);
    expect(nested.html).toContain("export");
  });

  it("renders a container's title as inline markdown", async () => {
    const { html } = await renderPage(
      "# T\n\n::: tip `skipLibCheck` & *more*\nBody.\n:::",
      context,
    );
    const title = /<p class="callout-title">(.*?)<\/p>/.exec(html)?.[1];
    expect(title).toBe("<code>skipLibCheck</code> &amp; <em>more</em>");
  });

  it("leaves an unknown container as text", async () => {
    const { html } = await renderPage(
      "# T\n\n::: unknown\nBody.\n:::",
      context,
    );
    expect(html).not.toContain("callout");
    expect(html).toContain("Body.");
  });

  it("prefers the page's heading to a frontmatter title", async () => {
    const { title, summary } = await renderPage(
      "---\ntitle: Meta\n---\n\n# Heading\n\nText.",
      context,
    );
    expect(title).toBe("Heading");
    expect(summary).toBe("Text.");
  });
});
