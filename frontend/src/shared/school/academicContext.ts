import { requireDate, type SchoolData, type Year } from './types';

export function initialYearId(data: SchoolData, date: string) {
  return (
    data.years.find((year) => year.start <= date && date < year.until)?.id ||
    data.years.at(-1)?.id ||
    ''
  );
}

export function dateForYear(date: string, year: Year) {
  requireDate(date);
  if (year.start <= date && date < year.until) return date;
  const calendarYear = Number(year.start.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const lastDay = new Date(Date.UTC(calendarYear, month, 0)).getUTCDate();
  const aligned = `${calendarYear}-${String(month).padStart(2, '0')}-${String(Math.min(Number(date.slice(8, 10)), lastDay)).padStart(2, '0')}`;
  if (aligned < year.start) return year.start;
  if (aligned >= year.until)
    return new Date(Date.parse(`${year.until}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
  return aligned;
}
