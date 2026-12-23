// Who may do what, against the live database. Leaves one unpaired home behind, which the database clears by itself.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
const { url, key } = JSON.parse(fs.readFileSync(new URL("../public/config.json", import.meta.url)));
const call = async (name, args = {}) => {
  const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: JSON.stringify(args) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${text}`);
  return text ? JSON.parse(text) : null;
};
const no = (name, args) => assert.rejects(call(name, args), undefined, name);

test("pairing and access", async () => {
  const tv = await call("start_home"), code = await call("new_code", { token: tv });
  assert.match(code, /^\d{6}$/);
  assert.equal(await call("join_home", { code: "000000", name: "x" }), null);
  const phone = await call("join_home", { code, name: "iPhone" }), spare = await call("join_home", { code, name: "אנדרואיד" });
  await no("fetch_home", { token: "nope" });
  await no("new_code", { token: phone });
  await call("change_home", { token: phone, changes: [[["notes", "a"], { text: "שלום", at: { now: true } }], [["command"], { id: "1", action: "home", at: { now: true } }]] });
  await no("change_home", { token: phone, changes: [[["notes", "b"], { text: "x".repeat(301) }]] });
  await no("change_home", { token: phone, changes: [[["apps"], []]] });
  await Promise.all(["c", "d", "e"].map((id) => call("change_home", { token: phone, changes: [[["notes", id], { text: id, at: 1 }]] })));
  await call("change_home", { token: tv, changes: [[["on"], true], [["seen"], { now: true }]] });
  let h = await call("fetch_home", { token: phone });
  assert.deepEqual(Object.keys(h.state.notes).sort(), ["a", "c", "d", "e"], "edits made together all survive");
  assert.ok(Math.abs(h.state.notes.a.at - h.now) < 10000 && h.tv.on && Object.keys(h.members).length === 2);
  assert.equal((await call("fetch_home", { token: tv })).members, null);
  await no("save_photo", { token: phone, id: "p", data: "<script>" });
  await call("save_photo", { token: phone, id: "p1", data: "data:image/jpeg;base64,AAAA" });
  assert.equal(await call("get_photo", { token: tv, id: "p1" }), "data:image/jpeg;base64,AAAA");
  await call("remove_photo", { token: phone, id: "p1" });
  assert.equal(await call("get_photo", { token: tv, id: "p1" }), null);
  // another home sees nothing of this one
  const other = await call("start_home");
  assert.deepEqual((await call("fetch_home", { token: other })).state, {});
  // removed phones are out at once, and the channel they knew is gone
  const topic = h.topic, me = h.me;
  for (const id of Object.keys(h.members).filter((m) => m !== me)) await call("remove_device", { token: phone, id });
  await no("fetch_home", { token: spare });
  h = await call("fetch_home", { token: phone });
  assert.notEqual(h.topic, topic);
  await call("remove_device", { token: phone, id: me });
  await no("fetch_home", { token: phone });
});
test("tables and inner functions are closed", async () => {
  for (const path of ["homes", "devices", "photos", "codes"]) assert.ok((await fetch(`${url}/rest/v1/${path}`, { headers: { apikey: key } })).status >= 400);
  assert.ok((await fetch(`${url}/rest/v1/homes`, { headers: { apikey: key, "accept-profile": "app" } })).status >= 400);
  await no("add_device", { home: crypto.randomUUID(), role: "phone", name: "x" });
});
