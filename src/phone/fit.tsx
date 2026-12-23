import { useEffect, useRef, useState, type PointerEvent } from "react";
import { FILL, MOST, natural, paint, place, soft, whole, type Frame } from "../shared/frame";
import { settingsOf } from "../shared/model";
import { Sheet, TvPage } from "./parts";
import { fitPhoto, type Data } from "./store";

/** Moving and sizing a picture inside the shape of the television, with what stands in front of it shown in place. */
export function FitSheet({ data, id, onClose }: { data: Data; id: string; onClose: () => void }) {
  const [frame, setFrame] = useState<Frame>(settingsOf(data.state).frames[id] ?? FILL), [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), around = useRef<HTMLCanvasElement>(undefined), fingers = useRef(new Map<number, [number, number]>());
  const w = picture?.naturalWidth ?? 0, h = picture?.naturalHeight ?? 0, least = w ? whole(w, h) : 1, at = w ? place(w, h, frame) : null;
  useEffect(() => {
    const image = new Image();
    image.src = data.photos[id];
    image.decode().then(() => {
      around.current = soft(image, 480, 270);
      if (!settingsOf(data.state).frames[id]) setFrame(natural(image.naturalWidth, image.naturalHeight));
      setPicture(image);
    }, onClose);
  }, []);
  useEffect(() => { if (picture) paint(canvas.current!.getContext("2d")!, picture, frame, around.current); }, [picture, frame]);

  /** Keeps the point where the picture can reach it, so a drag back answers at once. */
  const set = (next: Frame) => {
    const zoom = Math.max(least, Math.min(MOST, next.zoom)), p = place(w, h, { ...next, zoom });
    const point = (from: number, size: number, room: number, was: number) => (size > room ? (room / 2 - from) / size : Math.max(0, Math.min(1, was)));
    setFrame({ zoom, x: point(p.left, p.width, 1920, next.x), y: point(p.top, p.height, 1080, next.y) });
  };
  const middle = () => { const all = [...fingers.current.values()]; return [all.reduce((s, f) => s + f[0], 0) / all.length, all.reduce((s, f) => s + f[1], 0) / all.length]; };
  const spread = () => { const [a, b] = [...fingers.current.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
  const move = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId) || !at) return;
    const [x, y] = middle(), was = spread();
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const [nx, ny] = middle(), now = spread();
    const k = box.current!.clientWidth / 1920, by = (d: number, size: number, room: number) => d / k / (size > room ? size : Math.max(60, room - size));
    set({ zoom: frame.zoom * (was && now ? now / was : 1), x: frame.x - by(nx - x, at.width, 1920), y: frame.y - by(ny - y, at.height, 1080) });
  };
  const up = (e: PointerEvent) => { fingers.current.delete(e.pointerId); };
  return (
    <Sheet title="התאמה למסך" onClose={onClose} onSave={() => fitPhoto(id, frame)}>
      <div className="fit" ref={box} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, [e.clientX, e.clientY]); }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} width={1050} height={591} role="img" aria-label="התמונה כמו שתיראה בטלוויזיה" />
        <TvPage data={data} clear />
      </div>
      <p className="soft">גוררים כדי להזיז, וצובטים כדי להגדיל. השעון והכרטיסים מופיעים כאן במקום שלהם.</p>
      <label className="zoom"><span>גודל</span><input type="range" min={0} max={1} step={0.001} value={Math.log(frame.zoom / least) / Math.log(MOST / least)} onChange={(e) => set({ ...frame, zoom: least * (MOST / least) ** +e.target.value })} /></label>
      <div className="choices">
        <button type="button" aria-pressed={frame.zoom === 1} onClick={() => set({ ...frame, zoom: 1 })}>מילוי המסך</button>
        <button type="button" aria-pressed={frame.zoom === least && least < 1} onClick={() => setFrame({ x: 1, y: 0.5, zoom: least })}>תמונה שלמה</button>
      </div>
    </Sheet>
  );
}

/** The picture exactly as the television shows it. */
export function Fitted({ src, frame }: { src: string; frame?: Frame }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const image = new Image();
    image.src = src;
    image.decode().then(() => canvas.current && paint(canvas.current.getContext("2d")!, image, frame), () => {});
  }, [src, frame]);
  return <canvas ref={canvas} width={800} height={450} />;
}
