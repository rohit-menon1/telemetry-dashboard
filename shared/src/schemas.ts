import { z } from 'zod';
import { isValidTimestamp, normalizeTimestamp } from './timestamp';

export const STATUSES = ['healthy', 'warning', 'critical'] as const;
export type TelemetryStatus = (typeof STATUSES)[number];

export const SORT_FIELDS = ['timestamp', 'altitude', 'velocity'] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export const MAX_PAGE_SIZE = 200;
export const DEFAULT_PAGE_SIZE = 50;

const typeError = (label: string, expected: string) => (issue: { input?: unknown }) =>
  issue.input === undefined ? `${label} is required` : `${label} must be ${expected}`;

export const satelliteIdSchema = z
  .string({ error: typeError('Satellite ID', 'text') })
  .trim()
  .min(1, 'Satellite ID is required')
  .max(64, 'Satellite ID must be 64 characters or fewer')
  .regex(/^[A-Za-z0-9 _-]+$/, 'Use only letters, digits, spaces, - and _');

export const statusSchema = z
  .string({ error: typeError('Status', 'text') })
  .trim()
  .toLowerCase()
  .pipe(z.enum(STATUSES, { error: `Status must be one of: ${STATUSES.join(', ')}` }));

export const timestampSchema = z
  .string({ error: typeError('Timestamp', 'text') })
  .trim()
  .refine(isValidTimestamp, {
    message: 'Timestamp must be ISO 8601 with a timezone, e.g. 2026-12-22T14:03:22Z',
  })
  .transform(normalizeTimestamp);

// No coercion: "400" is a client bug, not a number. z.number() also rejects 1e309, which parses as Infinity.
const positiveNumber = (label: string) =>
  z.number({ error: typeError(label, 'a number') }).positive(`${label} must be greater than 0`);

export const createTelemetrySchema = z
  .object({
    satelliteId: satelliteIdSchema,
    timestamp: timestampSchema,
    altitude: positiveNumber('Altitude'),
    velocity: positiveNumber('Velocity'),
    status: statusSchema,
  })
  .strict();

export type CreateTelemetry = z.output<typeof createTelemetrySchema>;

const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

const wholeNumber = (label: string, fallback: number, min: number, max: number) =>
  z
    .string({ error: `${label} must be given once` })
    .regex(/^\d+$/, `${label} must be a whole number`)
    .optional()
    .transform((v) => (v === undefined ? fallback : Number(v)))
    .pipe(z.number().int().min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`));

// strict() so a typo like ?satelliteID=ISS fails instead of returning every satellite.
export const listQuerySchema = z
  .object({
    satelliteId: z.preprocess(emptyToUndefined, satelliteIdSchema.optional()),
    status: z.preprocess(emptyToUndefined, statusSchema.optional()),
    page: wholeNumber('page', 1, 1, 1_000_000),
    limit: wholeNumber('limit', DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE),
    sortBy: z.enum(SORT_FIELDS, { error: `sortBy must be one of: ${SORT_FIELDS.join(', ')}` }).default('timestamp'),
    order: z.enum(['asc', 'desc'], { error: 'order must be asc or desc' }).default('desc'),
  })
  .strict();

export type ListQuery = z.output<typeof listQuerySchema>;
