import "@fontsource-variable/heebo";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { countdownText, liveNotes, NEWS, settingsOf, sortApps, type Note, type WidgetId } from "../shared/model";
import { sceneUrl } from "../shared/scene";
import { Icon, type IconName } from "./icons";
import "./phone.css";
import { DragList, Preview, Round, Sheet, tap, Tile } from "./parts";
import { Choices, SettingsSheet, WidgetSheet } from "./sheets";
import { addNote, addPhoto, command, isOn, join, now, pinNote, removeNote, removePhoto, restoreNote, saveSettings, start, useStore, type Data } from "./store";

/* ---------- pairing ---------- */
function Pair() {
  const [code, setCode] = useState(""), [wrong, setWrong] = useState(false), [busy, setBusy] = useState(false), [help, setHelp] = useState(false);
  const type = async (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setCode(digits);
    setWrong(false);
    if (digits.length < 6) return;
    setBusy(true);
    const ok = await join(digits).catch(() => false);
    setBusy(false);
    if (!ok) { setWrong(true); setCode(""); }
  };
  return (
    <main className="pair">
      <img src={sceneUrl("dusk")} alt="" />
      <div>
        <h1>מחברים את הטלפון למסך</h1>
        <p>על הטלוויזיה מופיע קוד בן שש ספרות. מקלידים אותו פעם אחת.</p>
        <label className="code" dir="ltr">
          <input aria-label="קוד מהטלוויזיה" inputMode="numeric" autoComplete="one-time-code" value={code} disabled={busy} onChange={(e) => type(e.target.value)} />
          {Array.from({ length: 6 }, (_, i) => <span key={i} className={i === code.length && !busy ? "next" : ""}>{code[i]}</span>)}
        </label>
        <p role="status" className="wrong">{wrong ? "הקוד לא נכון, או שכבר התחלף. מקלידים את מה שמופיע עכשיו." : busy ? "מתחברים" : ""}</p>
        <button type="button" className="link" onClick={() => setHelp(true)}>אין קוד על המסך</button>
      </div>
      {help && <Sheet title="איך מציגים קוד" onClose={() => setHelp(false)}><p>בשלט של הטלוויזיה לוחצים על כפתור הבית. בסוף שורת האפליקציות יש "חיבור טלפון". לוחצים עליו והקוד מופיע.</p></Sheet>}
    </main>
  );
}

/* ---------- home ---------- */
const hhmm = new Intl.DateTimeFormat("he-IL", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayOf = (at: number) => new Date(at).setHours(0, 0, 0, 0);
function whenText(at: number) {
  const days = Math.round((dayOf(Date.now()) - dayOf(at)) / 864e5);
  return days <= 0 ? hhmm.format(at) : days === 1 ? "אתמול" : new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "numeric" }).format(at);
}
const clockAt = (hour: number, plusDays = 0) => { const d = new Date(now()); d.setDate(d.getDate() + plusDays); return d.setHours(hour, 0, 0, 0); };
const UNTIL: Record<string, [string, () => number | null]> = {
  always: ["עד שאמחק", () => null],
  evening: ["עד הערב", () => (new Date().getHours() < 20 ? clockAt(20) : clockAt(20, 1))],
  tomorrow: ["עד מחר בבוקר", () => clockAt(9, 1)],
};
function Home({ data }: { data: Data }) {
  const [text, setText] = useState(""), [until, setUntil] = useState("always"), [choose, setChoose] = useState(false);
  const [open, setOpen] = useState<string | null>(null), [undo, setUndo] = useState<{ id: string; note: Note } | null>(null), timer = useRef(0);
  const notes = liveNotes(data.state, now()), area = useRef<HTMLTextAreaElement>(null);
  const send = () => { if (!text.trim()) return; addNote(text.trim(), UNTIL[until][1]()); setText(""); setUntil("always"); tap(); };
  const erase = (id: string, note: Note) => { removeNote(id); setOpen(null); setUndo({ id, note }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setUndo(null), 5000); };
  useEffect(() => { const a = area.current!; a.style.height = "auto"; a.style.height = Math.min(a.scrollHeight, 190) + "px"; }, [text]);
  return (
    <>
      <Preview data={data} />
      <form className="compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea ref={area} rows={2} maxLength={300} aria-label="פתק למסך" placeholder="לכתוב למסך" value={text} onChange={(e) => setText(e.target.value)} />
        <div><button type="button" className="pill" onClick={() => setChoose(true)}><Icon name="clock" size={18} />{UNTIL[until][0]}</button><span className="grow" /><Round icon="send" label="הצגה על המסך" accent disabled={!text.trim()} onClick={send} /></div>
      </form>
      <ul className="notes">
        {Object.entries(data.waiting).map(([id, n]) => <li key={id}><div className="note waiting"><Icon name="clock" size={22} /><span dir="auto">{n.text}<small>{data.connected ? "נשלח" : "מחכה לחיבור"}</small></span></div></li>)}
        {notes.filter((n) => !data.waiting[n.id]).map(({ id, ...n }) => (
          <li key={id}>
            <button type="button" className="note" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
              {n.pinned && <Icon name="pin" size={22} />}<span dir="auto">{n.text}</span><time>{whenText(n.at)}</time>
            </button>
            {open === id && <div className="actions"><button type="button" className="pill" onClick={() => { pinNote(id, !n.pinned); setOpen(null); }}><Icon name="pin" size={18} />{n.pinned ? "ביטול הצמדה" : "הצמדה למעלה"}</button><button type="button" className="pill" onClick={() => erase(id, n)}><Icon name="close" size={18} />מחיקה</button></div>}
          </li>
        ))}
        {!notes.length && !Object.keys(data.waiting).length && <li className="empty">כאן יופיעו הפתקים שכתבת. הפתק האחרון מוצג בגדול על הטלוויזיה.</li>}
      </ul>
      {undo && <div className="toast" role="status">הפתק נמחק<button type="button" onClick={() => { restoreNote(undo.id, undo.note); setUndo(null); }}>ביטול</button></div>}
      {choose && <Sheet title="כמה זמן להציג" onClose={() => setChoose(false)}><Choices label="משך" options={Object.entries(UNTIL).map(([k, v]) => [k, v[0]])} chosen={[until]} onPick={(k) => { setUntil(k); setChoose(false); }} /></Sheet>}
    </>
  );
}

