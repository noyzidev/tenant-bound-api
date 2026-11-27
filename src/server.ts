import 'dotenv/config';
import { loadConfig } from './config.js';
import { buildApp } from './app.js';
import { createLogger } from './logger.js';
import { migrate } from './db/migrate.js';
import { createMemoryStore } from './store/memory.js';
import { createPostgresStore } from './store/postgres.js';
import type { AppStore } from './store/types.js';

async function main() {
  const config = loadConfig();
  const logger = createLogger(config.logLevel);

  let store: AppStore;
  if (config.databaseUrl) {
    await migrate(config.databaseUrl);
    store = createPostgresStore(config.databaseUrl);
    logger.info('using postgres store');
  } else {
    store = createMemoryStore();
    logger.warn('DATABASE_URL is not set; using the in-memory store. Data will not persist.');
  }

  const app = await buildApp({ config, store, logger });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'shutting down');
    try {
      await app.close();
      await store.close();
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({ host: config.host, port: config.port });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
