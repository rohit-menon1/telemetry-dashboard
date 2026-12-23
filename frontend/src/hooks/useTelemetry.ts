import { useCallback, useEffect, useReducer } from 'react';
import type { CreateTelemetry, SortField, TelemetryReading, TelemetryStatus } from '@telemetry/shared';
import { ApiError, UNREACHABLE, telemetryApi, type TelemetryApi } from '../api/telemetryApi';
import { initialState, telemetryReducer } from './telemetryReducer';

export function useTelemetry(api: TelemetryApi = telemetryApi) {
  const [state, dispatch] = useReducer(telemetryReducer, initialState);
  const { query, reloadKey } = state;

  useEffect(() => {
    const controller = new AbortController();
    dispatch({ type: 'FETCH_START' });
    api
      .list(query, controller.signal)
      .then((page) =>
        dispatch({
          type: 'FETCH_SUCCESS',
          rows: page.data,
          pagination: page.pagination,
          receivedAt: new Date().toISOString(),
        }),
      )
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const error = err instanceof ApiError ? err : new ApiError('network', UNREACHABLE);
        dispatch({ type: 'FETCH_FAILURE', error });
      });
    return () => controller.abort();
  }, [api, query, reloadKey]);

  const create = useCallback(
    async (input: CreateTelemetry): Promise<TelemetryReading> => {
      const created = await api.create(input);
      dispatch({ type: 'RELOAD' });
      return created;
    },
    [api],
  );

  const remove = useCallback(
    async (id: string): Promise<void> => {
      try {
        await api.remove(id);
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 404)) throw err;
      }
      dispatch({ type: 'RELOAD' });
    },
    [api],
  );

  return {
    ...state,
    setSatelliteFilter: useCallback((satelliteId: string) => dispatch({ type: 'SET_FILTERS', satelliteId }), []),
    setStatusFilter: useCallback((status: '' | TelemetryStatus) => dispatch({ type: 'SET_FILTERS', status }), []),
    resetFilters: useCallback(() => dispatch({ type: 'RESET_FILTERS' }), []),
    toggleSort: useCallback((field: SortField) => dispatch({ type: 'TOGGLE_SORT', field }), []),
    setPage: useCallback((page: number) => dispatch({ type: 'SET_PAGE', page }), []),
    setPageSize: useCallback((limit: number) => dispatch({ type: 'SET_PAGE_SIZE', limit }), []),
    reload: useCallback(() => dispatch({ type: 'RELOAD' }), []),
    create,
    remove,
  };
}
