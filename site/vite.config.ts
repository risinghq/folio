import { renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig, type Plugin } from "vite";

import { folio } from "../src/index.ts";
import { base } from "./base.ts";

const dist = fileURLToPath(new URL("dist", import.meta.url));

/**
 * The Worker serves `dist` at the host's root, so the pages go under `dist${base}`.
 * Cloudflare reads `_headers` only at the root of `dist`, so it moves there.
 */
const servedUnderBase = (): Plugin => ({
  name: "served-under-base",
  apply: "build",
  buildStart() {
    rmSync(dist, { recursive: true, force: true });
  },
  closeBundle() {
    renameSync(join(dist, base, "_headers"), join(dist, "_headers"));
  },
});

export default defineConfig({
  base,
  build: { outDir: join(dist, base) },
  plugins: [
    servedUnderBase(),
    folio({
      docs: "../docs",
      islands: "src/islands.ts",
      languages: ["en", "es"],
      versions: {
        "0.2.0": "v0.2.0",
        "0.1.0": "v0.1.0",
        "0.0.2": "v0.0.2",
        "0.0.1": "v0.0.1",
      },
    }),
  ],
});
