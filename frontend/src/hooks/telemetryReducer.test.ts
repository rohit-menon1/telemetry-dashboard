import { ApiError } from '../api/telemetryApi';
import { initialState, telemetryReducer, type State } from './telemetryReducer';

const AT = '2026-12-22T14:10:00.000Z';
const page = (p: number, total: number, limit = 10) => ({
  page: p,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});
const row = {
  id: 'r1',
  satelliteId: 'ISS',
  timestamp: '2026-12-22T14:03:22.000Z',
  altitude: 418,
  velocity: 7.66,
  status: 'healthy' as const,
};

describe('telemetryReducer', () => {
  it('stores a successful page and clears any error', () => {
    const failed: State = { ...initialState, phase: 'error', error: new ApiError('network', 'down') };
    const next = telemetryReducer(failed, {
      type: 'FETCH_SUCCESS',
      rows: [row],
      pagination: page(1, 1),
      receivedAt: AT,
    });
    expect(next).toMatchObject({ phase: 'ready', error: null, rows: [row], lastUpdated: AT });
  });

  it('keeps the last rows and their load time when a reload fails', () => {
    const ready: State = { ...initialState, phase: 'ready', rows: [row], pagination: page(1, 1), lastUpdated: AT };
    const next = telemetryReducer(telemetryReducer(ready, { type: 'FETCH_START' }), {
      type: 'FETCH_FAILURE',
      error: new ApiError('network', 'down'),
    });
    expect(next.phase).toBe('error');
    expect(next.rows).toEqual([row]);
    expect(next.lastUpdated).toBe(AT);
  });

  it('goes back to page 1 when a filter changes', () => {
    const onPage3: State = { ...initialState, query: { ...initialState.query, page: 3 } };
    expect(telemetryReducer(onPage3, { type: 'SET_FILTERS', status: 'critical' }).query).toMatchObject({
      page: 1,
      status: 'critical',
    });
    expect(telemetryReducer(onPage3, { type: 'RESET_FILTERS' }).query).toMatchObject({
      page: 1,
      satelliteId: '',
      status: '',
    });
  });

  it('sorts a new column ascending (timestamp descending), and toggles the same column', () => {
    const alt = telemetryReducer(initialState, { type: 'TOGGLE_SORT', field: 'altitude' });
    expect(alt.query).toMatchObject({ sortBy: 'altitude', order: 'asc' });
    expect(telemetryReducer(alt, { type: 'TOGGLE_SORT', field: 'altitude' }).query.order).toBe('desc');
    expect(telemetryReducer(alt, { type: 'TOGGLE_SORT', field: 'timestamp' }).query).toMatchObject({ order: 'desc' });
  });

  it('steps back to the last real page when the current page comes back empty', () => {
    const onPage3: State = { ...initialState, query: { ...initialState.query, page: 3 } };
    const next = telemetryReducer(onPage3, {
      type: 'FETCH_SUCCESS',
      rows: [],
      pagination: page(3, 20),
      receivedAt: AT,
    });
    expect(next.query.page).toBe(2);
  });

  it('goes back to page 1 when the page size changes', () => {
    const onPage3: State = { ...initialState, query: { ...initialState.query, page: 3 } };
    expect(telemetryReducer(onPage3, { type: 'SET_PAGE_SIZE', limit: 50 }).query).toMatchObject({ page: 1, limit: 50 });
  });

  it('never goes below page 1', () => {
    expect(telemetryReducer(initialState, { type: 'SET_PAGE', page: 0 }).query.page).toBe(1);
  });

  it('bumps the reload key to refetch the same query', () => {
    expect(telemetryReducer(initialState, { type: 'RELOAD' }).reloadKey).toBe(1);
  });
});
