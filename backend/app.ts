import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.ts';
import { apiRateLimiter } from './middleware/authMiddleware.ts';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.ts';
import authRoutes from './routes/authRoutes.ts';
import callRoutes from './routes/callRoutes.ts';
import chatRoutes from './routes/chatRoutes.ts';
import mediaRoutes from './routes/mediaRoutes.ts';
import messageRoutes from './routes/messageRoutes.ts';
import notificationRoutes from './routes/notificationRoutes.ts';
import userRoutes from './routes/userRoutes.ts';
import { UPLOADS_DIR } from './services/uploadService.ts';

export function createBackendApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (!env.corsOrigin || env.corsOrigin === '*') {
          return callback(null, origin);
        }
        const allowed = env.corsOrigin.split(',').map((s) => s.trim());
        if (allowed.includes(origin) || origin.includes('localhost')) {
          return callback(null, origin);
        }
        return callback(null, origin);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true, limit: '4mb' }));
  app.use(cookieParser());

  // Serve uploaded media safely with nosniff headers
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'relay-chat-api' });
  });

  // Rate-limited API routes
  app.use('/api', apiRateLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/chats', chatRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api/calls', callRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/media', mediaRoutes);

  // API 404 & global error handler (only for /api/*; SPA fallback handled by server.ts)
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
