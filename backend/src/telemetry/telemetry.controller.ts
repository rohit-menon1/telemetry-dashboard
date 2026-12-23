import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  createTelemetrySchema,
  listQuerySchema,
  type CreateTelemetry,
  type ListQuery,
  type TelemetryPage,
  type TelemetryReading,
} from '@telemetry/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { TelemetryService } from './telemetry.service';

@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Get()
  list(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery): TelemetryPage {
    return this.telemetry.list(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string): TelemetryReading {
    return this.telemetry.findOne(id);
  }

  @Post()
  @HttpCode(201)
  create(
    @Body(new ZodValidationPipe(createTelemetrySchema)) body: CreateTelemetry,
    @Res({ passthrough: true }) res: Response,
  ): TelemetryReading {
    const reading = this.telemetry.create(body);
    // Relative, so it also works behind the proxy, where the path starts with /api.
    res.location(`telemetry/${reading.id}`);
    return reading;
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): void {
    this.telemetry.remove(id);
  }
}
