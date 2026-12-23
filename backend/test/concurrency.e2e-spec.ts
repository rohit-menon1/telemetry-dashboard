import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app';

// A ground station can retransmit the same reading several times at once.
// Handlers are synchronous today, so this mainly guards against a future async check-then-insert.
describe('Concurrent duplicate submissions (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('stores exactly one of 20 identical POSTs sent at the same time', async () => {
    const body = {
      satelliteId: 'ISS',
      timestamp: '2026-12-22T14:03:22Z',
      altitude: 418.2,
      velocity: 7.66,
      status: 'healthy',
    };
    const server = app.getHttpServer();
    const results = await Promise.all(Array.from({ length: 20 }, () => request(server).post('/telemetry').send(body)));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);

    const list = await request(server).get('/telemetry').expect(200);
    expect(list.body.pagination.total).toBe(1);
  });

  it('accepts 20 different readings sent at the same time', async () => {
    const server = app.getHttpServer();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        request(server)
          .post('/telemetry')
          .send({
            satelliteId: `SAT-${i}`,
            timestamp: '2026-12-22T15:00:00Z',
            altitude: 500 + i,
            velocity: 7.5,
            status: 'healthy',
          }),
      ),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
  });
});
