/** A time of day as the user types it, such as "3", "3:05", "03.05" or "0305"; null if it is none. */
export function parseTimeOfDay(text: string): { hours: number; minutes: number } | null {
  const match = text.trim().match(/^(\d{1,2})(?:[:.h]?(\d{2}))?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

/**
 * The next time the clock of this device shows that time, as a point in time (ms epoch), so that it means
 * the same to a server in another time zone. Null for a text that is no time.
 */
export function nextStartAt(text: string, now = Date.now()): number | null {
  const time = parseTimeOfDay(text);
  if (!time) return null;
  const start = new Date(now);
  start.setHours(time.hours, time.minutes, 0, 0);
  // By the calendar, not by 24 hours: a day with a clock change is shorter or longer.
  if (start.getTime() <= now) {
    start.setDate(start.getDate() + 1);
    start.setHours(time.hours, time.minutes, 0, 0);
  }
  return start.getTime();
}

const pad = (value: number) => String(value).padStart(2, "0");

export function timeOfDay(at: number): string {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "today at 03:00", "tomorrow at 03:00" or with the date, as the translation puts it. */
export function describeStart(at: number, language: string, translate: (key: string, params: Record<string, string>) => string, now = Date.now()): string {
  const day = new Date(at).toDateString();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const time = timeOfDay(at);
  if (day === new Date(now).toDateString()) return translate("schedule.today", { time });
  if (day === tomorrow.toDateString()) return translate("schedule.tomorrow", { time });
  return translate("schedule.onDate", { time, date: new Date(at).toLocaleDateString(language) });
}
