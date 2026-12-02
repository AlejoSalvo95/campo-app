export function localDateFromInput(value: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]),
    month = Number(match[2]),
    year = Number(match[3]);
  if (year < 1900) return null;
  const date = new Date(year, month - 1, day, 12, 0, 0, 0);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? date
    : null;
}
export function inputFromLocalDate(date: Date): string {
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}
export function calendarBounds(
  value: string,
  today: Date,
  maximumToday: boolean,
  maximumValue?: string,
) {
  const fallback = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
    12,
  );
  const limit = maximumValue ? localDateFromInput(maximumValue) : null;
  const maximum = maximumToday
    ? limit && limit < fallback
      ? limit
      : fallback
    : (limit ?? undefined);
  const initial = localDateFromInput(value) ?? fallback;
  return { initial: maximum && initial > maximum ? maximum : initial, maximum };
}
