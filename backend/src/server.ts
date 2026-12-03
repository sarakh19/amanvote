import { getEnv } from './config/env.js';
import { disconnectPrisma } from './config/prisma.js';
import { createApp } from './app.js';

// Fail fast on invalid configuration; services reuse this same validated object.
const env = getEnv();
const app = createApp(env);

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.info(
    `[amanvote-backend] listening on 0.0.0.0:${env.PORT} (${env.NODE_ENV}, sms=${env.SMS_PROVIDER})`,
  );
});

function shutdown(signal: string): void {
  console.info(`[amanvote-backend] ${signal} received, shutting down`);
  server.close(() => {
    void disconnectPrisma().finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
