import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { settingsOf, sortApps, type Playing } from "../shared/model";
import { Icon, type IconName } from "./icons";
import { smoothly, tap } from "./motion";
import { Sheet, Tile } from "./parts";
import { isOn, now, press, type Data } from "./store";

/* Android's key numbers */
const KEY = { up: 19, down: 20, left: 21, right: 22, ok: 23, power: 26, enter: 66, erase: 67, channelUp: 166, channelDown: 167, guide: 172, captions: 175, last: 229 };
const key = (code: number) => press("key", `k ${code}`);

/* ---------- what each app has of its own ---------- */
interface Kind { search?: [name: string, link: (words: string) => string]; keys: [IconName, string, number][] }
const CAPTIONS: Kind["keys"][number] = ["captions", "כתוביות", KEY.captions];
const LIVE: Kind = { keys: [["up", "ערוץ הבא", KEY.channelUp], ["down", "ערוץ קודם", KEY.channelDown], ["list", "לוח שידורים", KEY.guide], ["swap", "ערוץ אחרון", KEY.last]] };
const KINDS: Record<string, Kind> = {
  "com.google.android.youtube.tv": { search: ["יוטיוב", (q) => `https://www.youtube.com/results?search_query=${q}`], keys: [CAPTIONS] },
  "com.spotify.tv.android": { search: ["ספוטיפיי", (q) => `spotify:search:${q}`], keys: [] },
  "com.netflix.ninja": { keys: [CAPTIONS] }, "com.disneyplus.mea": { keys: [CAPTIONS] },
  "il.co.partner.tv.androidtv": LIVE, "com.cellcom.cellcom_tv": LIVE,
};

/** Presses once on touch, then again and again while held. */
function Repeat({ code, label, icon, side, onLean }: { code: number; label: string; icon: IconName; side: string; onLean: (side: string) => void }) {
  const timer = useRef(0), stop = () => { clearTimeout(timer.current); onLean(""); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const again = () => { key(code); timer.current = window.setTimeout(again, 130); };
  return (
    <button type="button" className={side} aria-label={label} onContextMenu={(e) => e.preventDefault()}
      onPointerDown={() => { tap(); key(code); stop(); onLean(side); timer.current = window.setTimeout(again, 380); }} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
      onClick={(e) => { if (!e.detail) key(code); }}><Icon name={icon} size={30} /></button>
  );
}
/** A short press, or the long one that opens an app's own menu. */
function Ok() {
  const timer = useRef(0), stop = () => { clearTimeout(timer.current); timer.current = 0; };
  useEffect(() => stop, []);
  return (
    <button type="button" className="ok" aria-label="אישור" onContextMenu={(e) => e.preventDefault()}
      onPointerDown={() => { tap(); timer.current = window.setTimeout(() => { timer.current = 0; tap(); press("key", `h ${KEY.ok}`); }, 500); }}
      onPointerUp={() => { if (timer.current) key(KEY.ok); stop(); }} onPointerCancel={stop} onPointerLeave={stop}
      onClick={(e) => { if (!e.detail) key(KEY.ok); }}>OK</button>
  );
}

/** The television has its own few steps of volume, and the bar moves by them from where it is, never to where the finger landed. */
function Volume({ data }: { data: Data }) {
  const max = data.tv.max ?? 15, heard = data.tv.volume ?? 0;
  const [mine, setMine] = useState<number | null>(null), drag = useRef<{ y: number; from: number; moved: boolean } | null>(null), clear = useRef(0);
  const value = mine ?? heard, latest = useRef(value);
  latest.current = value;
  // what the television reports is late by a moment, so it is left aside until it agrees, or for three seconds
  useEffect(() => { if (!drag.current && mine === heard) setMine(null); }, [heard]);
  useEffect(() => () => clearTimeout(clear.current), []);
  const [strain, setStrain] = useState(0); // pulled past the end, it stretches a little and springs back
  const set = (next: number) => {
    setStrain(Math.max(-1, Math.min(1, (next > max ? next - max : Math.min(0, next)) / max)));
    const step = Math.max(0, Math.min(max, Math.round(next)));
    if (step === latest.current) return;
    latest.current = step;
    setMine(step); tap(); press("volume", step);
  };
  const settle = () => { drag.current = null; setStrain(0); clearTimeout(clear.current); clear.current = window.setTimeout(() => setMine(null), 3000); };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (Math.abs(e.clientY - d.y) > 6) d.moved = true;
    if (d.moved) set(d.from + ((d.y - e.clientY) / e.currentTarget.clientHeight) * max * 1.1);
  };
  const end = (e: PointerEvent) => {
    const d = drag.current, r = e.currentTarget.getBoundingClientRect();
    if (d && !d.moved) set(value + (e.clientY < r.top + r.height / 2 ? 1 : -1));
    settle();
  };
  const keys = (e: KeyboardEvent) => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); set(value + d); settle(); } };
  return (
    <div className={"volume" + (drag.current?.moved ? " held" : "")} role="slider" style={{ transformOrigin: strain < 0 ? "top" : "bottom", transform: strain ? `scale(${1 - Math.abs(strain) * 0.05}, ${1 + Math.abs(strain) * 0.12})` : undefined }} tabIndex={0} aria-label="עוצמת קול" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} onKeyDown={keys}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); clearTimeout(clear.current); drag.current = { y: e.clientY, from: value, moved: false }; }} onPointerMove={move} onPointerUp={end} onPointerCancel={settle}>
      <Level value={value} muted={!!data.tv.muted} /><div aria-hidden className="over" style={{ clipPath: `inset(${(1 - value / max) * 100}% 0 0)` }}><Level value={value} muted={!!data.tv.muted} /></div>
    </div>
  );
}
const Level = ({ value, muted }: { value: number; muted: boolean }) => <div className="level"><Icon name="plus" size={26} /><b key={value}>{value}</b><Icon name={muted ? "mute" : "vol"} size={26} /></div>;

