import type { Frame } from "./frame";
export type WidgetId = "weather" | "countdown" | "shabbat" | "calendar" | "news" | "markets";
export const NEWS = { ynet: "ynet", globes: "גלובס" } as const;
export const CURRENCIES = { USD: "דולר", EUR: "אירו", GBP: "ליש״ט" } as const;

export interface Note { text: string; at: number; until?: number | null; pinned?: boolean | null; by?: string }
export interface Settings {
  widgets: WidgetId[];
  background: "sea" | "photos";
  photoSeconds: number;
  frames: Record<string, Frame>;
  restMinutes: number;
  countdown: { label: string; date: string };
  calendarUrl: string;
  news: keyof typeof NEWS;
  currencies: (keyof typeof CURRENCIES)[];
  symbols: string[];
  appOrder: string[];
  appsHidden: string[];
}
export interface HomeState {
  notes?: Record<string, Note>;
  photos?: Record<string, number>;
  settings?: Partial<Settings>;
  joined?: number;
  /** Since when the television was turned off from a phone. The box itself stays awake, or nothing could reach it. */
  command?: { off?: number | null };
}
export interface TvApp { id: string; label: string; image: string }
export interface Playing { app: string; on: boolean; title?: string; by?: string; art?: string; at?: number; length?: number; can: ("seek" | "next" | "previous")[] }
/** What the box tells: volume counts its own steps, remote says whether it may press keys, note whether one covers the screen now. */
export interface TvStatus {
  seen?: number; on?: boolean; app?: string; apps?: TvApp[]; back?: boolean; remote?: "ready" | "ask" | "off" | null;
  volume?: number; max?: number; muted?: boolean; playing?: Playing | null; note?: boolean; shown?: string;
}

export const DEFAULTS: Settings = {
  widgets: ["weather", "shabbat"], background: "sea", photoSeconds: 60, frames: {}, restMinutes: 5,
  countdown: { label: "", date: "" }, calendarUrl: "", news: "ynet", currencies: ["USD", "EUR"], symbols: [],
  appOrder: [], appsHidden: [],
};
// The database drops empty lists, so once settings were saved a missing list means an empty one.
export const settingsOf = (state: HomeState): Settings => state.settings
  ? { ...DEFAULTS, widgets: [], currencies: [], ...state.settings } : DEFAULTS;

export type NoteRow = Note & { id: string };
/** Live notes: the pinned one first, then the newest. */
export const liveNotes = (state: HomeState, now: number): NoteRow[] =>
  Object.entries(state.notes ?? {}).map(([id, n]) => ({ ...n, id }))
    .filter((n) => !n.until || n.until > now)
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.at - a.at);

export function sortApps<T extends { id: string; label: string }>(apps: T[], s: Settings): T[] {
  const rank = (a: T) => { const i = s.appOrder.indexOf(a.id); return i < 0 ? 999 : i; };
  return [...apps].sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
}

/** Whole days from today to an ISO date, by the calendar in Israel. */
export function daysTo(date: string, now = new Date()): number {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(now);
  return Math.round((Date.parse(date) - Date.parse(today)) / 864e5);
}
export function countdownText(c: Settings["countdown"], now = new Date()): { big: string; text: string } {
  const label = c.label || "התאריך";
  const days = c.date ? daysTo(c.date, now) : NaN;
  if (Number.isNaN(days)) return { big: "", text: "עוד לא נבחר תאריך" };
  if (days < 0) return { big: "", text: `${label} כבר עבר` };
  if (days === 0) return { big: "", text: `היום ${label}` };
  if (days === 1) return { big: "", text: `מחר ${label}` };
  return { big: String(days), text: `ימים עד ${label}` };
}
