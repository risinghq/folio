// A fence may open a list item or a quote. Backticks after the opening ones make it inline code.
const fenceLine =
  /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}(?!.*`)|~{3,})[ \t]*(.*)$/;

/**
 * Replaces each line that is only the comment `name`, such as
 * `<!-- pages -->`, with markdown under the same indent. A line inside a code
 * fence stays as written.
 */
export function replaceComments(
  markdown: string,
  name: string,
  replace: (argument: string) => string,
): string {
  const comment = new RegExp(
    `^([ \\t]*)<!--\\s*${name}(?:\\s+(\\S+))?\\s*-->\\s*$`,
  );
  if (!new RegExp(`<!--\\s*${name}\\b`).test(markdown)) return markdown;
  let fence = "";
  return markdown
    .split("\n")
    .map((line) => {
      const [, marks = "", words = ""] = fenceLine.exec(line) ?? [];
      if (!fence) fence = marks;
      else if (marks.startsWith(fence) && !words.trim()) fence = "";
      const match = fence ? null : comment.exec(line);
      if (!match) return line;
      const [, indent = "", argument = ""] = match;
      return replace(argument).replace(/^(?=.)/gm, () => indent);
    })
    .join("\n");
}
