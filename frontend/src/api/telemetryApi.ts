import type {
  CreateTelemetry,
  ErrorBody,
  SortField,
  TelemetryPage,
  TelemetryReading,
  TelemetryStatus,
} from '@telemetry/shared';

export const REQUEST_TIMEOUT_MS = 8000;
export const UNREACHABLE = "Can't reach the telemetry server.";

export interface Query {
  satelliteId: string;
  status: '' | TelemetryStatus;
  page: number;
  limit: number;
  sortBy: SortField;
  order: 'asc' | 'desc';
}

export class ApiError extends Error {
  constructor(
    readonly kind: 'network' | 'timeout' | 'http',
    message: string,
    readonly status?: number,
    readonly body?: ErrorBody,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const url = new URL(`/api${path}`, window.location.origin);

  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      signal,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    if (res.status === 204) return undefined as T;
    if (res.ok) return (await res.json()) as T;
  } catch (err) {
    if (init.signal?.aborted) throw err;
    if (timeout.aborted) throw new ApiError('timeout', 'The telemetry server took too long to respond.');
    throw new ApiError('network', UNREACHABLE);
  }

  const body = (await res.json().catch(() => null)) as ErrorBody | null;
  if (body?.error) throw new ApiError('http', body.error.message, res.status, body);
  // Our API always sends an error body. A bare 5xx comes from the Vite or nginx proxy when the API is down.
  if (res.status >= 500) throw new ApiError('network', UNREACHABLE);
  throw new ApiError('http', `Request failed (${res.status})`, res.status);
}

export function listTelemetry(query: Query, signal?: AbortSignal): Promise<TelemetryPage> {
  const params = new URLSearchParams({
    page: String(query.page),
    limit: String(query.limit),
    sortBy: query.sortBy,
    order: query.order,
  });
  if (query.satelliteId.trim()) params.set('satelliteId', query.satelliteId.trim());
  if (query.status) params.set('status', query.status);
  return request(`/telemetry?${params}`, { signal });
}

export function createTelemetry(input: CreateTelemetry): Promise<TelemetryReading> {
  return request('/telemetry', { method: 'POST', body: JSON.stringify(input) });
}

export function deleteTelemetry(id: string): Promise<void> {
  return request(`/telemetry/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export const telemetryApi = { list: listTelemetry, create: createTelemetry, remove: deleteTelemetry };
export type TelemetryApi = typeof telemetryApi;
