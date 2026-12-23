/** Which part of a picture the television shows: a point, 0 to 1, and the size, where 1 just fills the screen. */
export interface Frame { x: number; y: number; zoom: number }
export const FILL: Frame = { x: 0.5, y: 0.5, zoom: 1 };
export const MOST = 4;
/** The zoom at which all of the picture is seen. */
export const whole = (w: number, h: number) => Math.min(1920 / w, 1080 / h) / Math.max(1920 / w, 1080 / h);
/** Until someone fits it: a wide picture fills the screen, any other is seen whole, on the side away from the clock. */
export const natural = (w: number, h: number): Frame => (w / h > 1.5 ? FILL : { x: 1, y: 0.5, zoom: whole(w, h) });

/** Where the picture lies on a 1920 by 1080 screen. A side with room to spare slides in that room, the other never leaves a gap. */
export function place(w: number, h: number, f: Frame) {
  const scale = Math.max(1920 / w, 1080 / h) * f.zoom, width = w * scale, height = h * scale;
  const at = (point: number, size: number, room: number) => (size <= room ? (room - size) * (1 - point) : Math.min(0, Math.max(room - size, room / 2 - point * size)));
  return { left: at(f.x, width, 1920), top: at(f.y, height, 1080), width, height };
}

type Picture = HTMLImageElement | HTMLCanvasElement;
function sheet(w: number, h: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  return [canvas, g] as const;
}
/** The picture out of focus, by making it tiny and large again: Safari has no blur for a canvas. */
export function soft(image: Picture, w: number, h: number, across = 24) {
  const iw = "naturalWidth" in image ? image.naturalWidth : image.width, ih = "naturalHeight" in image ? image.naturalHeight : image.height;
  let last: Picture = image, width = iw, height = ih;
  // halving keeps every pixel in the average
  while (width > across * 2) { width = Math.ceil(width / 2); height = Math.ceil(height / 2); const [c, g] = sheet(width, height); g.drawImage(last, 0, 0, width, height); last = c; }
  while (width < w / 2) { width *= 2; height *= 2; const [c, g] = sheet(width, height); g.drawImage(last, 0, 0, width, height); last = c; }
  const [canvas, g] = sheet(w, h), scale = Math.max(w / width, h / height);
  g.drawImage(last, (w - width * scale) / 2, (h - height * scale) / 2, width * scale, height * scale);
  return canvas;
}
const FADE = 260;
/** Draws the fitted picture. Where it ends before the screen does, it melts into a soft copy of itself. */
export function paint(g: CanvasRenderingContext2D, image: HTMLImageElement, f: Frame | undefined, around?: HTMLCanvasElement) {
  const { width: W, height: H } = g.canvas, k = W / 1920, w = image.naturalWidth, h = image.naturalHeight, at = place(w, h, f ?? natural(w, h));
  g.imageSmoothingQuality = "high";
  if (at.width > 1919 && at.height > 1079) return g.drawImage(image, at.left * k, at.top * k, at.width * k, at.height * k);
  g.drawImage(around ?? soft(image, 480, 270), 0, 0, W, H);
  g.fillStyle = "rgba(6,12,24,.28)";
  g.fillRect(0, 0, W, H);
  const [top, t] = sheet(W, H);
  t.drawImage(image, at.left * k, at.top * k, at.width * k, at.height * k);
  t.globalCompositeOperation = "destination-in";
  const fade = (from: number, size: number, room: number, across: boolean) => {
    if (size > room - 1) return;
    const a = from * k, b = (from + size) * k, edge = (Math.min(FADE, size / 3) * k) / (b - a), line = across ? t.createLinearGradient(a, 0, b, 0) : t.createLinearGradient(0, a, 0, b);
    if (from > 1) { line.addColorStop(0, "transparent"); line.addColorStop(edge, "#000"); } else line.addColorStop(0, "#000");
    if (from + size < room - 1) { line.addColorStop(1 - edge, "#000"); line.addColorStop(1, "transparent"); } else line.addColorStop(1, "#000");
    t.fillStyle = line;
    t.fillRect(0, 0, W, H);
  };
  fade(at.left, at.width, 1920, true);
  fade(at.top, at.height, 1080, false);
  g.drawImage(top, 0, 0);
}
