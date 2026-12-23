import { BadRequestException } from '@nestjs/common';
import { createTelemetrySchema, listQuerySchema } from '@telemetry/shared';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  it('returns the parsed, normalized value', () => {
    const pipe = new ZodValidationPipe(listQuerySchema);
    expect(pipe.transform({ page: '2' }, { type: 'query' })).toMatchObject({ page: 2, limit: 50 });
  });

  it('lists every missing field when the body is absent', () => {
    const pipe = new ZodValidationPipe(createTelemetrySchema);
    try {
      pipe.transform(undefined, { type: 'body' });
      fail('expected an error');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      const fields = ((e as BadRequestException).getResponse() as { details: { field: string }[] }).details.map(
        (d) => d.field,
      );
      expect(fields).toEqual(['satelliteId', 'timestamp', 'altitude', 'velocity', 'status']);
    }
  });

  it('names unknown query parameters', () => {
    const pipe = new ZodValidationPipe(listQuerySchema);
    expect(() => pipe.transform({ satelliteID: 'ISS' }, { type: 'query' })).toThrow(BadRequestException);
    try {
      pipe.transform({ satelliteID: 'ISS' }, { type: 'query' });
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject({
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: [{ field: 'satelliteID', message: 'Unknown field' }],
      });
    }
  });
});
