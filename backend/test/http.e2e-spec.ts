import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app';

describe('HTTP edge cases (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('answers the health check', async () => {
    await http().get('/health').expect(200, { status: 'ok' });
  });

  it('returns 400 MALFORMED_JSON for broken JSON', async () => {
    const res = await http().post('/telemetry').set('Content-Type', 'application/json').send('{"altitude": }');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
  });

  it('returns 415 for a body that is not JSON', async () => {
    const res = await http().post('/telemetry').set('Content-Type', 'text/plain').send('hello');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('returns 415 for an unsupported charset', async () => {
    const res = await http().post('/telemetry').set('Content-Type', 'application/json; charset=iso-8859-1').send('{}');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('returns 413 for a body over 10 KB', async () => {
    const res = await http()
      .post('/telemetry')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ satelliteId: 'x'.repeat(20_000) }));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('lists every missing field for a POST with no body', async () => {
    const res = await http().post('/telemetry').expect(400);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual([
      'satelliteId',
      'timestamp',
      'altitude',
      'velocity',
      'status',
    ]);
  });

  it('returns 404 in the standard format for an unknown route', async () => {
    const res = await http().get('/nope').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
