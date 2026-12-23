import type { ZodError } from 'zod';
import type { FieldError } from './types';

export function toFieldErrors(error: ZodError): FieldError[] {
  const out: FieldError[] = [];
  for (const issue of error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) out.push({ field: key, message: 'Unknown field' });
      continue;
    }
    out.push({ field: issue.path.join('.') || '(body)', message: issue.message });
  }
  return out;
}
