import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { CreateTelemetry, ListQuery, TelemetryPage, TelemetryReading } from '@telemetry/shared';
import { DuplicateReadingError, TelemetryRepository } from './telemetry.repository';

@Injectable()
export class TelemetryService {
  constructor(private readonly repository: TelemetryRepository) {}

  list(query: ListQuery): TelemetryPage {
    const { rows, total } = this.repository.list(query);
    return {
      data: rows,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  findOne(id: string): TelemetryReading {
    const reading = this.repository.findById(id);
    if (!reading) throw notFound(id);
    return reading;
  }

  create(input: CreateTelemetry): TelemetryReading {
    const reading: TelemetryReading = { id: randomUUID(), ...input };
    try {
      this.repository.insert(reading);
    } catch (err) {
      if (err instanceof DuplicateReadingError) {
        throw new ConflictException({
          code: 'DUPLICATE_READING',
          message: `${input.satelliteId} already has a reading at ${input.timestamp}`,
          details: [{ field: 'timestamp', message: 'Already recorded for this satellite' }],
        });
      }
      throw err;
    }
    return reading;
  }

  remove(id: string): void {
    if (!this.repository.delete(id)) throw notFound(id);
  }
}

function notFound(id: string): NotFoundException {
  return new NotFoundException({ code: 'NOT_FOUND', message: `No telemetry reading with id ${id}` });
}
