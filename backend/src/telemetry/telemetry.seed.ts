import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { TelemetryStatus } from '@telemetry/shared';
import { APP_CONFIG, type AppConfig } from '../config/app.config';
import { TelemetryRepository } from './telemetry.repository';

const SATELLITES: Array<[string, number, number]> = [
  ['ISS', 418, 7.66],
  ['HUBBLE', 535, 7.59],
  ['NOAA-20', 825, 7.44],
  ['STARLINK-1007', 550, 7.59],
  ['SENTINEL-2A', 786, 7.46],
  ['GOES-16', 35786, 3.07],
];

@Injectable()
export class TelemetrySeed implements OnApplicationBootstrap {
  private readonly logger = new Logger(TelemetrySeed.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly repository: TelemetryRepository,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.seed) return;
    const now = Math.floor(Date.now() / 1000) * 1000;
    for (let i = 0; i < 30; i++) {
      const [satelliteId, altitude, velocity] = SATELLITES[i % SATELLITES.length];
      const status: TelemetryStatus = i % 11 === 3 ? 'critical' : i % 7 === 2 ? 'warning' : 'healthy';
      this.repository.insert({
        id: randomUUID(),
        satelliteId,
        timestamp: new Date(now - i * 7 * 60_000).toISOString(),
        altitude: Math.round((altitude + ((i * 37) % 10) / 10) * 10) / 10,
        velocity,
        status,
      });
    }
    this.logger.log('Loaded 30 sample readings');
  }
}
