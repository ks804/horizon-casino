const nf = new Intl.NumberFormat("en-US");

export function formatChips(n: number): string {
  return nf.format(n);
}

export function formatSigned(n: number): string {
  if (n > 0) return `+${formatChips(n)}`;
  return formatChips(n);
}

const mf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export function formatMultiplier(m: number): string {
  return `${mf.format(m)}×`;
}

const DAY_MS = 86_400_000;

function monthDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}

/** "2026-11-30" (a Monday) -> "11월 30일 ~ 12월 6일". Date math only, no time zones. */
export function formatWeekRange(weekStart: string): string {
  const [y, m, d] = weekStart.split("-").map(Number);
  const start = Date.UTC(y, m - 1, d);
  return `${monthDay(start)} ~ ${monthDay(start + 6 * DAY_MS)}`;
}

const kstParts = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "2026-12-04T07:05:00Z" -> "12월 4일 16:05" (Korea time, 24-hour clock). */
export function formatKstDateTime(iso: string): string {
  const p: Record<string, string> = {};
  for (const part of kstParts.formatToParts(new Date(iso))) {
    p[part.type] = part.value;
  }
  return `${p.month}월 ${p.day}일 ${p.hour.padStart(2, "0")}:${p.minute.padStart(2, "0")}`;
}
