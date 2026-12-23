type Kind = "sun" | "moon" | "part" | "cloud" | "fog" | "rain" | "snow" | "storm";
export interface Weather {
  current: { time: string; temperature_2m: number; weather_code: number; wind_speed_10m: number; is_day: number };
  hourly: { time: string[]; temperature_2m: number[]; weather_code: number[]; is_day: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; sunrise: string[]; sunset: string[] };
}
export const WEATHER_URL = "https://api.open-meteo.com/v1/forecast?latitude=31.669&longitude=34.571&timezone=Asia%2FJerusalem&forecast_days=6" +
  "&current=temperature_2m,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,weather_code,is_day" +
  "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset";

function describe(code: number, day = true): [string, Kind] {
  if (code === 0) return ["בהיר", day ? "sun" : "moon"];
  if (code <= 2) return ["מעונן חלקית", day ? "part" : "cloud"];
  if (code === 3) return ["מעונן", "cloud"];
  if (code <= 48) return ["ערפל", "fog"];
  if (code <= 57) return ["טפטוף", "rain"];
  if (code <= 67) return ["גשם", "rain"];
  if (code <= 77) return ["שלג", "snow"];
  if (code <= 82) return ["ממטרים", "rain"];
  if (code <= 86) return ["שלג", "snow"];
  return ["סופת רעמים", "storm"];
}
function icon(kind: Kind, size: number): string {
  const S = "#FFB84D", R = "#7CC7F2";
  const sun = `<circle cx="12" cy="12" r="4.6" fill="${S}"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.200 12h2.200M5.400 5.400l1.500 1.500M17.100 17.100l1.500 1.500M18.600 5.400l-1.500 1.500M6.900 17.100l-1.500 1.500" stroke="${S}" stroke-width="1.8" stroke-linecap="round"/>`;
  const cloud = '<path d="M7 18a4.200 4.200 0 0 1-.300-8.400 5.800 5.800 0 0 1 11.100 1A3.800 3.800 0 0 1 17.500 18z" fill="#fff"/>';
  const under = (d: string, c: string) => `<g transform="translate(0 -3)">${cloud}<path d="${d}" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`;
  const body = {
    sun, cloud, moon: '<path d="M15 3.500a8.800 8.800 0 1 0 6 12.400A8 8 0 0 1 15 3.500z" fill="#F3EBD8"/>',
    part: `<g transform="translate(7 -2) scale(.7)">${sun}</g><g transform="translate(-1 3) scale(.9)">${cloud}</g>`,
    fog: under("M6 21.500h12M8.500 24.500h7", "#fff"), rain: under("M8.500 20.500l-.9 2.300M12.500 20.500l-.9 2.300M16.500 20.500l-.9 2.300", R),
    snow: under("M8 22h.01M12 23.500h.01M16 22h.01", "#fff"), storm: under("M13 19.500l-2.500 3h3l-2 3", S),
  }[kind];
  return `<svg class="w" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${body}</svg>`;
}
const deg = (n: number) => `<span dir="ltr">${Math.round(n)}°</span>`;
const dayName = new Intl.DateTimeFormat("he-IL", { weekday: "long", timeZone: "UTC" });

export function weatherCard(w: Weather): string {
  const c = w.current, [text, kind] = describe(c.weather_code, !!c.is_day);
  const from = w.hourly.time.indexOf(c.time.slice(0, 13) + ":00");
  const hours = [3, 6, 9, 12, 15].map((h) => {
    const i = from + h;
    return `<div><span>${w.hourly.time[i].slice(11)}</span>${icon(describe(w.hourly.weather_code[i], !!w.hourly.is_day[i])[1], 44)}<b>${deg(w.hourly.temperature_2m[i])}</b></div>`;
  }).join("");
  const wind = c.wind_speed_10m < 12 ? "רוח קלה" : c.wind_speed_10m < 30 ? "רוח מתונה" : "רוח חזקה";
  return `<article class="card glass weather"><div class="now">${icon(kind, 84)}<b>${deg(c.temperature_2m)}</b><p>${text}<br><span>${wind}</span></p></div><div class="hours">${hours}</div></article>`;
}
/** The next four days, each a bar on one shared scale. */
export function forecast(w: Weather): string {
  const d = w.daily, lows = d.temperature_2m_min.slice(1, 5), highs = d.temperature_2m_max.slice(1, 5);
  const min = Math.min(...lows), span = Math.max(1, Math.max(...highs) - min);
  return `<article class="card glass"><ul class="days">${lows.map((lo, i) =>
    `<li><span class="name">${dayName.format(new Date(d.time[i + 1])).replace("יום ", "")}</span>${icon(describe(d.weather_code[i + 1])[1], 40)}<span class="t lo">${deg(lo)}</span>` +
    `<i><b style="right:${((lo - min) / span) * 100}%;left:${100 - ((highs[i] - min) / span) * 100}%"></b></i><span class="t">${deg(highs[i])}</span></li>`).join("")}</ul></article>`;
}
export const smallWeather = (w: Weather) => icon(describe(w.current.weather_code, !!w.current.is_day)[1], 64) + deg(w.current.temperature_2m);
