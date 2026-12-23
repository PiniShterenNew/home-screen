import ical from "node-ical";

// Only these hosts are ever fetched, so this cannot be used to reach anything else.
const NEWS = {
  ynet: "https://www.ynet.co.il/Integration/StoryRss2.xml",
  maariv: "https://www.maariv.co.il/rss/rsschadashot",
  globes: "https://www.globes.co.il/webservice/rss/rssfeeder.asmx/FeederNode?iID=2",
};
const CALENDAR_HOSTS = /^(calendar\.google\.com|p\d+-caldav\.icloud\.com|outlook\.(office365|live|office)\.com)$/;
const DAYS_AHEAD = 14;

async function text(url) {
  const res = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { "user-agent": "Mozilla/5.0 (compatible; HomeScreen/2.0)", accept: "*/*" },
  });
  if (!res.ok) throw new Error(res.status);
  return res.text();
}

export function parseCalendar(source, now = new Date()) {
  const horizon = new Date(+now + DAYS_AHEAD * 864e5), events = [];
  for (const item of Object.values(ical.sync.parseICS(source))) {
    if (item?.type !== "VEVENT") continue;
    const allDay = item.datetype === "date";
    // an all-day event stays until its day is over
    const from = allDay ? new Date(+now - 864e5) : now;
    const starts = item.rrule ? item.rrule.between(from, horizon) : [item.start];
    for (const at of starts) {
      if (at > from && at <= horizon) events.push({ at: at.toISOString(), title: String(item.summary?.val ?? item.summary ?? ""), allDay });
    }
  }
  return events.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 4);
}

export function parseNews(xml) {
  const entities = { amp: "&", quot: '"', lt: "<", gt: ">", apos: "'" };
  return xml.split(/<item[\s>]/i).slice(1, 7)
    .map((item) => item.match(/<title>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/title>/i)?.[1]?.trim())
    .filter(Boolean)
    .map((t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&(amp|quot|lt|gt|apos);/g, (_, n) => entities[n]));
}

async function calendar(url) {
  const { protocol, hostname, href } = new URL(url.replace(/^webcal:/, "https:"));
  if (protocol !== "https:" || !CALENDAR_HOSTS.test(hostname)) throw new Error("host");
  return parseCalendar(await text(href));
}

async function markets(currencies, symbols) {
  const rows = [];
  if (currencies.length) {
    const data = JSON.parse(await text(`https://api.frankfurter.dev/v1/latest?base=ILS&symbols=${currencies.join(",")}`));
    for (const code of currencies) if (data.rates?.[code]) rows.push({ id: code, value: (1 / data.rates[code]).toFixed(2) });
  }
  for (const symbol of symbols) {
    try {
      const data = JSON.parse(await text(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`));
      const { regularMarketPrice: price, chartPreviousClose: before } = data.chart.result[0].meta;
      rows.push({ id: symbol, value: price.toFixed(2), change: before ? ((price / before - 1) * 100).toFixed(1) : null });
    } catch { /* a symbol that fails is left out */ }
  }
  return rows;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const { calendarUrl, news, currencies, symbols } = req.body ?? {};
  const list = (value, shape) => (Array.isArray(value) ? value : []).filter((v) => shape.test(v)).slice(0, 4);
  const codes = list(currencies, /^[A-Z]{3}$/), tickers = list(symbols, /^[A-Za-z0-9.^=-]{1,12}$/);
  const safely = (promise) => promise.catch(() => null);
  const [events, headlines, quotes] = await Promise.all([
    calendarUrl ? safely(calendar(String(calendarUrl))) : null,
    Object.hasOwn(NEWS, news ?? "") ? safely(text(NEWS[news]).then(parseNews)) : null,
    codes.length || tickers.length ? safely(markets(codes, tickers)) : null,
  ]);
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ events, headlines, quotes });
}
