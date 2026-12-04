import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { getPrismaClient } from './lib/prisma.js';
import { seedDatabase } from './services/seedService.js';

export { createApp } from './app.js';

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  const env = loadEnv();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`Blood Bank API listening on port ${env.PORT} (${env.NODE_ENV})`);
    if (env.NODE_ENV !== 'production') {
      void seedDatabase(getPrismaClient()).catch((error: unknown) => {
        console.warn('Warning: could not auto-seed demo accounts on startup:', error);
      });
    }
  });
}