/* ---------- what plays ---------- */
const time = (ms: number) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, "0"); return (h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)) + ":" + two(s % 60); };
function Seek({ playing, seen }: { playing: Playing; seen: number }) {
  const [held, setHeld] = useState<number | null>(null), [, redraw] = useState(0), clear = useRef(0), length = playing.length!;
  useEffect(() => { const t = setInterval(() => redraw((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { clearTimeout(clear.current); setHeld(null); }, [seen]);
  const at = held ?? Math.min(length, playing.at! + (playing.on ? Math.max(0, now() - seen) : 0));
  const send = () => { if (held !== null) { press("seek", Math.round(held)); clear.current = window.setTimeout(() => setHeld(null), 3000); } };
  return (
    <div className="seek" dir="ltr"><span>{time(at)}</span>
      <input type="range" aria-label="מיקום" aria-valuetext={time(at)} min={0} max={length} step={1000} value={at} disabled={!playing.can.includes("seek")} style={{ "--at": `${(at / length) * 100}%` } as object} onChange={(e) => setHeld(+e.target.value)} onPointerUp={send} onKeyUp={send} />
      <span>{time(length)}</span></div>
  );
}
export function Art({ data, playing }: { data: Data; playing: Playing }) {
  const app = data.tv.apps?.find((a) => a.id === playing.app);
  return playing.art ? <img className="art" src={playing.art} alt="" /> : app ? <Tile app={app} /> : null;
}
function NowPlaying({ data, playing }: { data: Data; playing: Playing }) {
  const app = data.tv.apps?.find((a) => a.id === playing.app), act = (action: string, value?: number) => { tap(); press(action, value); };
  const button = (icon: IconName, label: string, action: string, value?: number) => <button type="button" aria-label={label} onClick={() => act(action, value)}><Icon name={icon} size={26} /></button>;
  return (
    <section className="now" aria-label="מתנגן עכשיו">
      <div key={playing.title}><Art data={data} playing={playing} /><p dir="auto">{playing.title ?? app?.label}<small>{playing.by ?? (playing.title ? app?.label : "")}</small></p></div>
      {!!playing.length && playing.at !== undefined && <Seek playing={playing} seen={data.tv.seen ?? 0} />}
      <div className="transport" dir="ltr">
        {playing.can.includes("previous") && button("previous", "הקודם", "previous")}
        {button("rewind", "10 שניות אחורה", "jump", -10_000)}
        <button type="button" className="play" aria-label={playing.on ? "השהיה" : "ניגון"} onClick={() => act("playPause")}><span key={String(playing.on)}><Icon name={playing.on ? "pause" : "playing"} size={30} /></span></button>
        {button("forward", "10 שניות קדימה", "jump", 10_000)}
        {playing.can.includes("next") && button("next", "הבא", "next")}
      </div>
    </section>
  );
}

/* ---------- typing ---------- */
function Typing({ app, ready, onClose }: { app: string; ready: boolean; onClose: () => void }) {
  const [words, setWords] = useState(""), search = KINDS[app]?.search, clean = words.trim();
  const type = () => { if (words) { press("text", words); setWords(""); } };
  const find = () => { if (clean) { press("link", `${app} ${search![1](encodeURIComponent(clean))}`); smoothly(onClose, "sheet"); } };
  return (
    <Sheet title={search ? `חיפוש ב${search[0]}` : "הקלדה בטלוויזיה"} onClose={onClose}>
      <form className="typing" onSubmit={(e) => { e.preventDefault(); search ? find() : type(); }}>
        <label className="field"><Icon name={search ? "search" : "keyboard"} size={22} /><input autoFocus dir="auto" aria-label="מה להקליד" enterKeyHint={search ? "search" : "send"} autoComplete="off" value={words} onChange={(e) => setWords(e.target.value)} /></label>
        <button type="submit" className="pill accent" disabled={!clean}>{search ? "חיפוש" : "הקלדה"}</button>
      </form>
      {ready && <><p className="soft">{search ? "או עבודה על שדה שכבר פתוח בטלוויזיה:" : "הטקסט נכנס לשדה שפתוח עכשיו בטלוויזיה. קודם בוחרים אותו עם החצים ו־OK."}</p>
        <div className="actions">{search && <button type="button" className="pill" disabled={!words} onClick={type}><Icon name="keyboard" size={18} />הקלדה</button>}
          <button type="button" className="pill" onClick={() => { tap(); key(KEY.erase); }}><Icon name="erase" size={18} />מחיקת אות</button>
          <button type="button" className="pill" onClick={() => { tap(); key(KEY.enter); }}><Icon name="check" size={18} />אישור</button></div></>}
    </Sheet>
  );
}

/** Shown until the box allows this app to press keys. */
function Permission({ data }: { data: Data }) {
  const [asked, setAsked] = useState(false);
  if (data.tv.remote === "off") return <Notice title="החצים וההקלדה כבויים">בטלוויזיה: הגדרות, העדפות המכשיר, אפשרויות למפתחים, ומפעילים "ניפוי באגים ב־USB". אחר כך פותחים שוב את השלט.</Notice>;
  return (
    <Notice title="צריך אישור חד פעמי בטלוויזיה">{asked ? "השאלה מופיעה עכשיו על הטלוויזיה. מסמנים \"אפשר תמיד\" ובוחרים \"יש אישור\"." : "אחרי האישור יעבדו גם החצים וההקלדה, בכל אפליקציה."}
      <button type="button" className="pill accent" onClick={() => { setAsked(true); press("allow"); }}>{asked ? "להציג שוב" : "להציג את השאלה"}</button></Notice>
  );
}
const Notice = ({ title, children }: { title: string; children: ReactNode }) => <div className="notice"><strong>{title}</strong><p>{children}</p></div>;

export function Remote({ data }: { data: Data }) {
  const on = isOn(data) && data.connected, ready = data.tv.remote === "ready", id = data.tv.app ?? "";
  const s = settingsOf(data.state), apps = sortApps(data.tv.apps ?? [], s).filter((a) => !s.appsHidden.includes(a.id)), current = data.tv.apps?.find((a) => a.id === id);
  const [typing, setTyping] = useState(false), [lean, setLean] = useState(""), kind = KINDS[id];
  // the box keeps its line for keys open only while a phone shows the remote
  useEffect(() => {
    if (!on) return;
    const attend = () => { if (!document.hidden) press("attend"); };
    attend();
    const t = setInterval(attend, 240_000);
    document.addEventListener("visibilitychange", attend);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", attend); };
  }, [on]);
  const act = (action: string, value?: string) => { tap(); press(action, value); };
  if (!on) return <Notice title={data.connected ? "הטלוויזיה כבויה" : "אין חיבור לאינטרנט"}>{data.connected ? "מדליקים אותה בשלט הרגיל, והשלט כאן יתעורר לבד." : "השלט יעבוד כשהחיבור יחזור."}</Notice>;
  return (
    <>
      <div className="strip">{apps.map((a, i) => <button type="button" key={a.id} style={{ "--i": i } as CSSProperties} aria-label={`פתיחת ${a.label}`} aria-current={a.id === id || undefined} onClick={() => act("open", a.id)}><Tile app={a} /></button>)}</div>
      {!ready && data.tv.remote && <Permission data={data} />}
      <div className="pad">
        <div className="dpad" dir="ltr" inert={!ready} data-lean={lean}>
          <Repeat onLean={setLean} side="u" code={KEY.up} label="למעלה" icon="up" /><Repeat onLean={setLean} side="r" code={KEY.right} label="ימינה" icon="right" />
          <Repeat onLean={setLean} side="d" code={KEY.down} label="למטה" icon="down" /><Repeat onLean={setLean} side="l" code={KEY.left} label="שמאלה" icon="left" /><Ok />
        </div>
        <Volume data={data} />
      </div>
      <div className="main-keys">
        <button type="button" disabled={!data.tv.back} onClick={() => act("back")}><span><Icon name="back" size={26} /></span>חזרה</button>
        <button type="button" onClick={() => act("home")}><span><Icon name="home" size={26} /></span>מסך הבית</button>
        <button type="button" disabled={!ready && !kind?.search} onClick={() => setTyping(true)}><span><Icon name={kind?.search ? "search" : "keyboard"} size={26} /></span>{kind?.search ? "חיפוש" : "הקלדה"}</button>
        <button type="button" aria-pressed={!!data.tv.muted} onClick={() => act("mute")}><span><Icon name={data.tv.muted ? "vol" : "mute"} size={26} /></span>{data.tv.muted ? "החזרת קול" : "השתקה"}</button>
      </div>
      {data.tv.playing && <NowPlaying data={data} playing={data.tv.playing} />}
      {!!kind?.keys.length && <div className="own" inert={!ready}><span>{current?.label}</span>{kind.keys.map(([icon, name, code]) => <button type="button" className="pill" key={code} onClick={() => { tap(); key(code); }}><Icon name={icon} size={20} />{name}</button>)}</div>}
      {typing && <Typing app={id} ready={ready} onClose={() => setTyping(false)} />}
    </>
  );
}
/** In standby the box leaves the network, so only its own remote can turn it on again. */
export const powerOff = () => { tap(); if (confirm("לכבות את הטלוויזיה? כדי להדליק אותה שוב צריך את השלט הרגיל.")) key(KEY.power); };
