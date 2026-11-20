export const TOOL_CATEGORIES = ["registration", "scheduling", "payments", "communications"] as const;

export const TOUCH_OUTCOMES = {
  "no-answer": "No answer",
  reply: "Reply",
  "meeting-booked": "Meeting booked",
  "not-interested": "Not interested",
  "bad-data": "Bad data",
} as const;

type Signals = {
  seasonStart: string | null;
  teams: number | null;
  players: number | null;
  tools: Record<string, string>;
  timezone: string | null;
};

export function localDate(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return [get("year"), get("month"), get("day")].join("-");
}

export function scoreProspect(org: Signals, now = new Date()) {
  const days = org.seasonStart
    ? (Date.parse(org.seasonStart) - Date.parse(localDate(now, org.timezone || "UTC"))) / 86_400_000
    : null;
  const inWindow = days !== null && days >= 21 && days <= 56;
  const timing = days === null ? null : inWindow ? 60 : days >= 0 && days <= 84 ? 30 : 0;
  const size = org.teams === null && org.players === null ? null
    : (org.teams ?? 0) >= 10 || (org.players ?? 0) >= 150 ? 20
    : (org.teams ?? 0) >= 4 || (org.players ?? 0) >= 60 ? 12 : 5;
  const observed = TOOL_CATEGORIES.map((category) => org.tools[category]?.trim().toLowerCase()).filter(Boolean);
  const distinctTools = new Set(observed);
  const fragmentation = observed.length < 2 ? null : Math.min(20, (distinctTools.size - 1) * 8);
  const total = timing === null ? null : timing + (size ?? 0) + (fragmentation ?? 0);
  const bucket = total === null ? "Unknown timing" : total >= 75 ? "75–100" : total >= 50 ? "50–74" : "0–49";
  return { timing, size, fragmentation, total, bucket, days, inWindow, toolCoverage: observed.length };
}

export function normalizePilotPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return "+1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return "+" + digits;
  return null;
}

export function canDialNow(timeZone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, weekday: "short", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value;
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  return weekday !== "Sun" && weekday !== "Sat" && hour >= 9 && hour < 17;
}
