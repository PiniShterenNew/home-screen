import "@fontsource-variable/heebo";
import { FILL, place } from "../shared/frame";
import { countdownText, CURRENCIES, liveNotes, settingsOf, sortApps, type HomeState, type TvApp, type WidgetId } from "../shared/model";
import { sceneUrl, type Hour } from "../shared/scene";
import "./tv.css";
import { forecast, smallWeather, WEATHER_URL, weatherCard, type Weather } from "./weather";

/** What the Android app offers this page. In the phone's preview there is none. */
interface Box { apps(): string; open(id: string): void; photo(id: string): string | null; pair(): string; state(): string; ready(): void }
declare global { interface Window { Native?: Box; screenApi: typeof api } }

const box = window.Native, params = new URLSearchParams(location.search);
const preview = params.has("preview"), dream = params.has("dream");
// laid over a picture that the phone draws itself, while it is being fitted
if (params.has("clear")) document.documentElement.className = "clear";
const CODE_MS = 300_000, TZ = "Asia/Jerusalem";
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const text = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (o: Intl.DateTimeFormatOptions, locale = "he-IL") => new Intl.DateTimeFormat(locale, { timeZone: TZ, ...o });
const hhmm = fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

let state: HomeState | null = null, apps: (TvApp & { banner?: boolean })[] = [], photos: Record<string, string> = {};
let weather: Weather | null = null, shabbat: { title: string; starts: string; ends: string } | null = null;
let feeds: { events?: { at: string; title: string; allDay: boolean }[] | null; headlines?: string[] | null; quotes?: { id: string; value: string; change?: string | null }[] | null } = {};
let lastPress = Date.now(), pressed = false, turn = 0;

/* ---------- size ---------- */
const fit = () => ($("#stage").style.transform = `scale(${innerWidth / 1920})`);
addEventListener("resize", fit);
fit();

/* ---------- clock and rest ---------- */
function gematria(n: number) {
  if (n === 15) return "ט״ו";
  if (n === 16) return "ט״ז";
  const s = ["", "י", "כ", "ל"][Math.floor(n / 10)] + ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"][n % 10];
  return s.length === 1 ? s + "׳" : s[0] + "״" + s[1];
}
const minutes = (t: string) => +t.slice(-5, -3) * 60 + +t.slice(-2);
let minuteShown = "";
function tick() {
  const now = new Date(), time = hhmm.format(now), m = minutes(time);
  const idle = Date.now() - lastPress > settingsOf(state ?? {}).restMinutes * 60_000;
  document.body.classList.toggle("rest", !preview && (dream || (settingsOf(state ?? {}).restMinutes > 0 && idle)));
  if (time === minuteShown) return;
  minuteShown = time;
  cards();
  const rise = weather ? minutes(weather.daily.sunrise[0]) : 390, set = weather ? minutes(weather.daily.sunset[0]) : 1005;
  $("#clock").textContent = time;
  const parts = fmt({ day: "numeric", month: "long" }, "he-u-ca-hebrew-nu-latn").formatToParts(new Date(+now + (m >= set ? 864e5 : 0)));
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  const [plain, hebrew] = document.querySelectorAll("#date span");
  plain.textContent = fmt({ weekday: "long", day: "numeric", month: "long" }).format(now);
  hebrew.textContent = `${gematria(+part("day"))} ב${part("month").replace(/^ב/, "")}`;
  const next: Hour = Math.abs(m - set) < 50 || Math.abs(m - rise) < 40 ? "dusk" : m > rise && m < set ? "day" : "night";
  if (next !== hour) { hour = next; background(); }
  // a few pixels every minute, so nothing burns into the panel
  $("#home").style.transform = `translate(${(m % 5) * 2 - 4}px, ${(m % 7) * 2 - 6}px)`;
}

