import { format, formatDistanceToNow, parseISO, differenceInHours, differenceInDays } from "date-fns";

export function formatDate(isoString: string): string {
  return format(parseISO(isoString), "MMM d, yyyy");
}

export function formatDateTime(isoString: string): string {
  return format(parseISO(isoString), "MMM d, yyyy 'at' h:mm a");
}

export function formatRelative(isoString: string): string {
  return formatDistanceToNow(parseISO(isoString), { addSuffix: true });
}

export function hoursAgo(isoString: string): number {
  return differenceInHours(new Date(), parseISO(isoString));
}

export function daysAgo(isoString: string): number {
  return differenceInDays(new Date(), parseISO(isoString));
}

export function isoToday(): string {
  return new Date().toISOString().split("T")[0];
}

export function isoNMonthsAgo(n: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return d.toISOString().split("T")[0];
}

export function formatMonthYear(isoString: string): string {
  return format(parseISO(isoString), "MMM yyyy");
}

export function shortDate(isoString: string): string {
  return format(parseISO(isoString), "MMM d");
}

/** The six months ending with `now`, oldest first, as "YYYY-MM" keys. */
export function lastSixMonthKeys(now: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  return keys;
}

/** "2026-08" -> "Aug 26". Month keys can cross a year, so the year stays. */
export function monthKeyLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-");
  return new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleString("en-US", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}
