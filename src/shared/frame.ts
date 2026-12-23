/** Which part of a picture the television shows: the point in its middle, 0 to 1, and the size, where 1 just fills the screen. */
export interface Frame { x: number; y: number; zoom: number }
export const FILL: Frame = { x: 0.5, y: 0.5, zoom: 1 };
export const MOST = 4;
/** The zoom at which all of the picture is seen. */
export const whole = (w: number, h: number) => Math.min(1920 / w, 1080 / h) / Math.max(1920 / w, 1080 / h);

/** Where the picture lies on a 1920 by 1080 screen. A side with room to spare is centred, the other never leaves a gap. */
export function place(w: number, h: number, f: Frame) {
  const scale = Math.max(1920 / w, 1080 / h) * f.zoom, width = w * scale, height = h * scale;
  const at = (point: number, size: number, room: number) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, room / 2 - point * size)));
  return { left: at(f.x, width, 1920), top: at(f.y, height, 1080), width, height };
}
