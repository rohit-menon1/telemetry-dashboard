import type { Pagination, SortField, TelemetryReading, TelemetryStatus } from '@telemetry/shared';
import type { ApiError, Query } from '../api/telemetryApi';

export interface State {
  query: Query;
  rows: TelemetryReading[];
  pagination: Pagination | null;
  phase: 'loading' | 'ready' | 'error';
  error: ApiError | null;
  lastUpdated: string | null;
  reloadKey: number;
}

export type Action =
  | { type: 'FETCH_START' }
  | { type: 'FETCH_SUCCESS'; rows: TelemetryReading[]; pagination: Pagination; receivedAt: string }
  | { type: 'FETCH_FAILURE'; error: ApiError }
  | { type: 'SET_FILTERS'; satelliteId?: string; status?: '' | TelemetryStatus }
  | { type: 'RESET_FILTERS' }
  | { type: 'TOGGLE_SORT'; field: SortField }
  | { type: 'SET_PAGE'; page: number }
  | { type: 'SET_PAGE_SIZE'; limit: number }
  | { type: 'RELOAD' };

export const PAGE_SIZES = [10, 25, 50];

export const initialState: State = {
  query: { satelliteId: '', status: '', page: 1, limit: PAGE_SIZES[0], sortBy: 'timestamp', order: 'desc' },
  rows: [],
  pagination: null,
  phase: 'loading',
  error: null,
  lastUpdated: null,
  reloadKey: 0,
};

export function telemetryReducer(state: State, action: Action): State {
  switch (action.type) {
    case 'FETCH_START':
      return { ...state, phase: 'loading' };
    case 'FETCH_SUCCESS': {
      const { pagination } = action;
      if (action.rows.length === 0 && state.query.page > 1 && pagination.total > 0) {
        return { ...state, query: { ...state.query, page: Math.max(1, pagination.totalPages) } };
      }
      return { ...state, rows: action.rows, pagination, phase: 'ready', error: null, lastUpdated: action.receivedAt };
    }
    case 'FETCH_FAILURE':
      return { ...state, phase: 'error', error: action.error };
    case 'SET_FILTERS':
      return {
        ...state,
        query: {
          ...state.query,
          satelliteId: action.satelliteId ?? state.query.satelliteId,
          status: action.status ?? state.query.status,
          page: 1,
        },
      };
    case 'RESET_FILTERS':
      return { ...state, query: { ...state.query, satelliteId: '', status: '', page: 1 } };
    case 'TOGGLE_SORT': {
      const same = state.query.sortBy === action.field;
      const order = same
        ? state.query.order === 'asc'
          ? 'desc'
          : 'asc'
        : action.field === 'timestamp'
          ? 'desc'
          : 'asc';
      return { ...state, query: { ...state.query, sortBy: action.field, order, page: 1 } };
    }
    case 'SET_PAGE':
      return { ...state, query: { ...state.query, page: Math.max(1, action.page) } };
    case 'SET_PAGE_SIZE':
      return { ...state, query: { ...state.query, limit: action.limit, page: 1 } };
    case 'RELOAD':
      return { ...state, reloadKey: state.reloadKey + 1 };
  }
}
