import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

export { createApp } from './app.js';

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  const env = loadEnv();
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`Blood Bank API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });
}
