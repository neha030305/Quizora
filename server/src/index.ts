import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { initDatabase } from './db.js';
import { topicsRouter } from './routes/topics.js';
import { questionsRouter } from './routes/questions.js';
import { soloRouter } from './routes/solo.js';
import { roomsRouter } from './routes/rooms.js';
import { historyRouter } from './routes/history.js';
import {
  accessRouter,
  isAccessRequired,
  requireAccessMiddleware,
} from './routes/access.js';
import { brandingRouter } from './routes/branding.js';
import { adminActivityRouter } from './routes/adminActivity.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { getAiStatus } from './services/questionService.js';
import { registerSocketHandlers } from './sockets.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 4000;
const rawOrigin = process.env.CLIENT_ORIGIN?.trim() || '';
const corsOrigin: boolean | string[] =
  rawOrigin === '*'
    ? true
    : (
        rawOrigin ||
        'https://localhost:5173,http://localhost:5173,https://127.0.0.1:5173,http://127.0.0.1:5173'
      )
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

async function bootstrap() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: corsOrigin,
      credentials: true,
    },
  });

  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  app.get('/api/system/status', (_req, res) => {
    res.json({
      ...getAiStatus(),
      adminPinRequired: Boolean(process.env.ADMIN_PIN?.trim()),
      accessRequired: isAccessRequired(),
    });
  });

  // Strictly verify Admin PIN server-side using constant-time comparison
  app.post('/api/system/verify-pin', (req, res) => {
    const expected = process.env.ADMIN_PIN?.trim();
    if (!expected) {
      res.json({ ok: true, required: false });
      return;
    }
    const provided = String(req.body?.pin ?? '').trim();
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!match) {
      res.status(401).json({ ok: false, error: 'Incorrect Admin PIN.' });
      return;
    }
    res.json({ ok: true, required: true });
  });

  const quizStartLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 30,
    message: 'Too many quiz starts. Please wait a minute.',
  });
  const generateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 10,
    message: 'Rate limit reached for question generation. Please wait a minute.',
  });
  const apiLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 180,
  });

  app.use('/api', apiLimiter);
  app.use('/api/branding', brandingRouter);
  app.use('/api/access', accessRouter);
  app.use('/api/activity', adminActivityRouter);
  app.use('/api/solo/start', quizStartLimiter);
  app.use('/api/questions/generate', generateLimiter);

  app.use('/api/topics', requireAccessMiddleware, topicsRouter);
  app.use('/api/questions', requireAccessMiddleware, questionsRouter);
  app.use('/api/solo', requireAccessMiddleware, soloRouter);
  app.use('/api/rooms', requireAccessMiddleware, roomsRouter);
  app.use('/api/history', requireAccessMiddleware, historyRouter);

  registerSocketHandlers(io);

  // Serve built frontend in production if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[CompWorld Server] Running at http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[CompWorld Server] Failed to start:', err);
  process.exit(1);
});
