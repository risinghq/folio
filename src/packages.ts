/** A command's form for pnpm, yarn and bun. */
type Forms = [pnpm: string, yarn: string, bun: string];

const managers = ["npm", "pnpm", "yarn", "bun"];

const addFlags: Record<string, Forms> = {
  "-D": ["-D", "-D", "-d"],
  "--save-dev": ["-D", "-D", "-d"],
  "-E": ["-E", "-E", "-E"],
  "--save-exact": ["-E", "-E", "-E"],
};

function install(args: string): Forms {
  if (!args) return ["pnpm install", "yarn", "bun install"];
  const isGlobal = (word: string) => word === "-g" || word === "--global";
  const words = args.split(/\s+/);
  const forms: Forms = words.some(isGlobal)
    ? ["pnpm add -g", "yarn global add", "bun add -g"]
    : ["pnpm add", "yarn add", "bun add"];
  for (const word of words.filter((each) => !isGlobal(each))) {
    const flag = addFlags[word];
    if (word.startsWith("-") && !flag)
      throw new Error(
        `folio: a \`packages\` block cannot translate \`${word}\` of "npm install ${args}"`,
      );
    for (const index of forms.keys())
      forms[index] = `${forms[index]} ${flag?.[index] ?? word}`;
  }
  return forms;
}

/** A command that differs only in how it starts. */
const startWith =
  (...starts: Forms) =>
  (args: string): Forms => {
    // npm needs `--` to hand a flag on. The others pass it without.
    const rest = args.replace(/(^|\s)-- /, "$1");
    const [pnpm, yarn, bun] = starts;
    return [`${pnpm} ${rest}`, `${yarn} ${rest}`, `${bun} ${rest}`];
  };

const commands: [RegExp, (args: string) => Forms][] = [
  [/^npm (?:install|i|add)(?: +(.+))?$/, install],
  [
    /^npm (?:uninstall|remove|rm) (.+)$/,
    startWith("pnpm remove", "yarn remove", "bun remove"),
  ],
  [/^npm run (.+)$/, startWith("pnpm run", "yarn run", "bun run")],
  [/^npm ((?:test|start)\b.*)$/, startWith("pnpm", "yarn", "bun run")],
  [
    /^npm (?:create|init) (.+)$/,
    startWith("pnpm create", "yarn create", "bun create"),
  ],
  [/^npm exec (.+)$/, startWith("pnpm exec", "yarn", "bunx")],
  [/^npx (.+)$/, startWith("pnpm dlx", "yarn dlx", "bunx")],
];

function translate(line: string): Forms {
  if (/^\s*(?:#|$)/.test(line)) return [line, line, line];
  for (const [pattern, forms] of commands) {
    const match = pattern.exec(line.trim());
    if (match) return forms(match[1] ?? "");
  }
  throw new Error(
    `folio: a \`packages\` block cannot translate "${line}". It takes npm install, uninstall, run, test, start, create and exec, and npx`,
  );
}

/** A block of npm commands, as each package manager writes it. */
export function packageCommands(
  code: string,
): { manager: string; code: string }[] {
  const lines = code.split("\n").map((line) => [line, ...translate(line)]);
  return managers.map((manager, index) => ({
    manager,
    code: lines.map((forms) => forms[index]).join("\n"),
  }));
}
