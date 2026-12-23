import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { TelemetryModule } from './telemetry/telemetry.module';

@Module({
  imports: [ConfigModule, DatabaseModule, TelemetryModule, HealthModule],
})
export class AppModule {}
