import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { toFieldErrors } from '@telemetry/shared';
import type { ZodTypeAny, z } from 'zod';

// Used instead of class-validator so the API and the dashboard form share one set of rules.
@Injectable()
export class ZodValidationPipe<S extends ZodTypeAny> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown, metadata: ArgumentMetadata): z.output<S> {
    const input = metadata.type === 'body' && value === undefined ? {} : value;
    const result = this.schema.safeParse(input);
    if (result.success) return result.data;
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: metadata.type === 'query' ? 'Invalid query parameters' : 'Invalid request body',
      details: toFieldErrors(result.error),
    });
  }
}
