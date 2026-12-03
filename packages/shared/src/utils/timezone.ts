import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
import { DEFAULT_TIMEZONE } from '../constants/hr';

export function toCompanyDateString(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  return formatInTimeZone(date, timeZone, 'yyyy-MM-dd');
}

export function formatCompanyDate(
  date: Date | string,
  pattern = 'dd MMM yyyy',
  timeZone = DEFAULT_TIMEZONE,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return formatInTimeZone(d, timeZone, pattern);
}

export function formatCompanyDateTime(
  date: Date | string,
  pattern = 'dd MMM yyyy, hh:mm a',
  timeZone = DEFAULT_TIMEZONE,
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return formatInTimeZone(d, timeZone, pattern);
}

export function getZonedDate(date: Date, timeZone = DEFAULT_TIMEZONE): Date {
  return toZonedTime(date, timeZone);
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const hours = Number(hStr);
  const minutes = Number(mStr);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    throw new Error(`Invalid HH:mm time format: ${hhmm}`);
  }
  return hours * 60 + minutes;
}

export function getMinutesInDay(date: Date, timeZone = DEFAULT_TIMEZONE): number {
  const hhmm = formatInTimeZone(date, timeZone, 'HH:mm');
  return parseTimeToMinutes(hhmm);
}
