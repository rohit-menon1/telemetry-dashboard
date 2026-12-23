import { http, HttpResponse, delay } from 'msw';
import { setupServer } from 'msw/node';
import type { TelemetryReading } from '@telemetry/shared';

export const SEED: TelemetryReading[] = [
  {
    id: 'r1',
    satelliteId: 'ISS',
    timestamp: '2026-12-22T14:03:22.000Z',
    altitude: 418.2,
    velocity: 7.66,
    status: 'healthy',
  },
  {
    id: 'r2',
    satelliteId: 'HUBBLE',
    timestamp: '2026-12-22T13:58:10.000Z',
    altitude: 535.1,
    velocity: 7.59,
    status: 'warning',
  },
  {
    id: 'r3',
    satelliteId: 'STARLINK-1007',
    timestamp: '2026-12-22T13:47:05.000Z',
    altitude: 549.8,
    velocity: 7.59,
    status: 'critical',
  },
];

export let store: TelemetryReading[] = [];
export const requests: URL[] = [];
let nextId = 1;

export function resetStore(rows: TelemetryReading[] = SEED) {
  store = rows.map((r) => ({ ...r }));
  requests.length = 0;
}

const KEYS = { timestamp: 'timestamp', altitude: 'altitude', velocity: 'velocity' } as const;

export const handlers = [
  http.get('*/api/telemetry', ({ request }) => {
    const url = new URL(request.url);
    requests.push(url);
    const q = url.searchParams;
    const page = Number(q.get('page') ?? 1);
    const limit = Number(q.get('limit') ?? 50);
    const key = KEYS[(q.get('sortBy') ?? 'timestamp') as keyof typeof KEYS];
    const dir = q.get('order') === 'asc' ? 1 : -1;
    const rows = store
      .filter((r) => !q.get('satelliteId') || r.satelliteId.toUpperCase() === q.get('satelliteId')!.toUpperCase())
      .filter((r) => !q.get('status') || r.status === q.get('status'))
      .sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * dir);
    return HttpResponse.json({
      data: rows.slice((page - 1) * limit, page * limit),
      pagination: { page, limit, total: rows.length, totalPages: Math.ceil(rows.length / limit) },
    });
  }),
  http.post('*/api/telemetry', async ({ request }) => {
    const body = (await request.json()) as Omit<TelemetryReading, 'id'>;
    if (
      store.some(
        (r) => r.satelliteId.toUpperCase() === body.satelliteId.toUpperCase() && r.timestamp === body.timestamp,
      )
    ) {
      return HttpResponse.json(
        {
          error: {
            code: 'DUPLICATE_READING',
            message: `${body.satelliteId} already has a reading at ${body.timestamp}`,
            details: [{ field: 'timestamp', message: 'Already recorded' }],
          },
        },
        { status: 409 },
      );
    }
    const created = { id: `n${nextId++}`, ...body };
    store.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),
  http.delete('*/api/telemetry/:id', ({ params }) => {
    const before = store.length;
    store = store.filter((r) => r.id !== params.id);
    if (store.length === before) {
      return HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
    }
    return new HttpResponse(null, { status: 204 });
  }),
];

export const server = setupServer(...handlers);

export const apiIsDownBehindProxy = (status: number) =>
  server.use(http.all('*/api/*', () => new HttpResponse('', { status, headers: { 'Content-Type': 'text/plain' } })));

export const listFailsWithNetworkError = () => server.use(http.get('*/api/telemetry', () => HttpResponse.error()));

export const listIsSlow = (ms = 200) =>
  server.use(
    http.get('*/api/telemetry', async () => {
      await delay(ms);
      return HttpResponse.json({ data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
    }),
  );
