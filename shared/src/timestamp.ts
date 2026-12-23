// Accepts ISO 8601 date-times with a timezone (RFC 3339).
// Date.parse isn't enough on its own: it turns Feb 30 into Mar 2.

const RFC3339 = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?([Zz]|([+-])(\d{2}):(\d{2}))$/;

const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const daysInMonth = (y: number, m: number) =>
  [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

export function isValidTimestamp(value: string): boolean {
  const m = RFC3339.exec(value);
  if (!m) return false;
  const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number);
  if (year < 1 || month < 1 || month > 12) return false;
  if (day < 1 || day > daysInMonth(year, month)) return false;
  if (hour > 23 || minute > 59 || second > 59) return false;
  if (m[9]) {
    const offH = Number(m[10]);
    const offM = Number(m[11]);
    if (offH > 23 || offM > 59) return false;
  }
  const utcYear = new Date(toParsable(value)).getUTCFullYear();
  return utcYear >= 1 && utcYear <= 9999;
}

function toParsable(value: string): string {
  return value
    .replace(/\.(\d{3})\d+/, '.$1')
    .replace(/t/, 'T')
    .replace(/z$/, 'Z');
}

export function normalizeTimestamp(value: string): string {
  return new Date(toParsable(value)).toISOString();
}
