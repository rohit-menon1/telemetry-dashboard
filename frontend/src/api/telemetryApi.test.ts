import { http, HttpResponse } from 'msw';
import { listIsSlow, server } from '../test/mockApi';
import { initialState } from '../hooks/telemetryReducer';
import { ApiError, REQUEST_TIMEOUT_MS, deleteTelemetry, listTelemetry } from './telemetryApi';

describe('telemetryApi', () => {
  it('sends only the filters that are set', async () => {
    let seen: URL | undefined;
    server.use(
      http.get('*/api/telemetry', ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json({ data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
      }),
    );
    await listTelemetry({ ...initialState.query, satelliteId: 'ISS' });
    expect(Object.fromEntries(seen!.searchParams)).toEqual({
      page: '1',
      limit: '10',
      sortBy: 'timestamp',
      order: 'desc',
      satelliteId: 'ISS',
    });
  });

  it('reports a network failure as kind "network"', async () => {
    server.use(http.get('*/api/telemetry', () => HttpResponse.error()));
    await expect(listTelemetry(initialState.query)).rejects.toMatchObject({ kind: 'network' });
  });

  it('reports an unreadable success response as unreachable', async () => {
    server.use(http.get('*/api/telemetry', () => HttpResponse.html('<html></html>')));
    await expect(listTelemetry(initialState.query)).rejects.toMatchObject({ kind: 'network' });
  });

  it.each([
    ['an empty object', () => HttpResponse.json({})],
    ['a reading with a missing field', () => HttpResponse.json({ data: [{ id: 'r1' }], pagination: {} })],
    ['no content', () => new HttpResponse(null, { status: 204 })],
  ])('rejects a success response with %s', async (_name, respond) => {
    server.use(http.get('*/api/telemetry', respond));
    await expect(listTelemetry(initialState.query)).rejects.toMatchObject({ message: 'Unexpected response format' });
  });

  it("carries the server's error code, message and status", async () => {
    const error = await deleteTelemetry('missing').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'http', status: 404, body: { error: { code: 'NOT_FOUND' } } });
  });

  it('gives up on a server that never answers', async () => {
    const shortTimeout = AbortSignal.timeout(20);
    const spy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(shortTimeout);
    listIsSlow(200);
    await expect(listTelemetry(initialState.query)).rejects.toMatchObject({ kind: 'timeout' });
    expect(spy).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
    spy.mockRestore();
  });

  it('passes a cancellation through untouched, so callers can ignore it', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(listTelemetry(initialState.query, controller.signal)).rejects.not.toBeInstanceOf(ApiError);
  });
});
