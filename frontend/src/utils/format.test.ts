import { formatAltitude, formatUtc, formatVelocity } from './format';

describe('format', () => {
  it('shows milliseconds only when there are any', () => {
    expect(formatUtc('2026-12-22T14:03:22.000Z')).toBe('2026-12-22 14:03:22Z');
    expect(formatUtc('2026-12-22T14:03:22.123Z')).toBe('2026-12-22 14:03:22.123Z');
  });

  it('keeps ordinary values at a fixed precision', () => {
    expect(formatAltitude(35786)).toBe('35,786.0');
    expect(formatVelocity(7.6)).toBe('7.60');
  });

  it('never rounds a positive value to zero or prints hundreds of digits', () => {
    expect(formatAltitude(0.04)).toBe('0.040');
    expect(formatVelocity(0.001)).toBe('0.0010');
    expect(formatAltitude(1e308)).toBe('1.00e+308');
  });
});
