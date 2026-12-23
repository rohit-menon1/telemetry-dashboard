import { Module } from '@nestjs/common';
import { TelemetryController } from './telemetry.controller';
import { TelemetryRepository } from './telemetry.repository';
import { TelemetrySeed } from './telemetry.seed';
import { TelemetryService } from './telemetry.service';

@Module({
  controllers: [TelemetryController],
  providers: [TelemetryService, TelemetryRepository, TelemetrySeed],
})
export class TelemetryModule {}
