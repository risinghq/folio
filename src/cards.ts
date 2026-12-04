import { once } from "node:events";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

import type { Card } from "./og.ts";

// A thread takes as long to start as it takes to draw about 16 cards.
const worthAThread = 16;
const maxThreads = Math.min(4, availableParallelism());

// The build runs as JavaScript and the tests as TypeScript.
const worker = new URL(
  `./card-worker${import.meta.url.endsWith(".ts") ? ".ts" : ".js"}`,
  import.meta.url,
);

async function renderShare(cards: Card[], accent: string) {
  const thread = new Worker(worker, { workerData: { cards, accent } });
  const [images] = (await once(thread, "message")) as [Uint8Array[]];
  return images;
}

/** The PNG of each card, in order. */
export async function renderCards(
  cards: Card[],
  accent: string,
): Promise<Uint8Array[]> {
  const threads = Math.min(maxThreads, Math.ceil(cards.length / worthAThread));
  const size = Math.ceil(cards.length / threads);
  const shares = Array.from({ length: threads }, (_, at) =>
    renderShare(cards.slice(at * size, (at + 1) * size), accent),
  );
  return (await Promise.all(shares)).flat();
}
