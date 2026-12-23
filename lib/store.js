import { del, list, put } from "@vercel/blob";

// The whole dashboard is one JSON document. Each save writes a new file name and
// deletes the old one, so a reader never gets a cached copy of an earlier version.
const PREFIX = "state-";

export const EMPTY = {
  rev: 0,
  notes: [],
  photos: [],
  apps: [],
  command: null,
  wakeUntil: 0,
  settings: {
    glass: "on",
    background: "photos",
    photoSeconds: 60,
    widgets: ["board", "hourly", "week"],
    appOrder: [],
    appsHidden: [],
    screensaverMinutes: 15,
    build: 2,
    countdown: { label: "", date: "" },
    calendar: { url: "" },
    news: { url: "https://www.ynet.co.il/Integration/StoryRss2.xml", source: "ynet" },
    markets: { currencies: ["USD", "EUR"], symbols: [] },
  },
};

export async function readState() {
  const { blobs } = await list({ prefix: PREFIX });
  const newestFirst = blobs.sort((a, b) => b.pathname.localeCompare(a.pathname));
  for (const [i, blob] of newestFirst.entries()) {
    const res = await fetch(blob.url, { cache: "no-store" });
    if (res.ok) {
      const saved = await res.json();
      return {
        state: { ...EMPTY, ...saved, settings: { ...EMPTY.settings, ...saved.settings } },
        old: newestFirst.slice(i + 1),
      };
    }
  }
  return { state: structuredClone(EMPTY), old: newestFirst };
}

export async function writeState(state, old) {
  state.rev = Date.now();
  await put(`${PREFIX}${state.rev}.json`, JSON.stringify(state), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  if (old.length) await del(old.map((b) => b.url));
  return state;
}

/** Every endpoint answers the same way: CORS open, never cached, key required. */
export function guard(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type, x-board-key");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return false;
  }
  const given = req.headers["x-board-key"] || req.query.key;
  if (!process.env.BOARD_KEY || given !== process.env.BOARD_KEY) {
    res.status(401).json({ error: "wrong key" });
    return false;
  }
  return true;
}
