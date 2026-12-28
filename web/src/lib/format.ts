/**
 * Display formats (ui-design.md 6, K-2): decimal comma, explicit sign with U+2212, DD/MM/YYYY
 * dates. Formatting only rounds for display; status always comes from the API (BR-33, BR-34).
 */

const MINUS = "−";

function fixed(value: number, digits: number): string {
  return Math.abs(value).toFixed(digits).replace(".", ",");
}

/** ΔAUC: three decimals, explicit sign, decimal comma (+0,023; −0,004). */
export function formatDelta(value: number): string {
  const rounded = Number(value.toFixed(3));
  const sign = rounded > 0 ? "+" : rounded < 0 ? MINUS : "";
  return `${sign}${fixed(value, 3)}`;
}

/** 90% interval: square brackets, semicolon separator ([+0,008; +0,041]). */
export function formatInterval([lo, hi]: readonly [number, number] | number[]): string {
  return `[${formatDelta(lo)}; ${formatDelta(hi)}]`;
}

/** Threshold T: three decimals without a sign (0,010). */
export function formatThreshold(value: number): string {
  return `${value < 0 ? MINUS : ""}${fixed(value, 3)}`;
}

/** Share of rows: percent with one decimal (12,4%). Input is a fraction or a percent as given. */
export function formatPercent(value: number): string {
  return `${fixed(value, 1)}%`;
}

const STAT = new Intl.NumberFormat("id-ID", { maximumSignificantDigits: 4 });

/** Column statistic in the column's own unit: four significant digits (18,44; −1.235). */
export function formatStat(value: number): string {
  return STAT.format(value).replace("-", MINUS);
}

/** Two statistics to compare: more digits only when four would make different values look the same. */
export function formatStatPair(a: number, b: number): [string, string] {
  for (let digits = 4; digits < 15; digits += 1) {
    const format = new Intl.NumberFormat("id-ID", { maximumSignificantDigits: digits });
    const texts = [a, b].map((v) => format.format(v).replace("-", MINUS)) as [string, string];
    if (a === b || texts[0] !== texts[1]) return texts;
  }
  return [formatStat(a), formatStat(b)];
}

/** Full value for the popover when rounding looks at odds with the status (ui-design.md 6). */
export function formatFull(value: number): string {
  const text = String(value).replace(".", ",");
  return value < 0 ? `${MINUS}${text.slice(1)}` : value > 0 ? `+${text}` : text;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** DD/MM/YYYY HH.mm in the browser time zone. */
export function formatDateTime(iso: string, zone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  if (zone) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(date)
        .map((p) => [p.type, p.value]),
    );
    return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}.${parts.minute}`;
  }
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(
    date.getHours(),
  )}.${pad(date.getMinutes())}`;
}

/** DD/MM/YYYY only. A date without a time (`YYYY-MM-DD`) is shown as written, never shifted by
 * the viewer's time zone. */
export function formatDate(iso: string): string {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (day) return `${day[3]}/${day[2]}/${day[1]}`;
  return formatDateTime(iso).split(" ")[0];
}

/** Megabytes with one decimal and a decimal comma (48,2 MB). */
export function formatMegabytes(bytes: number): string {
  return `${fixed(bytes / (1024 * 1024), 1)} MB`;
}

/** Elapsed time as m.ss or h.mm.ss (Indonesian time separator). */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}.${pad(m)}.${pad(s)}` : `${m}.${pad(s)}`;
}
