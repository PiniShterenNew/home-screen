import { RealtimeClient, type RealtimeChannel } from "@supabase/realtime-js";
import { useEffect, useState } from "react";
import type { Frame } from "../shared/frame";
import { DEFAULTS, settingsOf, type HomeState, type Note, type Settings, type TvStatus } from "../shared/model";

/** A device counts as on while it reported in the last two minutes. */
const FRESH = 130_000;
export interface Member { name: string; at: number }
export interface Data {
  phase: "loading" | "pairing" | "ready" | "failed";
  state: HomeState; tv: TvStatus; members: Record<string, Member>; me: string;
  photos: Record<string, string>; connected: boolean; waiting: Record<string, Note>;
}
let data: Data = { phase: "loading", state: {}, tv: {}, members: {}, me: "", photos: {}, connected: false, waiting: read("waiting", {}) };
let config: { url: string; key: string }, realtime: RealtimeClient, channel: RealtimeChannel | null = null;
let token = "", topic = "", offset = 0;
const listeners = new Set<() => void>();
const change = (part: Partial<Data>) => { data = { ...data, ...part }; listeners.forEach((l) => l()); };
function read<T>(key: string, fallback: T): T { try { return JSON.parse(localStorage.getItem(key)!) ?? fallback; } catch { return fallback; } }
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };

export function useStore(): Data {
  const [, redraw] = useState(0);
  useEffect(() => { const l = () => redraw((n) => n + 1); listeners.add(l); const t = setInterval(l, 15_000); return () => { listeners.delete(l); clearInterval(t); }; }, []);
  return data;
}
export const now = () => Date.now() + offset;
/** The box is awake and can be reached, also while its screen is off. */
export const isUp = (d: Data) => !!d.tv.on && !!d.tv.seen && now() - d.tv.seen < FRESH;
export const isOn = (d: Data) => isUp(d) && !d.state.command?.off;

