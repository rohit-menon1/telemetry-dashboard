import { Injectable } from '@nestjs/common';
import {
  STATUSES,
  type ListQuery,
  type SortField,
  type TelemetryReading,
  type TelemetryStatus,
} from '@telemetry/shared';
import { DatabaseService } from '../database/database.service';

// seq breaks ties when sorting, so rows with equal values don't move between pages.
// NOCASE makes `iss` match `ISS`, both in filters and in the unique key.
// ts is fixed-width UTC text, so sorting it as text sorts it by time.
// (status, ts) returns a status filter already in time order. On status alone, SQLite sorts every match.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS telemetry (
    seq          INTEGER PRIMARY KEY AUTOINCREMENT,
    id           TEXT    NOT NULL UNIQUE,
    satellite_id TEXT    NOT NULL COLLATE NOCASE CHECK (length(satellite_id) BETWEEN 1 AND 64),
    ts           TEXT    NOT NULL CHECK (length(ts) = 24),
    altitude     REAL    NOT NULL CHECK (altitude > 0),
    velocity     REAL    NOT NULL CHECK (velocity > 0),
    status       TEXT    NOT NULL CHECK (status IN (${STATUSES.map((s) => `'${s}'`).join(', ')})),
    UNIQUE (satellite_id, ts)
  );
  CREATE INDEX IF NOT EXISTS idx_telemetry_ts ON telemetry (ts);
  CREATE INDEX IF NOT EXISTS idx_telemetry_status_ts ON telemetry (status, ts);
`;

// Whitelist: ORDER BY can't be parameterized.
const SORT_COLUMNS: Record<SortField, string> = {
  timestamp: 'ts',
  altitude: 'altitude',
  velocity: 'velocity',
};

interface Row {
  id: string;
  satellite_id: string;
  ts: string;
  altitude: number;
  velocity: number;
  status: TelemetryStatus;
}

const toReading = (r: Row): TelemetryReading => ({
  id: r.id,
  satelliteId: r.satellite_id,
  timestamp: r.ts,
  altitude: r.altitude,
  velocity: r.velocity,
  status: r.status,
});

export class DuplicateReadingError extends Error {}

@Injectable()
export class TelemetryRepository {
  private readonly db;
  private readonly insertStmt;
  private readonly findByIdStmt;
  private readonly deleteStmt;

  constructor(database: DatabaseService) {
    this.db = database.connection;
    this.db.exec(SCHEMA);
    this.insertStmt = this.db.prepare(
      `INSERT INTO telemetry (id, satellite_id, ts, altitude, velocity, status)
       VALUES (@id, @satelliteId, @timestamp, @altitude, @velocity, @status)`,
    );
    this.findByIdStmt = this.db.prepare<[string], Row>('SELECT * FROM telemetry WHERE id = ?');
    this.deleteStmt = this.db.prepare<[string]>('DELETE FROM telemetry WHERE id = ?');
  }

  insert(reading: TelemetryReading): void {
    try {
      this.insertStmt.run(reading);
    } catch (err) {
      if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new DuplicateReadingError();
      }
      throw err;
    }
  }

  findById(id: string): TelemetryReading | undefined {
    const row = this.findByIdStmt.get(id);
    return row && toReading(row);
  }

  delete(id: string): boolean {
    return this.deleteStmt.run(id).changes > 0;
  }

  list(query: ListQuery): { rows: TelemetryReading[]; total: number } {
    const where: string[] = [];
    const params: Record<string, string | number> = {};
    if (query.satelliteId) {
      where.push('satellite_id = @satelliteId');
      params.satelliteId = query.satelliteId;
    }
    if (query.status) {
      where.push('status = @status');
      params.status = query.status;
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const column = SORT_COLUMNS[query.sortBy];
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';

    const rows = this.db
      .prepare<Record<string, string | number>, Row>(
        `SELECT * FROM telemetry ${whereSql}
         ORDER BY ${column} ${direction}, seq ${direction}
         LIMIT @limit OFFSET @offset`,
      )
      .all({ ...params, limit: query.limit, offset: (query.page - 1) * query.limit });

    const { total } = this.db
      .prepare<Record<string, string | number>, { total: number }>(
        `SELECT COUNT(*) AS total FROM telemetry ${whereSql}`,
      )
      .get(params)!;

    return { rows: rows.map(toReading), total };
  }
}
