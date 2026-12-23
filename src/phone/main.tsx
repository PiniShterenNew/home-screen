import "@fontsource-variable/heebo";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { countdownText, liveNotes, NEWS, settingsOf, sortApps, type Note, type WidgetId } from "../shared/model";
import { sceneUrl } from "../shared/scene";
import { Icon, type IconName } from "./icons";
import "./phone.css";
import { fly, smoothly, tap } from "./motion";
import { DragList, Preview, Round, Segments, Sheet, Tile } from "./parts";
import { FitSheet, Fitted } from "./fit";
import { Art, Remote, powerOff } from "./remote";
import { Scan } from "./scan";
import { Choices, SettingsSheet, WidgetSheet } from "./sheets";
import { addNote, addPhoto, isOn, join, myName, now, pinNote, press, removeNote, removePhoto, restoreNote, saveSettings, start, useStore, type Data } from "./store";

/* ---------- pairing ---------- */
function Pair() {
  const [code, setCode] = useState(""), [wrong, setWrong] = useState(false), [busy, setBusy] = useState(false), [help, setHelp] = useState(false), [scan, setScan] = useState(false);
  // on an iPhone the browser and the app on the home screen do not share a pairing
  const inBrowser = /iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches;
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
        <p>{inBrowser ? "קודם מוסיפים את האפליקציה למסך הבית: כפתור השיתוף, ואז \"הוספה למסך הבית\". פותחים אותה משם וסורקים." : "על הטלוויזיה מופיע ריבוע לסריקה. סורקים פעם אחת וזהו."}</p>
        <button type="button" className="pill accent big" disabled={busy} onClick={() => setScan(true)}><Icon name="scan" size={24} />סריקת הקוד מהטלוויזיה</button>
        <p className="or">או מקלידים את שש הספרות שלידו</p>
        <label className="code" dir="ltr">
          <input aria-label="קוד מהטלוויזיה" inputMode="numeric" autoComplete="one-time-code" value={code} disabled={busy} onChange={(e) => type(e.target.value)} />
          {Array.from({ length: 6 }, (_, i) => <span key={i} className={i === code.length && !busy ? "next" : ""}>{code[i]}</span>)}
        </label>
        <p role="status" className="wrong">{wrong ? "הקוד לא נכון, או שכבר התחלף. מקלידים את מה שמופיע עכשיו." : busy ? "מתחברים" : ""}</p>
        <button type="button" className="link" onClick={() => setHelp(true)}>אין קוד על המסך</button>
      </div>
      {scan && <Scan onClose={() => setScan(false)} onCode={(c) => { setScan(false); type(c); }} />}
      {help && <Sheet title="איך מציגים קוד" onClose={() => setHelp(false)}><p>בשלט של הטלוויזיה לוחצים על כפתור הבית. בסוף שורת האפליקציות יש "חיבור טלפון". לוחצים עליו, והריבוע מופיע יחד עם הקוד.</p></Sheet>}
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
function Home({ data, onRemote }: { data: Data; onRemote: () => void }) {
  const [text, setText] = useState(""), [until, setUntil] = useState("always"), [choose, setChoose] = useState(false);
  const [open, setOpen] = useState<string | null>(null), [undo, setUndo] = useState<{ id: string; note: Note } | null>(null), timer = useRef(0);
  const playing = isOn(data) && data.connected ? data.tv.playing : null;
  const notes = liveNotes(data.state, now()), area = useRef<HTMLTextAreaElement>(null);
  const paper = useRef<HTMLFormElement>(null), [leaving, setLeaving] = useState("");
  const send = () => {
    if (!text.trim()) return;
    tap();
    area.current!.blur();
    fly(paper.current!, document.querySelector<HTMLElement>(".tv")!);
    addNote(text.trim(), UNTIL[until][1]()); setText(""); setUntil("always");
  };
  const erase = (id: string, note: Note) => { setLeaving(id); setTimeout(() => { removeNote(id); setLeaving(""); }, 240); setOpen(null); setUndo({ id, note }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setUndo(null), 5000); };
  useEffect(() => { const a = area.current!; a.style.height = "auto"; a.style.height = Math.min(a.scrollHeight, 190) + "px"; }, [text]);
  return (
    <>
      {data.tv.note && isOn(data) && <div className="bar"><p>הפתק מוצג עכשיו על כל המסך</p><button type="button" className="pill" onClick={() => press("dismiss")}>סגירה</button></div>}
      {playing && !data.tv.note && <div className="bar"><button type="button" className="bar-main" onClick={onRemote}><Art data={data} playing={playing} /><p dir="auto">{playing.title ?? "מתנגן עכשיו"}<small>{playing.by}</small></p></button><Round icon={playing.on ? "pause" : "playing"} label={playing.on ? "השהיה" : "ניגון"} onClick={() => { tap(); press("playPause"); }} /></div>}
      <form className="compose" ref={paper} onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea ref={area} rows={2} maxLength={300} aria-label="פתק למסך" placeholder="מה לכתוב על המסך?" value={text} onChange={(e) => setText(e.target.value)} />
        <div><button type="button" className="pill" onClick={() => setChoose(true)}><Icon name="clock" size={18} />{UNTIL[until][0]}</button><span className="grow" /><Round icon="send" label="הצגה על המסך" disabled={!text.trim()} onClick={send} /></div>
      </form>
      <ul className="notes">
        {Object.entries(data.waiting).map(([id, n]) => <li key={id}><div className="note waiting"><Icon name="clock" size={22} /><span dir="auto">{n.text}<small>{data.connected ? "נשלח" : "מחכה לחיבור"}</small></span></div></li>)}
        {notes.filter((n) => !data.waiting[n.id]).map(({ id, ...n }) => (
          <li key={id} className={leaving === id ? "leaving" : undefined}><div>
            <button type="button" className="note" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
              {n.pinned && <Icon name="pin" size={22} />}<span dir="auto">{n.text}{id === notes[0].id && <small>{[n.by && n.by !== myName() ? n.by : "", id === data.tv.shown ? "הוצג על הטלוויזיה" : "מופיע במסך הבית"].filter(Boolean).join(", ")}</small>}</span><time>{whenText(n.at)}</time>
            </button>
            <div className={"actions" + (open === id ? " open" : "")} inert={open !== id}><div><button type="button" className="pill" onClick={() => { pinNote(id, !n.pinned); setOpen(null); }}><Icon name="pin" size={18} />{n.pinned ? "ביטול הצמדה" : "הצמדה למעלה"}</button><button type="button" className="pill" onClick={() => erase(id, n)}><Icon name="close" size={18} />מחיקה</button></div></div>
          </div></li>
        ))}
        {!notes.length && !Object.keys(data.waiting).length && <li className="empty">כאן יופיעו הפתקים שכתבת. כל פתק חדש עולה על הטלוויזיה לכמה שניות, מעל כל מה שפועל, והסרט או השיר מחכים.</li>}
      </ul>
      {undo && <div className="toast" role="status">הפתק נמחק<button type="button" onClick={() => { restoreNote(undo.id, undo.note); setUndo(null); }}>ביטול</button></div>}
      {choose && <Sheet title="כמה זמן להציג" onClose={() => setChoose(false)}><Choices label="משך" options={Object.entries(UNTIL).map(([k, v]) => [k, v[0]])} chosen={[until]} onPick={(k) => { tap(); smoothly(() => { setUntil(k); setChoose(false); }, "sheet"); }} /></Sheet>}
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
      <p className="soft">מזג האוויר קבוע. לידו מתחלפים פעם בדקה התחזית והשאר.</p>
      {edit && <WidgetSheet id={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
function Background({ data }: { data: Data }) {
  const s = settingsOf(data.state), ids = Object.keys(data.state.photos ?? {}), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false), [fit, setFit] = useState("");
  const add = async (files: FileList | null) => {
    setBusy(true); setFailed(false);
    try { let id = ""; for (const f of files ?? []) id = await addPhoto(f); if (id) await saveSettings({ background: "photos" }); if (files?.length === 1) setFit(id); } catch { setFailed(true); }
    setBusy(false);
  };
  return (
    <>
      <div className="grounds">
        <button type="button" aria-pressed={s.background === "sea"} onClick={() => saveSettings({ background: "sea" })}><img src={sceneUrl("dusk")} alt="" />הים, לפי השעה</button>
        <button type="button" aria-pressed={s.background === "photos"} disabled={!ids.length} onClick={() => saveSettings({ background: "photos" })}>{data.photos[ids[0]] ? <img src={data.photos[ids[0]]} alt="" /> : <span className="blank"><Icon name="photo" size={30} /></span>}התמונות שלי</button>
      </div>
      <div className="photos">
        {ids.map((id) => <div key={id}>{data.photos[id] && <button type="button" className="photo" aria-label="התאמת התמונה למסך" onClick={() => setFit(id)}><Fitted src={data.photos[id]} frame={s.frames[id]} /><span><Icon name="crop" size={17} />התאמה למסך</span></button>}<button type="button" className="remove" aria-label="הסרת התמונה" onClick={() => confirm("להסיר את התמונה מהמסך?") && removePhoto(id)}><i><Icon name="close" size={16} /></i></button></div>)}
        <label className={busy ? "busy" : ""}><input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => { add(e.target.files); }} /><Icon name="plus" size={22} />{busy ? "מעלים" : "הוספת תמונות"}</label>
      </div>
      {fit && data.photos[fit] && <FitSheet data={data} id={fit} onClose={() => setFit("")} />}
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
type Part = keyof typeof PARTS;
function Screen({ data, order, setOrder }: { data: Data; order: string[] | null; setOrder: (ids: string[] | null) => void }) {
  const [part, setPart] = useState<Part>("widgets"), names = Object.keys(PARTS) as Part[];
  return (
    <>
      <Segments options={names} value={part} onPick={(next) => smoothly(() => setPart(next), names.indexOf(next) > names.indexOf(part) ? "on" : "back")}>{(k) => PARTS[k]}</Segments>
      <div className="part">{part === "widgets" ? <Widgets data={data} /> : part === "background" ? <Background data={data} /> : <Apps data={data} order={order} setOrder={setOrder} />}</div>
    </>
  );
}

/** The app lies in the light of what the television shows: its picture, or the cover of what plays. */
function Backdrop({ data, tab }: { data: Data; tab: Tab }) {
  const s = settingsOf(data.state), hour = new Date().getHours(), on = isOn(data) && data.connected;
  const photo = s.background === "photos" ? data.photos[Object.keys(data.state.photos ?? {})[0]] : undefined;
  const art = tab === "remote" && on ? data.tv.playing?.art : undefined;
  const src = art || photo || sceneUrl(hour >= 7 && hour < 16 ? "day" : hour === 16 || hour === 17 || hour === 6 ? "dusk" : "night");
  const [shown, setShown] = useState([src]);
  useEffect(() => { setShown((last) => (last.at(-1) === src ? last : [last.at(-1)!, src])); }, [src]);
  return <div className={"backdrop" + (on ? "" : " dark")} aria-hidden>{shown.map((image) => <img key={image.slice(-80) + image.length} src={image} alt="" />)}</div>;
}

const TABS = { home: ["home", "בית"], remote: ["remote", "שלט"], screen: ["screen", "מסך"] } as const;
type Tab = keyof typeof TABS;
const ORDER = Object.keys(TABS) as Tab[];
function App() {
  const data = useStore(), [tab, setTab] = useState<Tab>("home"), [settingsOpen, setSettingsOpen] = useState(false), [order, setOrder] = useState<string[] | null>(null);
  if (data.phase === "loading") return <main className="loading" aria-busy="true"><img src="/icon-192.png" alt="" /></main>;
  if (data.phase === "failed") return <main className="page"><h1>האפליקציה לא הצליחה להתחבר</h1><p>בודקים שיש אינטרנט ומנסים שוב.</p><button type="button" className="pill accent" onClick={() => location.reload()}>ניסיון נוסף</button></main>;
  if (data.phase === "pairing") return <Pair />;
  const on = isOn(data) && data.connected, current = data.tv.apps?.find((a) => a.id === data.tv.app);
  const go = (next: Tab) => smoothly(() => { setTab(next); scrollTo(0, 0); }, ORDER.indexOf(next) > ORDER.indexOf(tab) ? "on" : "back");
  const state = order ? { ...data.state, settings: { ...settingsOf(data.state), appOrder: order } } : data.state;
  return (
    <>
      <Backdrop data={data} tab={tab} />
      <main className="page">
        <header>
          <h1>{{ home: "הסלון", remote: "שלט", screen: "המסך" }[tab]}<small>{!data.connected ? "אין חיבור לאינטרנט" : !on ? "הטלוויזיה כבויה" : current ? `פתוח עכשיו: ${current.label}` : "הטלוויזיה במסך הבית"}</small></h1>
          {tab === "remote" && on && data.tv.remote === "ready" && <Round icon="power" label="כיבוי הטלוויזיה" onClick={powerOff} />}
          <Round icon="gear" label="הגדרות" onClick={() => setSettingsOpen(true)} />
        </header>
        <Preview data={data} state={state} hidden={tab === "remote"} />
        <div className="content" key={tab}>
          {tab === "home" ? <Home data={data} onRemote={() => go("remote")} /> : tab === "remote" ? <Remote data={data} /> : <Screen data={data} order={order} setOrder={setOrder} />}
        </div>
      </main>
      <nav><Segments className="tabs" role="link" options={ORDER} value={tab} onPick={go}>{(k) => <><Icon name={TABS[k][0]} />{TABS[k][1]}</>}</Segments></nav>
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
start();
if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("/sw.js");
