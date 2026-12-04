import express from 'express';

/**
 * Minimal Express application shell for Phase 1 scaffolding.
 * Middleware, auth, and domain routes are attached in Phase 2+.
 */
export function createApp(): express.Express {
  const app = express();
  app.use(express.json());
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });
  return app;
}
