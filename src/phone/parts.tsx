import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { HomeState, TvApp } from "../shared/model";
import { Icon, type IconName } from "./icons";
import { smoothly, tap } from "./motion";
import { isOn, type Data } from "./store";

export { tap };
export function Round({ icon, label, onClick, accent, disabled }: { icon: IconName; label: string; onClick: () => void; accent?: boolean; disabled?: boolean }) {
  return <button type="button" className={"round" + (accent ? " accent" : "")} aria-label={label} onClick={onClick} disabled={disabled}><Icon name={icon} size={22} /></button>;
}
export function Tile({ app }: { app: TvApp }) { return app.image ? <img className="tile" src={app.image} alt="" /> : <span className="tile">{app.label}</span>; }

/** The TV page itself, small, fed with what the TV is fed. Clear leaves out the picture behind it. */
export function TvPage({ data, state = data.state, clear }: { data: Data; state?: HomeState; clear?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const send = () => frame.current?.contentWindow?.postMessage({ home: state, apps: data.tv.apps, photos: data.photos }, location.origin);
  useEffect(() => {
    const ready = (e: MessageEvent) => { if (e.source === frame.current?.contentWindow) send(); };
    addEventListener("message", ready);
    send();
    return () => removeEventListener("message", ready);
  }, [state, data.tv.apps, data.photos]);
  return <iframe ref={frame} src={"/tv/?preview" + (clear ? "&clear" : "")} title="מה שמופיע על הטלוויזיה" tabIndex={-1} />;
}
/** The television as an object: dark glass when off, and it comes to life when it is turned on. */
export function Preview({ data, state, hidden }: { data: Data; state?: HomeState; hidden?: boolean }) {
  const on = isOn(data) && data.connected;
  return (
    <div className={"tv" + (on ? " on" : "")} hidden={hidden}>
      <div className="glass"><TvPage data={data} state={state} /></div>
      <p className="off-text" aria-hidden={on}><strong>{data.connected ? "הטלוויזיה כבויה" : "אין חיבור לאינטרנט"}</strong>{data.connected ? "מה שתכתוב יופיע כשתידלק" : "מה שתכתוב יישלח כשהחיבור יחזור"}</p>
    </div>
  );
}
/** One of a few, with a thumb that slides to the chosen one. */
export function Segments<T extends string>({ options, value, onPick, className = "segments", role = "tab", children }: { options: T[]; value: T; onPick: (v: T) => void; className?: string; role?: "tab" | "link"; children: (v: T) => ReactNode }) {
  return (
    <div className={className} role={role === "tab" ? "tablist" : undefined} style={{ "--n": options.length, "--at": options.indexOf(value) } as object}>
      <i aria-hidden />
      {options.map((v) => <button type="button" key={v} {...(role === "tab" ? { role, "aria-selected": v === value } : { "aria-current": v === value ? "page" as const : undefined })} onClick={() => { if (v !== value) { tap(); onPick(v); } }}>{children(v)}</button>)}
    </div>
  );
}

export function Sheet({ title, onClose, onSave, children }: { title: string; onClose: () => void; onSave?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), from = useRef<number | null>(null), [dy, setDy] = useState(0);
  useEffect(() => { ref.current?.showModal(); }, []);
  const close = () => smoothly(onClose, "sheet");
  const end = () => { if (dy > 110) close(); from.current = null; setDy(0); };
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="sheet-body" style={dy ? { transform: `translateY(${dy}px)`, transition: "none" } : undefined}>
        <div className="grab" onPointerDown={(e) => { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => from.current !== null && setDy(Math.max(0, e.clientY - from.current))} onPointerUp={end} onPointerCancel={end} />
        <header><h1>{title}</h1><button type="button" className={"pill" + (onSave ? " accent" : "")} onClick={() => { onSave?.(); close(); }}>{onSave ? "שמירה" : "סגירה"}</button></header>
        {children}
      </div>
    </dialog>
  );
}

/** A list whose rows are dragged into order: by the handle at once, by the row after a short hold. */
const ROW = 58, HOLD = 260;
export function DragList<T extends { id: string; label: string }>({ items, onOrder, row }: { items: T[]; onOrder: (ids: string[], done: boolean) => void; row: (item: T) => ReactNode }) {
  const [drag, setDrag] = useState<{ id: string; y: number } | null>(null);
  const live = useRef({ ids: [] as string[], start: 0, y0: 0, id: "", timer: 0, x0: 0 }), box = useRef<HTMLDivElement>(null);
  const ids = items.map((i) => i.id);
  if (!drag) live.current.ids = ids;
  const place = (id: string, to: number) => { const next = live.current.ids.filter((x) => x !== id); next.splice(Math.max(0, Math.min(ids.length - 1, to)), 0, id); return next; };

  // While a row is held the page must not scroll under it, and only a non-passive listener can say so.
  useEffect(() => {
    const el = box.current!, stop = (e: TouchEvent) => { if (live.current.id) e.preventDefault(); };
    el.addEventListener("touchmove", stop, { passive: false });
    return () => el.removeEventListener("touchmove", stop);
  }, []);
  const lift = (id: string) => { const l = live.current; l.id = id; l.start = l.ids.indexOf(id); tap(); setDrag({ id, y: l.start * ROW }); };
  const down = (e: PointerEvent, id: string) => {
    if (e.button || (e.target as HTMLElement).closest("[data-still]")) return;
    const l = live.current;
    l.y0 = e.clientY; l.x0 = e.clientX;
    if ((e.target as HTMLElement).closest(".handle")) lift(id); else l.timer = window.setTimeout(() => lift(id), HOLD);
    const move = (ev: globalThis.PointerEvent) => {
      if (!l.id) { if (Math.hypot(ev.clientX - l.x0, ev.clientY - l.y0) > 8) finish(); return; }
      const y = Math.max(0, Math.min((ids.length - 1) * ROW, l.start * ROW + ev.clientY - l.y0)), next = place(l.id, Math.round(y / ROW));
      setDrag({ id: l.id, y });
      if (next.join() !== l.ids.join()) { l.ids = next; onOrder(next, false); }
    };
    const finish = () => {
      clearTimeout(l.timer);
      removeEventListener("pointermove", move); removeEventListener("pointerup", finish); removeEventListener("pointercancel", finish);
      if (l.id) onOrder(l.ids, true);
      l.id = "";
      setDrag(null);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", finish); addEventListener("pointercancel", finish);
  };
  return (
    <div className="drag-list" role="list" ref={box} style={{ height: items.length * ROW }}>
      {[...items].sort((a, b) => a.id.localeCompare(b.id)).map((item) => {
        const at = ids.indexOf(item.id), on = drag?.id === item.id;
        return (
          <div key={item.id} role="listitem" className={"drag-row" + (on ? " lifted" : "")} onPointerDown={(e) => down(e, item.id)} onContextMenu={(e) => e.preventDefault()}
            style={{ transform: `translateY(${on ? drag.y : at * ROW}px)${on ? " scale(1.03)" : ""}` }}>
            {row(item)}
            <button type="button" className="handle" aria-label={`${item.label}, מקום ${at + 1}. חצים למעלה ולמטה משנים את הסדר`}
              onKeyDown={(e) => { const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (d) { e.preventDefault(); onOrder(place(item.id, at + d), true); } }}><Icon name="grip" size={22} /></button>
          </div>
        );
      })}
    </div>
  );
}
