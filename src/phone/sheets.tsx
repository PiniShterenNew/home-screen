import { useState } from "react";
import { countdownText, CURRENCIES, NEWS, type Settings, type WidgetId } from "../shared/model";
import { Icon } from "./icons";
import { Round, Sheet } from "./parts";
import { myName, removeMember, saveSettings, setMyName, settings, useStore } from "./store";

const DAYS = ["א", "ב", "ג", "ד", "ה", "ו", "ש"];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
function MonthPicker({ value, onPick }: { value: string; onPick: (date: string) => void }) {
  const first = value ? new Date(value + "T12:00") : new Date();
  const [month, setMonth] = useState(first.getFullYear() * 12 + first.getMonth());
  const y = Math.floor(month / 12), m = month % 12, today = new Date(), todayIso = iso(today.getFullYear(), today.getMonth(), today.getDate());
  return (
    <div className="month">
      <div className="month-head"><strong>{new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric" }).format(new Date(y, m, 1))}</strong>
        <Chevron label="החודש הקודם" flip onClick={() => setMonth(month - 1)} /><Chevron label="החודש הבא" onClick={() => setMonth(month + 1)} /></div>
      <div className="days">
        {DAYS.map((d) => <span key={d}>{d}</span>)}
        {Array.from({ length: new Date(y, m, 1).getDay() }, (_, i) => <i key={i} />)}
        {Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => { const date = iso(y, m, i + 1); return <button type="button" key={date} disabled={date < todayIso} aria-pressed={date === value} onClick={() => onPick(date)}>{i + 1}</button>; })}
      </div>
    </div>
  );
}
const Chevron = ({ label, onClick, flip }: { label: string; onClick: () => void; flip?: boolean }) => (
  <button type="button" className="round" aria-label={label} onClick={onClick}><svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={flip ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} /></svg></button>
);
export function Choices<T extends string | number>({ options, chosen, onPick, label }: { options: [T, string][]; chosen: T[]; onPick: (v: T) => void; label: string }) {
  return <div className="choices" role="group" aria-label={label}>{options.map(([v, name]) => <button type="button" key={v} aria-pressed={chosen.includes(v)} onClick={() => onPick(v)}>{name}</button>)}</div>;
}
const entries = <K extends string>(o: Record<K, string>) => Object.entries(o) as [K, string][];

export function WidgetSheet({ id, onClose }: { id: WidgetId; onClose: () => void }) {
  const [s, setS] = useState<Settings>(settings), patch = (p: Partial<Settings>) => setS({ ...s, ...p });
  const save = (...keys: (keyof Settings)[]) => () => { saveSettings(Object.fromEntries(keys.map((k) => [k, s[k]]))); };
  if (id === "countdown") {
    const c = countdownText(s.countdown);
    return (
      <Sheet title="ספירה לאחור" onClose={onClose} onSave={save("countdown")}>
        <div className="result lcd">{c.big && <b>{c.big}</b>}<span>{c.text}</span></div>
        <label className="field"><span>שם</span><input value={s.countdown.label} maxLength={40} placeholder="יום ההולדת" onChange={(e) => patch({ countdown: { ...s.countdown, label: e.target.value } })} /></label>
        <MonthPicker value={s.countdown.date} onPick={(date) => patch({ countdown: { ...s.countdown, date } })} />
      </Sheet>
    );
  }
  if (id === "calendar") return (
    <Sheet title="יומן" onClose={onClose} onSave={save("calendarUrl")}>
      <p>שלושת האירועים הבאים שלך, עד שבועיים קדימה.</p>
      <label className="field tall"><span>כתובת היומן</span><input dir="ltr" type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" value={s.calendarUrl} onChange={(e) => patch({ calendarUrl: e.target.value.trim() })} /></label>
      <p className="soft">ביומן Google במחשב: הגדרות, בוחרים את היומן, ואז "כתובת סודית בפורמט iCal". מעתיקים ומדביקים כאן. עובד גם עם iCloud ו־Outlook.</p>
    </Sheet>
  );
  if (id === "news") return (
    <Sheet title="חדשות" onClose={onClose} onSave={save("news")}><p>שתי הכותרות האחרונות מתוך:</p><Choices label="מקור" options={entries(NEWS)} chosen={[s.news]} onPick={(news) => patch({ news })} /></Sheet>
  );
  if (id === "markets") return (
    <Sheet title="שערים" onClose={onClose} onSave={save("currencies", "symbols")}>
      <p>מטבעות מול השקל</p>
      <Choices label="מטבעות" options={entries(CURRENCIES)} chosen={s.currencies} onPick={(c) => patch({ currencies: s.currencies.includes(c) ? s.currencies.filter((x) => x !== c) : [...s.currencies, c] })} />
      <label className="field tall"><span>מניות ומדדים, לפי סימול</span><input dir="ltr" autoCapitalize="characters" autoCorrect="off" placeholder="AAPL, ^TA125.TA" defaultValue={s.symbols.join(", ")} onChange={(e) => patch({ symbols: e.target.value.split(/[\s,]+/).filter(Boolean).slice(0, 3) })} /></label>
      <p className="soft">עד שלוש. הסימולים הם אלה של Yahoo Finance.</p>
    </Sheet>
  );
  return null;
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const d = useStore(), s = settings();
  return (
    <Sheet title="הגדרות" onClose={onClose}>
      <label className="field"><span>השם שלך</span><input defaultValue={myName()} maxLength={20} autoComplete="given-name" onChange={(e) => setMyName(e.target.value)} /></label>
      <p className="soft">השם מופיע על הטלוויזיה ליד כל פתק ששלחת מהטלפון הזה.</p>
      <h2>מצב מנוחה בטלוויזיה</h2>
      <p className="soft">אחרי הזמן הזה בלי שלט נשארים רק השעון, התאריך והטמפרטורה.</p>
      <Choices label="זמן עד מנוחה" options={[[5, "5 דקות"], [15, "15 דקות"], [60, "שעה"], [0, "אף פעם"]]} chosen={[s.restMinutes]} onPick={(restMinutes) => saveSettings({ restMinutes })} />
      <h2>טלפונים מחוברים</h2>
      <ul className="members">{Object.entries(d.members).map(([uid, m]) => (
        <li key={uid}><Icon name="phone" /><span>{m.name}{uid === d.me && " (הטלפון הזה)"}<small>מחובר מ־{new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long" }).format(m.at)}</small></span>
          <Round icon="close" label={`ניתוק ${m.name}`} onClick={() => { if (confirm(uid === d.me ? "לנתק את הטלפון הזה? כדי לחזור תצטרך קוד חדש מהטלוויזיה." : `לנתק את ${m.name}?`)) removeMember(uid); }} /></li>
      ))}</ul>
      <p className="soft">כדי לחבר טלפון נוסף בוחרים "חיבור טלפון" בסוף שורת האפליקציות בטלוויזיה, וסורקים את הקוד שמופיע.</p>
    </Sheet>
  );
}
