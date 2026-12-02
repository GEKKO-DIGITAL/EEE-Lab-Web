const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
const dateLongFmt = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});
const timeFmt = new Intl.DateTimeFormat("en-GB", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Dhaka",
});
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "Asia/Dhaka" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", timeZone: "Asia/Dhaka" });

export const formatDate = (iso: string | null | undefined) =>
  iso ? dateFmt.format(new Date(iso)) : "";
export const formatDateLong = (iso: string | null | undefined) =>
  iso ? dateLongFmt.format(new Date(iso)) : "";
export const formatTime = (iso: string | null | undefined) =>
  iso ? timeFmt.format(new Date(iso)) : "";
export const formatMonth = (iso: string) => monthFmt.format(new Date(iso));
export const formatDay = (iso: string) => dayFmt.format(new Date(iso));

export function formatRelative(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const min = 60_000;
  if (abs < min) return "just now";
  if (abs < 60 * min) return rtf.format(Math.round(diff / min), "minute");
  if (abs < 24 * 60 * min) return rtf.format(Math.round(diff / (60 * min)), "hour");
  if (abs < 30 * 24 * 60 * min) return rtf.format(Math.round(diff / (24 * 60 * min)), "day");
  return dateFmt.format(new Date(iso));
}

export function formatDateRange(start: string, end: string | null) {
  if (!end) return `${formatDate(start)} · ${formatTime(start)}`;
  const sameDay = formatDate(start) === formatDate(end);
  return sameDay
    ? `${formatDate(start)} · ${formatTime(start)} – ${formatTime(end)}`
    : `${formatDate(start)} – ${formatDate(end)}`;
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat("en").format(n);
}

export function formatCurrencyBDT(n: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(n);
}

export function pluralize(n: number, singular: string, plural = `${singular}s`) {
  return `${formatNumber(n)} ${n === 1 ? singular : plural}`;
}

/** Short, human venue/author lists: "A, B and 3 others". */
export function joinNames(names: string[], max = 3) {
  if (names.length <= max) return names.join(", ");
  return `${names.slice(0, max).join(", ")} and ${names.length - max} others`;
}
