import cors from 'cors';
import express, { type Express } from 'express';
import { config } from './config';
import { errorHandler, notFound } from './middleware/errorHandler';
import { createApiRouter } from './routes';
import { AuthService } from './services/authService';
import { TaskService } from './services/taskService';
import { JsonStore } from './store/jsonStore';
import { JsonTaskRepository, JsonUserRepository } from './store/repositories';

/** Builds the app without listening on a port, so tests (supertest) can use it directly. */
export function createApp(): Express {
  // Composition root: the one place that chooses concrete implementations.
  const store = new JsonStore(config.dataDir);
  const taskRepo = new JsonTaskRepository(store);
  const userRepo = new JsonUserRepository(store);

  const app = express();
  app.disable('x-powered-by');

  // Allow all origins in dev: Ionic (localhost:8100), Capacitor (https://localhost) and Electron
  // all use different origins. Safe here because auth uses a Bearer header, not cookies.
  // In production, restrict this to a list of known origins.
  app.use(cors());
  app.use(express.json({ limit: '10mb' })); // base64 photos

  app.use((req, res, next) => {
    const started = performance.now();
    res.on('finish', () => {
      console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Math.round(performance.now() - started)} ms)`);
    });
    next();
  });

  // Public for simplicity. In production, use signed, expiring URLs (e.g. S3 pre-signed).
  app.use('/uploads', express.static(config.uploadsDir));

  app.use(
    '/api/v1',
    createApiRouter({
      auth: new AuthService(userRepo),
      tasks: new TaskService(taskRepo, userRepo, config.uploadsDir),
      users: userRepo,
    }),
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}