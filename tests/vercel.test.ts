import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "vite";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { folio } from "../src/index.ts";

interface Route {
  src?: string;
  has?: unknown[];
  dest?: string;
  status?: number;
}

const project = mkdtempSync(join(tmpdir(), "folio-vercel-"));
const output = join(project, ".vercel/output");
let routes: Route[];

beforeAll(async () => {
  vi.stubEnv("VERCEL", "1");
  // Vercel reads its output from the folder the build command runs in.
  vi.spyOn(process, "cwd").mockReturnValue(project);
  await build({
    root: fileURLToPath(new URL("fixture", import.meta.url)),
    base: "/site/",
    logLevel: "silent",
    build: { outDir: join(project, ".folio"), emptyOutDir: true },
    plugins: [folio({ title: "Fixture", islands: "src/islands.ts" })],
  });
  routes = JSON.parse(readFileSync(join(output, "config.json"), "utf8")).routes;
}, 60_000);

afterAll(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(project, { recursive: true, force: true });
});

/** The file the first matching route serves. */
function served(path: string, markdown = false): string | undefined {
  const route = routes.find(
    ({ src, dest, has }) =>
      src && dest && Boolean(has) === markdown && new RegExp(src).test(path),
  );
  return route && path.replace(new RegExp(route.src!), route.dest!);
}

it.each([
  ["/site/docs/getting-started", false, "/site/docs/getting-started.html"],
  ["/site/docs/guide/writing/", false, "/site/docs/guide/writing.html"],
  ["/site/docs/guide/writing", true, "/site/docs/guide/writing.md"],
  ["/site/", true, "/site/index.md"],
  ["/site/docs/no-such-page", false, "/site/404.html"],
])("serves %s (markdown: %s) from %s", (path, markdown, file) => {
  expect(served(path, markdown)).toBe(file);
  expect(existsSync(join(output, "static", file))).toBe(true);
});