class Refused extends Error { constructor(readonly code: string) { super(code); } }
/** Calls a database function. Throws Refused when the server said no, anything else when it was not reached. */
async function rpc<T>(name: string, args: object = {}): Promise<T> {
  const r = await fetch(`${config.url}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: config.key, "content-type": "application/json" }, body: JSON.stringify(args) });
  if (r.status >= 500) throw new Error(String(r.status));
  const body = await r.text(), value = body ? JSON.parse(body) : null;
  if (!r.ok) throw new Refused(value?.code ?? String(r.status));
  return value;
}

export async function start() {
  try {
    config = await (await fetch("/config.json")).json();
    realtime = new RealtimeClient(config.url.replace("http", "ws") + "/realtime/v1", { params: { apikey: config.key } });
    addEventListener("offline", () => change({ connected: false }));
    addEventListener("online", listen);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) listen(); });
    token = read("token", "");
    // the television's QR code opens the site with the code in the address
    const code = location.hash.match(/^#(\d{6})$/)?.[1];
    if (location.hash) history.replaceState(null, "", location.pathname);
    if (token) await load(); else if (!code || !(await join(code).catch(() => false))) change({ phase: "pairing" });
  } catch { change({ phase: "failed" }); }
}
function leave() {
  // removed from another phone, or the box was reset
  write("token", "");
  token = topic = "";
  if (channel) realtime.removeChannel(channel);
  channel = null;
  queue = [];
  change({ phase: "pairing", state: {}, tv: {}, photos: {} });
}
interface Home { state: HomeState; tv: TvStatus; members: Record<string, Member>; me: string; topic: string; now: number }
async function load() {
  if (!token) return;
  try {
    const home = await rpc<Home>("fetch_home", { token });
    offset = home.now - Date.now();
    write("home", home);
    show(home);
    if (home.topic !== topic) { topic = home.topic; listen(true); }
  } catch (e) {
    if (e instanceof Refused) return leave();
    // no network: open with what was last seen
    const home = read<Home | null>("home", null);
    if (data.phase === "loading") { if (!home) throw e; show(home); }
    setTimeout(listen, 5000);
  }
}
function show(home: Partial<Home>) {
  server = home.state ?? server;
  change({ phase: "ready", state: overlay(), tv: { ...data.tv, ...home.tv }, members: home.members ?? data.members, me: home.me ?? data.me });
  loadPhotos();
}
/** Joins the home's channel; every join ends with a full copy, so nothing said meanwhile is missed. */
function listen(again: unknown = false) {
  if (!token) return;
  if (!topic) { load(); return; }
  if (channel && again !== true) { load(); if (channel.state === "joined") { change({ connected: navigator.onLine }); send(); return; } }
  if (channel) realtime.removeChannel(channel);
  const mine = (channel = realtime.channel(topic));
  mine.on("broadcast", { event: "changed" }, ({ payload }) => { if (payload.fetch) load(); else show(payload); })
    .subscribe((status) => {
      if (mine !== channel) return;
      const on = status === "SUBSCRIBED";
      change({ connected: on });
      if (on) { load(); send(); sendWaiting(); }
    });
}
async function loadPhotos() {
  for (const id of Object.keys(data.state.photos ?? {})) {
    if (data.photos[id]) continue;
    const picture = await rpc<string | null>("get_photo", { token, id }).catch(() => null);
    if (picture) change({ photos: { ...data.photos, [id]: picture } });
  }
}

/* ---------- changes: shown at once, sent in order, one request at a time ---------- */
type Change = [path: string[], value: unknown];
interface Job { changes: Change[]; done: () => void }
let server: HomeState = {}, queue: Job[] = [], busy = false;
function put(doc: any, [path, value]: Change): any {
  const [key, ...rest] = path, next = { ...(doc ?? {}) };
  if (rest.length) next[key] = put(next[key], [rest, value]);
  else if (value === null) delete next[key];
  else next[key] = value;
  return next;
}
const overlay = () => queue.flatMap((j) => j.changes).reduce(put, server) as HomeState;
function save(changes: Change[]): Promise<void> {
  return new Promise((done) => {
    queue.push({ changes, done });
    change({ state: overlay() });
    send();
  });
}
async function send() {
  if (busy || !queue.length || !token || !data.connected) return;
  busy = true;
  const job = queue[0];
  try {
    await rpc("change_home", { token, changes: job.changes });
    server = job.changes.reduce(put, server) as HomeState;
  } catch (e) {
    // not reached: the change waits for the network
    if (!(e instanceof Refused)) { busy = false; setTimeout(send, 3000); return; }
  }
  busy = false;
  queue = queue.filter((j) => j !== job);
  job.done();
  change({ state: overlay() });
  send();
}

export async function join(code: string): Promise<boolean> {
  const name = /iPhone|iPad/.test(navigator.userAgent) ? "iPhone" : /Android/.test(navigator.userAgent) ? "אנדרואיד" : "מחשב";
  const given = await rpc<string | null>("join_home", { code, name });
  if (!given) return false;
  token = given;
  write("token", token);
  await load();
  return true;
}

/** The name written under this phone's notes. */
export const myName = () => read("name", "");
export const setMyName = (name: string) => write("name", name.trim());

/* Notes are kept on the phone until the server has them, so one written on the stairs is not lost. */
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export function addNote(text: string, until: number | null) {
  const by = myName(), waiting = { ...data.waiting, [newId()]: { text, at: now(), ...(until ? { until } : {}), ...(by ? { by } : {}) } };
  write("waiting", waiting);
  change({ waiting });
  sendWaiting();
}
const sending = new Set<string>();
function sendWaiting() {
  if (!token) return;
  for (const [id, note] of Object.entries(data.waiting)) {
    if (sending.has(id)) continue;
    sending.add(id);
    save([[["notes", id], note]]).then(() => {
      const { [id]: _, ...waiting } = data.waiting;
      write("waiting", waiting);
      change({ waiting });
      sending.delete(id);
    });
  }
}
export const removeNote = (id: string) => save([[["notes", id], null]]);
export const restoreNote = (id: string, note: Note) => save([[["notes", id], note]]);
export const pinNote = (id: string, on: boolean) => save(Object.entries(data.state.notes ?? {}).map(([key, note]) => {
  const { pinned: _, ...plain } = note;
  return [["notes", key], on && key === id ? { ...plain, pinned: true } : plain];
}));

export function saveSettings(part: Partial<Settings>) {
  return save(Object.entries(data.state.settings ? part : { ...DEFAULTS, ...part }).map(([key, value]) => [["settings", key], value]));
}
export const settings = () => settingsOf(data.state);

/** A press goes straight to the box and is stored nowhere. One that cannot be delivered now is dropped. */
export function press(action: string, value?: string | number) {
  if (data.connected && isUp(data)) channel?.send({ type: "broadcast", event: "press", payload: { action, ...(value === undefined ? {} : { value: String(value) }) } });
}

/** The TV page turns black first, and then covers whatever app was open. */
export async function togglePower() {
  if (data.state.command?.off) {
    await save([[["command", "off"], null]]);
    // an app opened meanwhile with the box's own remote stays open
    if (!data.tv.app) press("home");
    return;
  }
  if (data.tv.playing?.on) press("playPause");
  await save([[["command", "off"], now()]]);
  press("home");
}

export async function addPhoto(file: File) {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, Math.max(1920 / image.width, 1080 / image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  let picture = "";
  for (const quality of [0.82, 0.65, 0.45, 0.3]) { picture = canvas.toDataURL("image/jpeg", quality); if (picture.length < 850_000) break; }
  const id = newId();
  change({ photos: { ...data.photos, [id]: picture } });
  await rpc("save_photo", { token, id, data: picture });
  return id;
}
export const fitPhoto = (id: string, frame: Frame) => saveSettings({ frames: { ...settings().frames, [id]: frame } });
export function removePhoto(id: string) {
  const { [id]: _, ...frames } = settings().frames;
  saveSettings({ frames });
  return rpc("remove_photo", { token, id });
}
export const removeMember = (id: string) => rpc("remove_device", { token, id }).then(load);
