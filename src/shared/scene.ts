export type Hour = "day" | "dusk" | "night";
const LOOK = {
  day: { sky: ["#12406B", "#2A6C9E", "#6BA6C6", "#D9C49A"], sea: ["#1D5A80", "#0A2B45"], orb: "#FFF1C9", glint: "#FFE7B0" },
  dusk: { sky: ["#16264A", "#54426F", "#D9795A", "#FFC480"], sea: ["#3C4570", "#0A152B"], orb: "#FFE2AE", glint: "#FFC27A" },
  night: { sky: ["#060E1D", "#0C1A33", "#17294A", "#2A3F63"], sea: ["#152543", "#050B17"], orb: "#F3EBD8", glint: "#C9D6EA" },
};
/** The sea off Ashkelon, drawn: the picture behind the screen when there are no photos. */
export function scene(hour: Hour, w = 1920, h = 1080): string {
  const c = LOOK[hour], hz = h * 0.6, r = h * 0.105, x = w * 0.4;
  const orbY = hour === "dusk" ? hz - r * 0.25 : hz - h * (hour === "night" ? 0.36 : 0.27);
  const glints = Array.from({ length: 9 }, (_, k) => {
    const width = r * (2 - k * 0.1) * (k % 2 ? 1 : 0.72);
    return `<rect x="${x - width / 2 + ((k % 3) - 1) * r * 0.13}" y="${hz + h * 0.022 + k * h * 0.036}" width="${width}" height="${h * 0.0085}" rx="${h * 0.004}" fill="${c.glint}" opacity="${0.85 - k * 0.085}"/>`;
  }).join("");
  const stops = c.sky.map((color, i) => `<stop offset="${[0, 0.45, 0.85, 1][i]}" stop-color="${color}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>` +
    `<linearGradient id="a" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>` +
    `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.sea[0]}"/><stop offset="1" stop-color="${c.sea[1]}"/></linearGradient></defs>` +
    `<rect width="${w}" height="${hz + 1}" fill="url(#a)"/><circle cx="${x}" cy="${orbY}" r="${hour === "dusk" ? r : r * 0.5}" fill="${c.orb}"/>` +
    `<rect y="${hz}" width="${w}" height="${h - hz}" fill="url(#b)"/>${glints}` +
    `<path d="M0 ${h * 0.93}C${w * 0.2} ${h * 0.86} ${w * 0.35} ${h * 0.97} ${w * 0.55} ${h * 0.94}S${w * 0.85} ${h * 0.84} ${w} ${h * 0.9}V${h}H0Z" fill="#07101F"/></svg>`;
}
export const sceneUrl = (hour: Hour) => "data:image/svg+xml," + encodeURIComponent(scene(hour));
