import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import Database from 'better-sqlite3';

// One shared connection: every `:memory:` connection is its own empty database.
// better-sqlite3 is synchronous, so a slow query would block other requests. Fine at this size.
@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  readonly connection: Database.Database = new Database(':memory:');

  // Runs after the HTTP server has closed. onModuleDestroy would cut off requests still in progress.
  onApplicationShutdown(): void {
    this.connection.close();
  }
}
