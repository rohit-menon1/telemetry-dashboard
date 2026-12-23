import { z } from 'zod';

const MESSAGE = 'Timestamp must be ISO 8601 with a timezone, e.g. 2026-12-22T14:03:22Z';

// Date.parse isn't enough on its own: it turns Feb 30 into Mar 2.
// Stored as UTC with milliseconds. The last check keeps the UTC year within 1-9999, so every value is 24 characters.
export const isoTimestamp = z.iso
  .datetime({ offset: true, error: MESSAGE })
  .transform((value) => new Date(value).toISOString())
  .refine((utc) => utc.length === 24 && !utc.startsWith('0000'), { error: MESSAGE });
