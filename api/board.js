import { guard, readState } from "../lib/store.js";

// Kept so an older screen build keeps showing notes.
export default async function handler(req, res) {
  if (!guard(req, res)) return;
  res.status(200).json({ notes: (await readState()).state.notes });
}
