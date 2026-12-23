import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DuplicateReadingError, TelemetryRepository } from './telemetry.repository';
import { TelemetryService } from './telemetry.service';

const input = {
  satelliteId: 'ISS',
  timestamp: '2026-12-22T14:03:22.000Z',
  altitude: 418.2,
  velocity: 7.66,
  status: 'healthy' as const,
};

describe('TelemetryService', () => {
  let service: TelemetryService;
  let repo: jest.Mocked<Pick<TelemetryRepository, 'insert' | 'findById' | 'delete' | 'list'>>;

  beforeEach(async () => {
    repo = { insert: jest.fn(), findById: jest.fn(), delete: jest.fn(), list: jest.fn() };
    const moduleRef = await Test.createTestingModule({
      providers: [TelemetryService, { provide: TelemetryRepository, useValue: repo }],
    }).compile();
    service = moduleRef.get(TelemetryService);
  });

  it('creates a reading with a new UUID', () => {
    const created = service.create(input);
    expect(created).toMatchObject(input);
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(repo.insert).toHaveBeenCalledWith(created);
  });

  it('turns a duplicate into a 409 on the timestamp field', () => {
    repo.insert.mockImplementation(() => {
      throw new DuplicateReadingError();
    });
    expect(() => service.create(input)).toThrow(ConflictException);
    try {
      service.create(input);
    } catch (e) {
      expect((e as ConflictException).getResponse()).toMatchObject({
        code: 'DUPLICATE_READING',
        details: [{ field: 'timestamp', message: expect.any(String) }],
      });
    }
  });

  it('lets unexpected storage errors through untouched', () => {
    repo.insert.mockImplementation(() => {
      throw new Error('disk on fire');
    });
    expect(() => service.create(input)).toThrow('disk on fire');
  });

  it('throws 404 for a missing reading on get and delete', () => {
    repo.findById.mockReturnValue(undefined);
    repo.delete.mockReturnValue(false);
    expect(() => service.findOne('nope')).toThrow(NotFoundException);
    expect(() => service.remove('nope')).toThrow(NotFoundException);
  });

  it('wraps a page with pagination totals', () => {
    repo.list.mockReturnValue({ rows: [], total: 101 });
    const page = service.list({ page: 2, limit: 50, sortBy: 'timestamp', order: 'desc' });
    expect(page.pagination).toEqual({ page: 2, limit: 50, total: 101, totalPages: 3 });
  });

  it('reports zero pages when there is no data', () => {
    repo.list.mockReturnValue({ rows: [], total: 0 });
    expect(service.list({ page: 1, limit: 50, sortBy: 'timestamp', order: 'desc' }).pagination.totalPages).toBe(0);
  });
});