/* ---------- background, and the glass cut from it ---------- */
let hour: Hour | "" = "", photoAt = 0, layer = 0, showing = "", photoTimer = 0;
async function background() {
  const s = settingsOf(state ?? {}), ids = Object.keys(state?.photos ?? {});
  let url = sceneUrl(hour || "night"), photo = "";
  if (s.background === "photos" && ids.length) {
    const id = ids[photoAt % ids.length], data = photos[id] ?? box?.photo(id);
    if (data) { url = data; photo = id; }
  }
  clearTimeout(photoTimer);
  if (s.background === "photos" && ids.length) photoTimer = window.setTimeout(() => { photoAt++; background(); }, photo ? s.photoSeconds * 1000 : 3000);
  const frame = (photo && s.frames[photo]) || FILL, key = url + JSON.stringify(frame);
  if (key === showing) return;
  showing = key;
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch { return; }
  if (showing !== key) return;
  const layers = document.querySelectorAll<HTMLElement>(".bg");
  layer ^= 1;
  const at = place(image.naturalWidth, image.naturalHeight, frame);
  Object.assign(layers[layer].style, {
    backgroundImage: `url("${url}"), url("${fill(image)}")`, backgroundRepeat: "no-repeat",
    backgroundSize: `${at.width}px ${at.height}px, 100% 100%`, backgroundPosition: `${at.left}px ${at.top}px, 0 0`,
  });
  layers[layer].classList.add("on");
  layers[layer ^ 1].classList.remove("on");
  document.body.classList.toggle("photos", !!photo);
  // Blurred once per picture at a small size. A live blur is more than this box can keep up with.
  const [canvas, g] = small();
  g.filter = "blur(11px) saturate(160%)";
  g.drawImage(await picture(fill(image)), -12, -12, 504, 294);
  g.drawImage(image, at.left / 4 - 12, at.top / 4 - 12, at.width / 4 + 24, at.height / 4 + 24);
  glass = `url("${canvas.toDataURL("image/jpeg", 0.8)}")`;
  paintGlass();
}
function small() {
  const canvas = Object.assign(document.createElement("canvas"), { width: 480, height: 270 });
  return [canvas, canvas.getContext("2d")!] as const;
}
async function picture(src: string) { const image = new Image(); image.src = src; await image.decode(); return image; }
/** What lies around a picture that does not fill the screen: the same picture, large, dark and soft. */
function fill(image: HTMLImageElement) {
  const [canvas, g] = small(), scale = Math.max(480 / image.naturalWidth, 270 / image.naturalHeight) * 1.2;
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  g.filter = "blur(18px) brightness(55%)";
  g.drawImage(image, (480 - w) / 2, (270 - h) / 2, w, h);
  return canvas.toDataURL("image/jpeg", 0.8);
}
let glass = "";
function paintGlass() {
  if (!glass) return;
  for (const el of document.querySelectorAll<HTMLElement>(".glass, #pair")) {
    const tint = el.id ? "rgba(6,12,24,.6)" : "rgba(16,30,48,.5)";
    let x = 0, y = 0;
    for (let e: HTMLElement | null = el; e && e.id !== "stage"; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
    el.style.backgroundImage = `linear-gradient(${tint}, ${tint}), ${glass}`;
    el.style.backgroundPosition = `0 0, ${-x}px ${-y}px`;
  }
}

/* ---------- the note ---------- */
function noteCard() {
  const [top, next] = liveNotes(state ?? {}, Date.now());
  if (!top) return "";
  const day = (at: number) => fmt({ day: "numeric", month: "numeric" }).format(at), n = top.text.length;
  const when = day(top.at) === day(Date.now()) ? hhmm.format(top.at) : day(top.at);
  return `<article class="card note"><p class="${n > 90 ? "long" : n > 34 ? "medium" : ""}" dir="auto">${text(top.text)}</p>` +
    `<footer><b>${text(top.by || "פתק")}</b><span>${when}</span>${next && n <= 90 ? `<em dir="auto">${text(next.text)}</em>` : ""}</footer></article>`;
}

/* ---------- cards ---------- */
const row = (inner: string) => `<li>${inner}</li>`;
const list = (title: string, rows: string[], empty: string) =>
  `<article class="card glass">${title && `<h2>${title}</h2>`}${rows.length ? `<ul class="rows">${rows.join("")}</ul>` : `<p>${empty}</p>`}</article>`;
const COMPANIONS: Record<Exclude<WidgetId, "weather">, () => string> = {
  countdown: () => { const c = countdownText(settingsOf(state ?? {}).countdown); return `<article class="card glass count">${c.big && `<b>${c.big}</b>`}<span>${text(c.text)}</span></article>`; },
  shabbat: () => shabbat ? list(text(shabbat.title), [["כניסה", shabbat.starts], ["יציאה", shabbat.ends]].map(([name, at]) => row(`<span class="what">${name}</span><span class="value big">${at}</span>`)), "") : "",
  calendar: () => list("ביומן", (feeds.events ?? []).slice(0, 3).map((e) => {
    const at = new Date(e.at), date = fmt({ weekday: "short", day: "numeric", month: "numeric" }).format(at);
    return row(`<span class="when">${date}</span><span class="what" dir="auto">${text(e.title)}</span>${e.allDay ? "" : `<span class="value">${hhmm.format(at)}</span>`}`);
  }), feeds.events ? "אין אירועים בשבועיים הקרובים" : "היומן לא זמין כרגע"),
  news: () => list("חדשות", (feeds.headlines ?? []).slice(0, 2).map((h) => row(`<span class="what">${text(h)}</span>`)), "אין כותרות כרגע"),
  markets: () => list("", (feeds.quotes ?? []).slice(0, 4).map((q) => {
    const name = CURRENCIES[q.id as keyof typeof CURRENCIES] ?? q.id, up = +(q.change ?? 0) >= 0;
    return row(`<span class="what" dir="auto">${text(name)}</span><span class="value" dir="ltr">${q.value}</span>` +
      (q.change ? `<span class="move ${up ? "up" : "down"}" dir="ltr">${up ? "+" : ""}${q.change}%</span>` : ""));
  }), "אין נתונים כרגע"),
};
function cards() {
  const wanted = settingsOf(state ?? {}).widgets;
  const turns = wanted.filter((w): w is Exclude<WidgetId, "weather"> => w !== "weather" && w in COMPANIONS).map((w) => COMPANIONS[w]);
  const sky = wanted.includes("weather") ? weather : null;
  if (sky) turns.push(() => forecast(sky));
  $("#cards").innerHTML = noteCard() + (sky ? weatherCard(sky) : "") + (turns.length ? turns[turn % turns.length]() : "");
  if (weather) $("#small-weather").innerHTML = smallWeather(weather);
  paintGlass();
}
setInterval(() => { turn++; cards(); }, 60_000);

/* ---------- apps ---------- */
function dock() {
  // until a key is pressed the first app is the one marked, whatever order arrives
  const nav = $("#apps"), focused = pressed ? (document.activeElement as HTMLElement)?.dataset?.id : undefined, s = settingsOf(state ?? {});
  nav.innerHTML = "<div><i></i></div>";
  const track = nav.firstElementChild!;
  if (dream) { nav.innerHTML = ""; return; }
  for (const app of sortApps(apps, s).filter((a) => !s.appsHidden.includes(a.id))) {
    const b = document.createElement("button");
    b.dataset.id = app.id;
    b.className = app.banner === false ? "icon" : "";
    b.setAttribute("aria-label", app.label);
    b.innerHTML = app.image ? `<img alt="" src="${app.image}">${app.banner === false ? `<span>${text(app.label)}</span>` : ""}` : text(app.label);
    b.onclick = () => box?.open(app.id);
    track.append(b);
  }
  if (box) {
    const b = document.createElement("button");
    b.dataset.id = "pair";
    b.textContent = "חיבור טלפון";
    b.onclick = () => pair(true);
    track.append(b);
  }
  const all = [...nav.querySelectorAll("button")];
  if (!preview && all.length) mark(all.find((b) => b.dataset.id === focused) ?? all[0]);
  paintGlass();
}
/** Marks an app. Only two ready layers move, the row and the frame, so nothing is drawn again on the way. */
function mark(b: HTMLElement) {
  const track = b.parentElement!, last = track.lastElementChild as HTMLElement;
  const shift = Math.max(0, Math.min(-last.offsetLeft, track.clientWidth / 2 - b.offsetLeft - b.offsetWidth / 2));
  track.style.transform = `translateX(${shift}px)`;
  (track.firstElementChild as HTMLElement).style.transform = `translateX(${b.offsetLeft - 10}px)`;
  b.focus({ preventScroll: true });
}
addEventListener("keydown", (e) => {
  const resting = document.body.classList.contains("rest");
  lastPress = Date.now();
  pressed = true;
  tick();
  const step = { ArrowLeft: "nextElementSibling", ArrowRight: "previousElementSibling" }[e.key] as "nextElementSibling" | undefined;
  if (resting || !$("#pair").hidden || e.key.startsWith("Arrow")) e.preventDefault();
  if (resting || !step) return;
  const next = document.activeElement?.[step] as HTMLElement | null;
  if (next instanceof HTMLButtonElement) mark(next);
});

/* ---------- pairing ---------- */
let codeUntil = 0, pairTimer = 0;
function pair(open: boolean) {
  $("#pair").hidden = !open;
  clearInterval(pairTimer);
  if (!open || !box) return;
  codeUntil = 0;
  const draw = () => {
    if (Date.now() > codeUntil) {
      const code = box.pair();
      $("#pair strong").textContent = code ? code.slice(0, 3) + " " + code.slice(3) : "";
      if (code) import("qr").then(({ default: encode }) => { $("#qr").innerHTML = encode(`${location.origin}/#${code}`, "svg", { border: 1 }); });
      codeUntil = Date.now() + (code ? CODE_MS : 5000);
    }
    const left = Math.ceil((codeUntil - Date.now()) / 60_000);
    $("#pair small").textContent = $("#pair strong").textContent ? (left > 1 ? `הקוד מתחלף בעוד ${left} דקות` : "הקוד מתחלף בעוד פחות מדקה") : "מחכים לחיבור לאינטרנט";
  };
  draw();
  pairTimer = window.setInterval(draw, 1000);
  paintGlass();
}

/* ---------- what the box, or the phone's preview, sends in ---------- */
let feedsKey = "", settingsKey = "", frames: Record<string, string> = {};
const api = {
  state(next: HomeState | null) {
    const joined = next?.joined, wasJoined = state?.joined, first = state === null;
    state = next ?? {};
    if (box && !dream) {
      if (!joined) { if (first || wasJoined) pair(true); } else if (joined !== wasJoined) pair(false);
    }
    const s = settingsOf(state), key = JSON.stringify([s, state.photos]);
    // a picture that was just fitted comes up at once
    const fitted = Object.keys(state.photos ?? {}).findIndex((id) => s.frames[id] && JSON.stringify(s.frames[id]) !== frames[id]);
    if (fitted >= 0 && !first) photoAt = fitted;
    frames = Object.fromEntries(Object.entries(s.frames).map(([id, f]) => [id, JSON.stringify(f)]));
    if (key !== settingsKey) { settingsKey = key; background(); dock(); loadFeeds().catch(() => {}); }
    minuteShown = "";
    tick();
  },
  apps(next: typeof apps) { apps = next; dock(); },
  photos(next: Record<string, string>) { photos = next; background(); },
  back() { pair(false); },
};
window.screenApi = api;

/* ---------- loading ---------- */
const getJSON = async (url: string, init?: RequestInit) => { const r = await fetch(url, init); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
async function loadWeather() { weather = await getJSON(WEATHER_URL); minuteShown = ""; tick(); }
async function loadShabbat() {
  const { items } = await getJSON("https://www.hebcal.com/shabbat?cfg=json&geo=pos&latitude=31.669&longitude=34.571&tzid=Asia/Jerusalem&M=on");
  const find = (c: string) => items.find((i: { category: string }) => i.category === c), at = (c: string) => find(c).date.slice(11, 16);
  shabbat = { title: find("parashat")?.hebrew ?? "שבת", starts: at("candles"), ends: at("havdalah") };
  cards();
}
async function loadFeeds(force = false) {
  const s = settingsOf(state ?? {}), on = (w: WidgetId) => s.widgets.includes(w);
  const body = JSON.stringify({ calendarUrl: on("calendar") ? s.calendarUrl : "", news: on("news") ? s.news : "", currencies: on("markets") ? s.currencies : [], symbols: on("markets") ? s.symbols : [] });
  if (!(on("calendar") || on("news") || on("markets")) || (!force && body === feedsKey)) return;
  feedsKey = body;
  feeds = await getJSON("/api/feeds", { method: "POST", headers: { "content-type": "application/json" }, body });
  cards();
}
// On failure the last good data stays on screen, and it tries again in half a minute.
const every = (fn: () => Promise<void>, min: number) => { fn().then(() => min * 60_000, () => 30_000).then((ms) => setTimeout(every, ms, fn, min)); };
tick();
setInterval(tick, 1000);
every(loadWeather, 15);
every(loadShabbat, 180);
every(() => loadFeeds(true), 10);

if (box) {
  apps = JSON.parse(box.apps());
  dock();
  const saved = box.state();
  if (saved) api.state(JSON.parse(saved));
  box.ready();
} else if (preview) {
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data?.home) return;
    api.apps(e.data.apps ?? []);
    photos = e.data.photos ?? {};
    api.state(e.data.home);
  });
  parent.postMessage({ previewReady: true }, location.origin);
}
// A new design goes live by itself: when the served page points at another script, load it.
if (box) setInterval(async () => {
  const served = (await (await fetch("/tv/", { cache: "no-store" })).text()).match(/src="(\/assets\/[^"]+)"/)?.[1];
  if (served && !document.querySelector(`script[src="${served}"]`)) location.reload();
}, 30 * 60_000);
