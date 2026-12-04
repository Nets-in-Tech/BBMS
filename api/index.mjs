import { createApp } from '../server/dist/app.js';

let cachedApp = null;

function getApp() {
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return cachedApp;
}

/**
 * Vercel Serverless Function entrypoint forwarding /api/* requests to Express.
 */
export default function handler(req, res) {
  return getApp()(req, res);
}
