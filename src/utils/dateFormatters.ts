import { MALAY_MONTHS } from '../constants/sopDefaults.ts';

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  if (!isoDate) return getTodayIsoDate();
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffCalendarDays(laterIso: string, earlierIso: string): number {
  if (!laterIso || !earlierIso) return 0;
  const [y1, m1, d1] = laterIso.split('-').map(Number);
  const [y2, m2, d2] = earlierIso.split('-').map(Number);
  const t1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.floor((t1 - t2) / (1000 * 60 * 60 * 24));
}

export function calculateAgeYears(dobIso: string, refDateIso = getTodayIsoDate()): number {
  if (!dobIso) return 0;
  const [by, bm, bd] = dobIso.split('-').map(Number);
  const [ry, rm, rd] = refDateIso.split('-').map(Number);
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function formatMalayDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const monthIdx = Number(m) - 1;
  const monthName = MALAY_MONTHS[monthIdx] ?? m;
  return `${Number(d)} ${monthName} ${y}`;
}

export function formatShortDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatTimestampMY(isoTimestamp?: string): string {
  if (!isoTimestamp) return '—';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  const datePart = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const timePart = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${datePart} ${timePart}`;
}

export function formatTimestampWithSecondsMY(isoTimestamp?: string): string {
  if (!isoTimestamp) return '—';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  const datePart = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const timePart = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  return `${datePart} ${timePart}`;
}

export function isPrescriptionExpired(expiryDateIso: string, refDateIso = getTodayIsoDate()): boolean {
  if (!expiryDateIso) return true;
  return diffCalendarDays(refDateIso, expiryDateIso) > 0;
}

export function daysUntilExpiry(expiryDateIso: string, refDateIso = getTodayIsoDate()): number {
  if (!expiryDateIso) return -999;
  return diffCalendarDays(expiryDateIso, refDateIso);
}
