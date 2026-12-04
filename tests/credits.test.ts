import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { byline, creditsOf } from "../src/credits.ts";
import { english, languageOf } from "../src/text.ts";

const repository = "https://github.com/o/r";
const ana = { name: "Ana", email: "7+ana-r@users.noreply.github.com" };
const ben = { name: "Ben", email: "ben@example.com" };

describe("the people a page credits", () => {
  it("are its committers, linked to GitHub where git names the account", () => {
    expect(creditsOf([], [ana, ben], { authors: {}, repository })).toEqual([
      {
        name: "Ana",
        url: "https://github.com/ana-r",
        avatar: "https://avatars.githubusercontent.com/u/7?s=64",
      },
      { name: "Ben" },
    ]);
  });

  it("are those its frontmatter names, in that order", () => {
    const credits = creditsOf(["cy", "Ben"], [ana, ben], {
      authors: { Ben: { name: "Benjamin", url: "https://ben.example" } },
      repository,
    });
    expect(credits).toMatchObject([
      { name: "cy", url: "https://github.com/cy" },
      { name: "Benjamin", url: "https://ben.example" },
    ]);
  });

  it("are nobody when the site credits nobody", () => {
    expect(creditsOf(["cy"], [ana], { authors: false })).toEqual([]);
  });
});

describe("a byline", () => {
  it("joins the names as the language does and counts the ones past five", () => {
    const credits = [..."ABCDEFG"].map((name) => ({ name }));
    const html = byline(credits, undefined, "/commits", languageOf("es"));
    const names = JSDOM.fragment(html).querySelector(".byline-names");
    expect(names?.textContent).toBe("A, B, C, D, E y 2 más");
    expect(names?.querySelector("a")?.getAttribute("href")).toBe("/commits");
  });

  it("is absent when git knows neither a writer nor a date", () => {
    expect(byline([], undefined, undefined, english)).toBe("");
  });
});