/* ---------- remote ---------- */
function Remote({ data }: { data: Data }) {
  const on = isOn(data) && data.connected, apps = sortApps(data.tv.apps ?? [], settingsOf(data.state)), current = apps.find((a) => a.id === data.tv.app);
  const [volume, setVolume] = useState<number | null>(null), bar = useRef<HTMLDivElement>(null), sent = useRef(0), clear = useRef(0);
  const shown = volume ?? data.tv.volume ?? 0;
  useEffect(() => { if (volume !== null && data.tv.volume === volume) setVolume(null); }, [data.tv.volume]);
  const press = (action: string, value?: string | number) => { tap(); command(action, value); };
  const set = (v: number, final: boolean) => {
    const next = Math.round(Math.max(0, Math.min(100, v)));
    setVolume(next);
    if (final || Date.now() - sent.current > 180) { sent.current = Date.now(); command("volume", next); }
    clearTimeout(clear.current);
    if (final) clear.current = window.setTimeout(() => setVolume(null), 4000);
  };
  const fromY = (y: number) => { const r = bar.current!.getBoundingClientRect(); return ((r.bottom - y) / r.height) * 100; };
  return (
    <>
      <div className="playing" role="status">{current && on ? <><Tile app={current} /><p>{current.label}<small>פתוח עכשיו בטלוויזיה</small></p></> : <p>{on ? "מסך הבית" : data.connected ? "הטלוויזיה כבויה" : "אין חיבור לאינטרנט"}<small>{on ? "פתוח עכשיו בטלוויזיה" : data.connected ? "מדליקים אותה בשלט הרגיל, והכפתורים כאן יתעוררו" : "השלט יעבוד כשהחיבור יחזור"}</small></p>}</div>
      <div className="pad" inert={!on}>
        <div className="keys">
          <button type="button" className="play" onClick={() => press("playPause")}><span><Icon name="play" size={44} /></span>ניגון והשהיה</button>
          <button type="button" disabled={!data.tv.back} onClick={() => press("back")}><Icon name="back" size={28} />חזרה</button>
          <button type="button" onClick={() => press("home")}><Icon name="home" size={28} />מסך הבית</button>
        </div>
        <div className="volume" ref={bar} role="slider" tabIndex={0} aria-label="עוצמת קול" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); tap(); set(fromY(e.clientY), false); }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && set(fromY(e.clientY), false)}
          onPointerUp={(e) => set(fromY(e.clientY), true)}
          onKeyDown={(e) => { const d = { ArrowUp: 5, ArrowDown: -5 }[e.key]; if (d) { e.preventDefault(); set(shown + d, true); } }}>
          <i style={{ transform: `scaleY(${shown / 100})` }} /><b className={shown > 86 ? "dark" : ""}>{shown}</b><span className={shown > 14 ? "dark" : ""}><Icon name={shown ? "vol" : "mute"} size={32} /></span>
        </div>
      </div>
      <div className="apps" inert={!on}>{apps.map((a) => <button type="button" key={a.id} aria-label={`פתיחת ${a.label}`} onClick={() => press("open", a.id)}><Tile app={a} /></button>)}</div>
    </>
  );
}

