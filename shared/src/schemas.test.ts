import { describe, expect, it } from 'vitest';
import { createTelemetrySchema, listQuerySchema } from './schemas';

const valid = {
  satelliteId: 'ISS',
  timestamp: '2026-12-22T14:03:22Z',
  altitude: 418.2,
  velocity: 7.66,
  status: 'healthy',
};

const fieldsOf = (input: unknown) => {
  const r = createTelemetrySchema.safeParse(input);
  return r.success
    ? []
    : r.error.issues.map((i) => (i.code === 'unrecognized_keys' ? i.keys.join(',') : i.path.join('.')));
};

describe('createTelemetrySchema', () => {
  it('accepts a valid reading and normalizes it', () => {
    const r = createTelemetrySchema.parse({ ...valid, satelliteId: '  ISS ', status: 'CRITICAL' });
    expect(r).toEqual({ ...valid, status: 'critical', timestamp: '2026-12-22T14:03:22.000Z' });
  });

  it.each([
    ['zero altitude', { altitude: 0 }, 'altitude'],
    ['negative altitude', { altitude: -1 }, 'altitude'],
    ['negative zero velocity', { velocity: -0 }, 'velocity'],
    ['numeric string', { altitude: '400' }, 'altitude'],
    ['boolean', { velocity: true }, 'velocity'],
    ['null', { altitude: null }, 'altitude'],
    ['infinity', { altitude: Infinity }, 'altitude'],
    ['empty satellite ID', { satelliteId: '   ' }, 'satelliteId'],
    ['65-character satellite ID', { satelliteId: 'A'.repeat(65) }, 'satelliteId'],
    ['non-ASCII satellite ID', { satelliteId: 'İSS' }, 'satelliteId'],
    ['control character in ID', { satelliteId: 'ISS\n' + 'X' }, 'satelliteId'],
    ['unknown status', { status: 'ok' }, 'status'],
    ['no timezone', { timestamp: '2026-12-22T14:03:22' }, 'timestamp'],
    ['date only', { timestamp: '2026-12-22' }, 'timestamp'],
    ['February 30', { timestamp: '2026-02-30T00:00:00Z' }, 'timestamp'],
    ['February 29 in a non-leap year', { timestamp: '2026-02-29T00:00:00Z' }, 'timestamp'],
    ['hour 25', { timestamp: '2026-12-22T25:00:00Z' }, 'timestamp'],
    ['leap second', { timestamp: '2026-12-31T23:59:60Z' }, 'timestamp'],
    ['week date', { timestamp: '2026-W52-1T00:00:00Z' }, 'timestamp'],
    ['year 10000 once converted to UTC', { timestamp: '9999-12-31T23:59:59-01:00' }, 'timestamp'],
    ['year 0 once converted to UTC', { timestamp: '0001-01-01T00:00:00+01:00' }, 'timestamp'],
    ['offset hour 24', { timestamp: '2026-12-22T14:03:22+24:00' }, 'timestamp'],
  ])('rejects %s', (_name, patch, field) => {
    expect(fieldsOf({ ...valid, ...patch })).toContain(field);
  });

  it('rejects unknown fields by name', () => {
    expect(fieldsOf({ ...valid, id: 'x' })).toContain('id');
  });

  it('reports every missing field at once', () => {
    expect(fieldsOf({})).toEqual(
      expect.arrayContaining(['satelliteId', 'timestamp', 'altitude', 'velocity', 'status']),
    );
  });

  it.each([
    ['2024-02-29T00:00:00Z', '2024-02-29T00:00:00.000Z'],
    ['2026-12-22T19:33:22+05:30', '2026-12-22T14:03:22.000Z'],
    ['2026-12-22T14:03:22-00:00', '2026-12-22T14:03:22.000Z'],
    ['2026-12-22t14:03:22z', '2026-12-22T14:03:22.000Z'],
    ['2026-12-22T14:03:22.123456Z', '2026-12-22T14:03:22.123Z'],
    ['2026-12-22T23:59:59.9999Z', '2026-12-22T23:59:59.999Z'],
  ])('normalizes %s to %s', (input, expected) => {
    expect(createTelemetrySchema.parse({ ...valid, timestamp: input }).timestamp).toBe(expected);
  });

  it('accepts very small and very large positive numbers', () => {
    expect(createTelemetrySchema.safeParse({ ...valid, altitude: 1e308, velocity: 0.0001 }).success).toBe(true);
  });
});

describe('listQuerySchema', () => {
  it('applies defaults', () => {
    expect(listQuerySchema.parse({})).toEqual({ page: 1, limit: 50, sortBy: 'timestamp', order: 'desc' });
  });

  it('treats empty filters as no filter', () => {
    expect(listQuerySchema.parse({ satelliteId: '', status: '' })).toEqual({
      page: 1,
      limit: 50,
      sortBy: 'timestamp',
      order: 'desc',
    });
  });

  it('accepts the largest page size', () => {
    expect(listQuerySchema.parse({ limit: '200' }).limit).toBe(200);
  });

  it.each([
    [{ satelliteID: 'ISS' }],
    [{ status: ['healthy', 'critical'] }],
    [{ page: '0' }],
    [{ page: '-1' }],
    [{ page: '1.5' }],
    [{ page: 'abc' }],
    [{ limit: '0' }],
    [{ limit: '201' }],
    [{ sortBy: 'id' }],
    [{ sortBy: 'ts; DROP TABLE telemetry' }],
    [{ order: 'up' }],
    [{ status: 'ok' }],
  ])('rejects %j', (query) => {
    expect(listQuerySchema.safeParse(query).success).toBe(false);
  });
});
