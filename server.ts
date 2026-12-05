import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createBackendApp } from './backend/app.ts';
import { connectDatabase } from './backend/config/db.ts';
import { env } from './backend/config/env.ts';
import { initSocketServer } from './backend/sockets/socketHandler.ts';

async function bootstrap() {
  await connectDatabase();

  const app = createBackendApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  const distDir = path.resolve(process.cwd(), 'dist');

  if (!env.isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`[relay] Server listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
  });
}

bootstrap().catch((err) => {
  console.error('[relay] Fatal startup error:', err);
  process.exit(1);
});
