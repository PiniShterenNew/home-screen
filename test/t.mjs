// A stand-in phone for checks on the box: node t.mjs join <code> | p <action> [value] [wait ms] ... | st | note <id> <text> | del <id> | bye
import fs from "node:fs";
import { RealtimeClient } from "@supabase/realtime-js";
const { url, key } = JSON.parse(fs.readFileSync(new URL("../public/config.json", import.meta.url))), F = new URL(".token", import.meta.url);
const rpc = async (n, a = {}) => { const r = await fetch(`${url}/rest/v1/rpc/${n}`, { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: JSON.stringify(a) }); const t = await r.text(); if (!r.ok) throw Error(t); return t ? JSON.parse(t) : null; };
const [, , k, ...a] = process.argv;
if (k === "join") { const t = await rpc("join_home", { code: a[0], name: "בדיקה" }); if (!t) throw Error("wrong code"); fs.writeFileSync(F, t); console.log("joined"); process.exit(); }
const token = fs.readFileSync(F, "utf8"), h = await rpc("fetch_home", { token });
if (k === "st") { const { apps, playing, ...tv } = h.tv; if (playing?.art) playing.art = playing.art.length; console.log(JSON.stringify({ ...tv, playing, age: h.now - tv.seen })); }
if (k === "note") await rpc("change_home", { token, changes: [[["notes", a[0]], { text: a[1], at: Date.now(), by: a[2] ?? "" }]] });
if (k === "del") await rpc("change_home", { token, changes: [[["notes", a[0]], null]] });
if (k === "bye") { await rpc("remove_device", { token, id: h.me }); fs.unlinkSync(F); }
if (k === "p") {
  const c = new RealtimeClient(url.replace("http", "ws") + "/realtime/v1", { params: { apikey: key } }), ch = c.channel(h.topic);
  await new Promise((ok) => ch.subscribe((s) => s === "SUBSCRIBED" && ok()));
  for (const step of a.join("\u0001").split("\u0001+\u0001")) { const [action, value, wait] = step.split("\u0001"); await ch.send({ type: "broadcast", event: "press", payload: { action, ...(value ? { value } : {}) } }); await new Promise((r) => setTimeout(r, +(wait ?? 200))); }
  c.disconnect();
}
process.exit();
