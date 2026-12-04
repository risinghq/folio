import { setImmediate } from "node:timers/promises";
import { parentPort, workerData } from "node:worker_threads";

import { renderCard, type Card } from "./og.ts";

const { cards, accent } = workerData as { cards: Card[]; accent: string };
const images = await Array.fromAsync(cards, async (card) => {
  const image = await renderCard(card, accent);
  // resvg frees a card's 4 MB only when the event loop turns.
  await setImmediate();
  return image;
});
parentPort!.postMessage(images);
