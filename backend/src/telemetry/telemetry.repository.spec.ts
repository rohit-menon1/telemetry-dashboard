import type { ListQuery, TelemetryReading } from '@telemetry/shared';
import { DatabaseService } from '../database/database.service';
import { DuplicateReadingError, TelemetryRepository } from './telemetry.repository';

const query = (patch: Partial<ListQuery> = {}): ListQuery => ({
  page: 1,
  limit: 50,
  sortBy: 'timestamp',
  order: 'desc',
  ...patch,
});

let n = 0;
const reading = (patch: Partial<TelemetryReading> = {}): TelemetryReading => ({
  id: `id-${++n}`,
  satelliteId: 'ISS',
  timestamp: `2026-12-22T14:00:${String(n % 60).padStart(2, '0')}.000Z`,
  altitude: 418,
  velocity: 7.66,
  status: 'healthy',
  ...patch,
});

describe('TelemetryRepository', () => {
  let database: DatabaseService;
  let repo: TelemetryRepository;

  beforeEach(() => {
    database = new DatabaseService();
    repo = new TelemetryRepository(database);
  });
  afterEach(() => database.onApplicationShutdown());

  it('stores and finds a reading by id', () => {
    const r = reading();
    repo.insert(r);
    expect(repo.findById(r.id)).toEqual(r);
    expect(repo.findById('missing')).toBeUndefined();
  });

  it('deletes a reading once', () => {
    const r = reading();
    repo.insert(r);
    expect(repo.delete(r.id)).toBe(true);
    expect(repo.delete(r.id)).toBe(false);
  });

  it('filters by satellite ID ignoring case, and by status', () => {
    repo.insert(reading({ satelliteId: 'ISS' }));
    repo.insert(reading({ satelliteId: 'HUBBLE', status: 'critical' }));
    repo.insert(reading({ satelliteId: 'iss', status: 'critical' }));

    expect(repo.list(query({ satelliteId: 'iss' })).total).toBe(2);
    expect(repo.list(query({ status: 'critical' })).total).toBe(2);
    expect(repo.list(query({ satelliteId: 'ISS', status: 'critical' })).total).toBe(1);
  });

  it('does not match partial IDs', () => {
    repo.insert(reading({ satelliteId: 'MISSION-7' }));
    expect(repo.list(query({ satelliteId: 'ISS' })).total).toBe(0);
  });

  it('sorts by each allowed field in both directions', () => {
    // Each field has its own order, so sorting by the wrong column can't pass.
    repo.insert(reading({ id: 'a', altitude: 500, velocity: 9 }));
    repo.insert(reading({ id: 'b', altitude: 400, velocity: 3 }));
    repo.insert(reading({ id: 'c', altitude: 600, velocity: 6 }));
    const ids = (sortBy: ListQuery['sortBy'], order: ListQuery['order']) =>
      repo.list(query({ sortBy, order })).rows.map((r) => r.id);
    expect(ids('timestamp', 'asc')).toEqual(['a', 'b', 'c']);
    expect(ids('timestamp', 'desc')).toEqual(['c', 'b', 'a']);
    expect(ids('altitude', 'asc')).toEqual(['b', 'a', 'c']);
    expect(ids('altitude', 'desc')).toEqual(['c', 'a', 'b']);
    expect(ids('velocity', 'asc')).toEqual(['b', 'c', 'a']);
    expect(ids('velocity', 'desc')).toEqual(['a', 'c', 'b']);
  });

  it('keeps a stable order for equal values, so pages never repeat or skip rows', () => {
    for (let i = 0; i < 7; i++) repo.insert(reading({ satelliteId: `SAT-${i}`, altitude: 500 }));
    const ids = (order: 'asc' | 'desc') =>
      [1, 2, 3].flatMap((page) =>
        repo.list(query({ page, limit: 3, sortBy: 'altitude', order })).rows.map((r) => r.satelliteId),
      );
    const inserted = ['SAT-0', 'SAT-1', 'SAT-2', 'SAT-3', 'SAT-4', 'SAT-5', 'SAT-6'];
    expect(ids('asc')).toEqual(inserted);
    expect(ids('desc')).toEqual([...inserted].reverse());
  });

  it('pages with an accurate total, and returns no rows past the end', () => {
    for (let i = 0; i < 5; i++) repo.insert(reading());
    expect(repo.list(query({ page: 2, limit: 2 }))).toMatchObject({ total: 5 });
    expect(repo.list(query({ page: 2, limit: 2 })).rows).toHaveLength(2);
    expect(repo.list(query({ page: 9, limit: 2 }))).toEqual({ rows: [], total: 5 });
  });

  it('rejects a second reading for the same satellite and time, ignoring ID case', () => {
    repo.insert(reading({ satelliteId: 'ISS', timestamp: '2026-12-22T14:03:22.000Z' }));
    const dup = () => repo.insert(reading({ satelliteId: 'iss', timestamp: '2026-12-22T14:03:22.000Z' }));
    expect(dup).toThrow(DuplicateReadingError);
  });

  it('enforces its CHECK constraints even if validation were bypassed', () => {
    expect(() => repo.insert(reading({ altitude: 0 }))).toThrow();
    expect(() => repo.insert(reading({ status: 'ok' as never }))).toThrow();
  });
});