/* ---------- arranging the screen ---------- */
const WIDGETS: [WidgetId, IconName, string][] = [["weather", "weather", "מזג אוויר"], ["countdown", "clock", "ספירה לאחור"], ["calendar", "calendar", "יומן"], ["news", "news", "חדשות"], ["markets", "markets", "שערים"], ["shabbat", "candles", "זמני שבת"]];
const EDITABLE: WidgetId[] = ["countdown", "calendar", "news", "markets"];
function Widgets({ data }: { data: Data }) {
  const s = settingsOf(data.state), [edit, setEdit] = useState<WidgetId | null>(null), c = countdownText(s.countdown);
  const detail: Record<WidgetId, string> = { weather: "אשקלון", countdown: c.big ? `${c.big} ימים` : c.text, calendar: s.calendarUrl ? "מחובר" : "לא מחובר", news: NEWS[s.news], markets: `${s.currencies.length + s.symbols.length} שערים`, shabbat: "כניסה ויציאה" };
  const missing = (id: WidgetId) => (id === "calendar" && !s.calendarUrl) || (id === "countdown" && !s.countdown.date);
  const toggle = (id: WidgetId) => {
    tap();
    if (s.widgets.includes(id)) saveSettings({ widgets: s.widgets.filter((w) => w !== id) });
    else { saveSettings({ widgets: [...s.widgets, id] }); if (missing(id)) setEdit(id); }
  };
  return (
    <>
      <div className="widgets">{WIDGETS.map(([id, icon, name]) => {
        const on = s.widgets.includes(id);
        return (
          <div key={id} className="widget">
            <button type="button" className="widget-main" onClick={() => (EDITABLE.includes(id) ? setEdit(id) : toggle(id))}><span><Icon name={icon} size={18} />{name}</span><strong>{detail[id]}</strong></button>
            <button type="button" className="widget-toggle" role="switch" aria-checked={on} aria-label={`${name} על המסך`} onClick={() => toggle(id)}><i><Icon name={on ? "check" : "plus"} size={15} /></i></button>
          </div>
        );
      })}</div>
      <p className="soft">מזג האוויר קבוע. אם בחרת עוד כמה, הם מתחלפים מתחתיו פעם בדקה.</p>
      {edit && <WidgetSheet id={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
function Background({ data }: { data: Data }) {
  const s = settingsOf(data.state), ids = Object.keys(data.state.photos ?? {}), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const add = async (files: FileList | null) => {
    setBusy(true); setFailed(false);
    try { for (const f of files ?? []) await addPhoto(f); if (files?.length) await saveSettings({ background: "photos" }); } catch { setFailed(true); }
    setBusy(false);
  };
  return (
    <>
      <div className="grounds">
        <button type="button" aria-pressed={s.background === "sea"} onClick={() => saveSettings({ background: "sea" })}><img src={sceneUrl("dusk")} alt="" />הים, לפי השעה</button>
        <button type="button" aria-pressed={s.background === "photos"} disabled={!ids.length} onClick={() => saveSettings({ background: "photos" })}>{data.photos[ids[0]] ? <img src={data.photos[ids[0]]} alt="" /> : <span className="blank"><Icon name="photo" size={30} /></span>}התמונות שלי</button>
      </div>
      <div className="photos">
        {ids.map((id) => <div key={id}>{data.photos[id] && <img src={data.photos[id]} alt="" />}<button type="button" aria-label="הסרת התמונה" onClick={() => confirm("להסיר את התמונה מהמסך?") && removePhoto(id)}><i><Icon name="close" size={16} /></i></button></div>)}
        <label className={busy ? "busy" : ""}><input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { add(e.target.files); }} /><Icon name="plus" />{busy ? "מעלים" : "הוספת תמונות"}</label>
      </div>
      {failed && <p role="alert" className="wrong">אחת התמונות לא עלתה. אפשר לנסות שוב, או לבחור תמונה אחרת.</p>}
      {ids.length > 1 && <><h2>החלפת תמונה</h2><Choices label="קצב" options={[[60, "כל דקה"], [600, "10 דקות"], [3600, "שעה"]]} chosen={[s.photoSeconds]} onPick={(photoSeconds) => saveSettings({ photoSeconds })} /></>}
    </>
  );
}
function Apps({ data, order, setOrder }: { data: Data; order: string[] | null; setOrder: (ids: string[] | null) => void }) {
  const s = settingsOf(data.state), all = sortApps(data.tv.apps ?? [], order ? { ...s, appOrder: order } : s);
  const shown = all.filter((a) => !s.appsHidden.includes(a.id)), hidden = all.filter((a) => s.appsHidden.includes(a.id));
  if (!all.length) return <p className="empty">האפליקציות יופיעו כאן כשהטלוויזיה תידלק.</p>;
  const done = (ids: string[], final: boolean) => { setOrder(ids); if (final) saveSettings({ appOrder: ids }).then(() => setOrder(null)); };
  return (
    <>
      <DragList items={shown} onOrder={done} row={(a) => <><Tile app={a} /><span className="name">{a.label}</span><button type="button" data-still className="hide" aria-label={`הסתרת ${a.label}`} onClick={() => saveSettings({ appsHidden: [...s.appsHidden, a.id] })}><Icon name="minus" size={20} /></button></>} />
      {hidden.length > 0 && <><h2>לא מוצגות</h2>{hidden.map((a) => <button type="button" key={a.id} className="hidden-row" aria-label={`הצגת ${a.label}`} onClick={() => saveSettings({ appsHidden: s.appsHidden.filter((x) => x !== a.id), appOrder: [...shown.map((x) => x.id), a.id] })}><Tile app={a} /><span className="name">{a.label}</span><Icon name="plus" /></button>)}</>}
    </>
  );
}
const PARTS = { widgets: "ווידג׳טים", background: "רקע", apps: "אפליקציות" };
function Screen({ data }: { data: Data }) {
  const [part, setPart] = useState<keyof typeof PARTS>("widgets"), [order, setOrder] = useState<string[] | null>(null);
  const state = order ? { ...data.state, settings: { ...settingsOf(data.state), appOrder: order } } : data.state;
  return (
    <>
      <Preview data={data} state={state} />
      <div className="segments" role="tablist">{Object.entries(PARTS).map(([k, name]) => <button type="button" role="tab" key={k} aria-selected={part === k} onClick={() => setPart(k as keyof typeof PARTS)}>{name}</button>)}</div>
      {part === "widgets" ? <Widgets data={data} /> : part === "background" ? <Background data={data} /> : <Apps data={data} order={order} setOrder={setOrder} />}
    </>
  );
}

const TABS = { home: ["home", "בית", "הסלון"], remote: ["remote", "שלט", "שלט"], screen: ["screen", "מסך", "מסך"] } as const;
function App() {
  const data = useStore(), [tab, setTab] = useState<keyof typeof TABS>("home"), [settingsOpen, setSettingsOpen] = useState(false);
  if (data.phase === "loading") return <main className="loading" aria-busy="true" />;
  if (data.phase === "failed") return <main className="page"><h1>האפליקציה לא הצליחה להתחבר</h1><p>בודקים שיש אינטרנט ומנסים שוב.</p><button type="button" className="pill accent" onClick={() => location.reload()}>ניסיון נוסף</button></main>;
  if (data.phase === "pairing") return <Pair />;
  return (
    <>
      <main className="page" key={tab}>
        <header><h1>{TABS[tab][2]}</h1><Round icon="gear" label="הגדרות" onClick={() => setSettingsOpen(true)} /></header>
        {tab === "home" ? <Home data={data} /> : tab === "remote" ? <Remote data={data} /> : <Screen data={data} />}
      </main>
      <nav className="tabs">{Object.entries(TABS).map(([k, [icon, name]]) => <button type="button" key={k} aria-current={tab === k ? "page" : undefined} onClick={() => { setTab(k as keyof typeof TABS); scrollTo(0, 0); }}><Icon name={icon} />{name}</button>)}</nav>
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
start();
if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("/sw.js");
