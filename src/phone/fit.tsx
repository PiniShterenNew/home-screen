import { useEffect, useRef, useState, type PointerEvent } from "react";
import { FILL, MOST, place, whole, type Frame } from "../shared/frame";
import { settingsOf } from "../shared/model";
import { Sheet, TvPage } from "./parts";
import { fitPhoto, type Data } from "./store";

/** Moving and sizing a picture inside the shape of the television, with what stands in front of it shown in place. */
export function FitSheet({ data, id, onClose }: { data: Data; id: string; onClose: () => void }) {
  const [frame, setFrame] = useState<Frame>(settingsOf(data.state).frames[id] ?? FILL), [size, setSize] = useState<[number, number]>([0, 0]);
  const box = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, [number, number]>()), [k, setK] = useState(0);
  const [w, h] = size, least = w ? whole(w, h) : 1, at = w ? place(w, h, frame) : null;
  useEffect(() => { setK(box.current!.clientWidth / 1920); }, []);

  /** Keeps the point in the middle where the picture can reach it, so a drag back answers at once. */
  const set = (next: Frame) => {
    const zoom = Math.max(least, Math.min(MOST, next.zoom)), p = place(w, h, { ...next, zoom });
    setFrame({ zoom, x: p.width > 1920 ? (960 - p.left) / p.width : 0.5, y: p.height > 1080 ? (540 - p.top) / p.height : 0.5 });
  };
  const middle = () => { const all = [...fingers.current.values()]; return [all.reduce((s, f) => s + f[0], 0) / all.length, all.reduce((s, f) => s + f[1], 0) / all.length]; };
  const spread = () => { const [a, b] = [...fingers.current.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
  const move = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId) || !at) return;
    const [x, y] = middle(), was = spread();
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const [nx, ny] = middle(), now = spread();
    set({ zoom: frame.zoom * (was && now ? now / was : 1), x: frame.x - (nx - x) / (at.width * k), y: frame.y - (ny - y) / (at.height * k) });
  };
  const up = (e: PointerEvent) => { fingers.current.delete(e.pointerId); };
  const src = data.photos[id];
  return (
    <Sheet title="התאמה למסך" onClose={onClose} onSave={() => fitPhoto(id, frame)}>
      <div className="fit" ref={box} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, [e.clientX, e.clientY]); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <img className="behind" src={src} alt="" />
        <img src={src} alt="התמונה" draggable={false} onLoad={(e) => setSize([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])}
          style={at ? { width: at.width * k, height: at.height * k, transform: `translate(${at.left * k}px, ${at.top * k}px)` } : { opacity: 0 }} />
        <TvPage data={data} clear />
      </div>
      <p className="soft">גוררים כדי להזיז, וצובטים בשתי אצבעות כדי להגדיל. השעון והכרטיסים מופיעים כאן במקום שלהם.</p>
      <label className="zoom"><span>גודל</span><input type="range" min={0} max={1} step={0.001} value={Math.log(frame.zoom / least) / Math.log(MOST / least)} onChange={(e) => set({ ...frame, zoom: least * (MOST / least) ** +e.target.value })} /></label>
      <div className="choices">
        <button type="button" aria-pressed={frame.zoom === 1} onClick={() => set({ ...frame, zoom: 1 })}>מילוי המסך</button>
        <button type="button" aria-pressed={frame.zoom === least && least < 1} onClick={() => set({ ...frame, zoom: least })}>תמונה שלמה</button>
      </div>
    </Sheet>
  );
}
