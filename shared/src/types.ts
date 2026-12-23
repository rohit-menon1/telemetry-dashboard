import { z } from 'zod';
import { STATUSES } from './schemas';

export const telemetryReadingSchema = z.object({
  id: z.string(),
  satelliteId: z.string(),
  timestamp: z.iso.datetime(),
  altitude: z.number(),
  velocity: z.number(),
  status: z.enum(STATUSES),
});

export const telemetryPageSchema = z.object({
  data: z.array(telemetryReadingSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});

export type TelemetryReading = z.output<typeof telemetryReadingSchema>;
export type TelemetryPage = z.output<typeof telemetryPageSchema>;
export type Pagination = TelemetryPage['pagination'];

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
