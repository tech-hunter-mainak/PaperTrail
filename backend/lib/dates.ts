const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function parseUtcDate(isoDate: string): Date {
  if (!ISO_DATE_PATTERN.test(isoDate)) {
    throw new Error(`Invalid ISO date format: "${isoDate}". Expected YYYY-MM-DD.`);
  }

  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: "${isoDate}".`);
  }

  return date;
}

export function isValidIsoDate(value: string): boolean {
  try {
    parseUtcDate(value);
    return true;
  } catch {
    return false;
  }
}

export function formatUtcDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatShortDate(isoDate: string): string {
  const date = parseUtcDate(isoDate);
  const day = date.getUTCDate();
  const month = SHORT_MONTHS[date.getUTCMonth()];
  return `${day} ${month}`;
}

export function isWorkingDay(date: Date): boolean {
  const dayOfWeek = date.getUTCDay();
  return dayOfWeek >= 1 && dayOfWeek <= 5;
}

export function addWorkingDays(startIsoDate: string, workingDays: number): string {
  if (!Number.isInteger(workingDays) || workingDays < 0) {
    throw new Error(`workingDays must be a non-negative integer, got ${workingDays}.`);
  }

  const current = parseUtcDate(startIsoDate);
  let remaining = workingDays;

  while (remaining > 0) {
    current.setUTCDate(current.getUTCDate() + 1);
    if (isWorkingDay(current)) {
      remaining -= 1;
    }
  }

  return formatUtcDate(current);
}

export function getAppToday(rawToday: string | undefined = process.env.APP_TODAY): string {
  if (!rawToday || !isValidIsoDate(rawToday.trim())) {
    throw new Error("APP_TODAY environment variable must be set to a valid YYYY-MM-DD date.");
  }
  return rawToday.trim();
}
