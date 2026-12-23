import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app';

const valid = {
  satelliteId: 'ISS',
  timestamp: '2026-12-22T14:03:22Z',
  altitude: 418.2,
  velocity: 7.66,
  status: 'healthy',
};

describe('/telemetry (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeEach(async () => {
    app = await createTestApp();
  });
  afterEach(async () => {
    await app.close();
  });

  describe('POST /telemetry', () => {
    it('creates a reading, normalizes it and returns its location', async () => {
      const res = await http()
        .post('/telemetry')
        .send({ ...valid, timestamp: '2026-12-22T19:33:22+05:30', status: 'Healthy' })
        .expect(201);
      expect(res.body).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        satelliteId: 'ISS',
        timestamp: '2026-12-22T14:03:22.000Z',
        altitude: 418.2,
        velocity: 7.66,
        status: 'healthy',
      });
      const resolve = (url: string) => new URL(res.headers.location, url).pathname;
      expect(resolve('http://localhost:3000/telemetry')).toBe(`/telemetry/${res.body.id}`);
      expect(resolve('http://localhost:8080/api/telemetry')).toBe(`/api/telemetry/${res.body.id}`);
    });

    it.each([
      ['negative altitude', { altitude: -5 }, 'altitude'],
      ['zero velocity', { velocity: 0 }, 'velocity'],
      ['altitude as a string', { altitude: '400' }, 'altitude'],
      ['timestamp without a timezone', { timestamp: '2026-12-22T14:03:22' }, 'timestamp'],
      ['impossible date', { timestamp: '2026-02-30T00:00:00Z' }, 'timestamp'],
      ['unknown status', { status: 'ok' }, 'status'],
      ['unknown field', { id: 'mine' }, 'id'],
    ])('rejects %s with 400 naming the field', async (_name, patch, field) => {
      const res = await http()
        .post('/telemetry')
        .send({ ...valid, ...patch })
        .expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
    });

    it('rejects a JSON array or null body', async () => {
      await http().post('/telemetry').send([valid]).expect(400);
      const res = await http().post('/telemetry').set('Content-Type', 'application/json').send('null').expect(400);
      expect(res.body.error.code).toBe('MALFORMED_JSON');
    });

    it('returns 409 for the same satellite and instant, even in another case or offset', async () => {
      await http().post('/telemetry').send(valid).expect(201);
      const res = await http()
        .post('/telemetry')
        .send({ ...valid, satelliteId: 'iss', timestamp: '2026-12-22T19:33:22+05:30' })
        .expect(409);
      expect(res.body.error.code).toBe('DUPLICATE_READING');
    });
  });

  describe('GET /telemetry', () => {
    beforeEach(async () => {
      const rows = [
        ['ISS', '2026-12-22T14:00:00Z', 418, 7.66, 'healthy'],
        ['ISS', '2026-12-22T14:05:00Z', 417, 7.66, 'warning'],
        ['HUBBLE', '2026-12-22T14:10:00Z', 535, 7.59, 'critical'],
        ['GOES-16', '2026-12-22T14:15:00Z', 35786, 3.07, 'healthy'],
      ] as const;
      for (const [satelliteId, timestamp, altitude, velocity, status] of rows) {
        await http().post('/telemetry').send({ satelliteId, timestamp, altitude, velocity, status }).expect(201);
      }
    });

    it('returns everything newest first, with pagination', async () => {
      const res = await http().get('/telemetry').expect(200);
      expect(res.body.data.map((r: { timestamp: string }) => r.timestamp)).toEqual([
        '2026-12-22T14:15:00.000Z',
        '2026-12-22T14:10:00.000Z',
        '2026-12-22T14:05:00.000Z',
        '2026-12-22T14:00:00.000Z',
      ]);
      expect(res.body.pagination).toEqual({ page: 1, limit: 50, total: 4, totalPages: 1 });
    });

    it('filters by satellite ID (any case) and status', async () => {
      const bySat = await http().get('/telemetry?satelliteId=iss').expect(200);
      expect(bySat.body.pagination.total).toBe(2);
      const both = await http().get('/telemetry?satelliteId=ISS&status=warning').expect(200);
      expect(both.body.data).toHaveLength(1);
      expect(both.body.data[0].altitude).toBe(417);
    });

    it('treats empty filters as no filter', async () => {
      const res = await http().get('/telemetry?satelliteId=&status=').expect(200);
      expect(res.body.pagination.total).toBe(4);
    });

    it('sorts and pages', async () => {
      const res = await http().get('/telemetry?sortBy=altitude&order=asc&page=2&limit=2').expect(200);
      expect(res.body.data.map((r: { altitude: number }) => r.altitude)).toEqual([535, 35786]);
      expect(res.body.pagination).toEqual({ page: 2, limit: 2, total: 4, totalPages: 2 });
    });

    it('returns an empty page past the end', async () => {
      const res = await http().get('/telemetry?page=9').expect(200);
      expect(res.body).toEqual({ data: [], pagination: { page: 9, limit: 50, total: 4, totalPages: 1 } });
    });

    it.each([
      ['an unknown parameter', '?satelliteID=ISS'],
      ['a repeated parameter', '?status=healthy&status=critical'],
      ['an invalid status', '?status=ok'],
      ['page 0', '?page=0'],
      ['a limit over 200', '?limit=201'],
      ['an unsupported sort field', '?sortBy=id'],
    ])('rejects %s with 400', async (_name, qs) => {
      const res = await http().get(`/telemetry${qs}`).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET and DELETE /telemetry/:id', () => {
    it('gets, deletes, then reports 404', async () => {
      const { body: created } = await http().post('/telemetry').send(valid).expect(201);
      await http().get(`/telemetry/${created.id}`).expect(200, created);
      await http().delete(`/telemetry/${created.id}`).expect(204);
      await http().get(`/telemetry/${created.id}`).expect(404);
      const again = await http().delete(`/telemetry/${created.id}`).expect(404);
      expect(again.body.error.code).toBe('NOT_FOUND');
    });

    it('returns 404 for a malformed ID', async () => {
      await http().get('/telemetry/not-a-uuid').expect(404);
    });

    it('lets a deleted reading be posted again', async () => {
      const { body } = await http().post('/telemetry').send(valid).expect(201);
      await http().delete(`/telemetry/${body.id}`).expect(204);
      await http().post('/telemetry').send(valid).expect(201);
    });
  });
});
