import { formatAltitude, formatUtc, formatVelocity } from './format';

describe('format', () => {
  it('shows milliseconds only when there are any', () => {
    expect(formatUtc('2026-12-22T14:03:22.000Z')).toBe('2026-12-22 14:03:22Z');
    expect(formatUtc('2026-12-22T14:03:22.123Z')).toBe('2026-12-22 14:03:22.123Z');
  });

  it('keeps ordinary values at a fixed precision', () => {
    expect(formatAltitude(35786)).toBe('35,786.0');
    expect(formatVelocity(7.6)).toBe('7.60');
    expect(formatAltitude(418.254)).toBe('418.3');
  });
});
