export function formatUtcTime(iso: string): string {
  return `${iso.slice(11).replace('.000Z', 'Z')}`;
}

export function formatUtc(iso: string): string {
  return `${iso.slice(0, 10)} ${formatUtcTime(iso)}`;
}

export function formatLocal(iso: string): string {
  return new Date(iso).toLocaleString();
}

function formatNumber(value: number, decimals: number): string {
  if (value >= 1e9) return value.toExponential(2);
  if (value < 0.5 * 10 ** -decimals) return value.toPrecision(2);
  return value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export const formatAltitude = (km: number) => formatNumber(km, 1);
export const formatVelocity = (kms: number) => formatNumber(kms, 2);
