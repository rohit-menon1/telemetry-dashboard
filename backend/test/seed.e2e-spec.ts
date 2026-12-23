import request from 'supertest';
import { createTestApp } from './utils/create-test-app';

describe('Sample data (e2e)', () => {
  it('is loaded only when SEED is on', async () => {
    for (const [seed, total] of [
      [true, 30],
      [false, 0],
    ] as const) {
      const app = await createTestApp({ seed });
      const res = await request(app.getHttpServer()).get('/telemetry').expect(200);
      expect(res.body.pagination.total).toBe(total);
      await app.close();
    }
  });
});
