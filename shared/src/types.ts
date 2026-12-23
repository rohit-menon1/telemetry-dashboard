import type { TelemetryStatus } from './schemas';

export interface TelemetryReading {
  id: string;
  satelliteId: string;
  timestamp: string;
  altitude: number;
  velocity: number;
  status: TelemetryStatus;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TelemetryPage {
  data: TelemetryReading[];
  pagination: Pagination;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: FieldError[];
  };
}
