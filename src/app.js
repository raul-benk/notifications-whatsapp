import express from 'express';
import { webhookRoutes } from './routes/webhookRoutes.js';

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ ok: true, service: 'noxcar-notifications' });
  });

  app.use('/webhook', webhookRoutes);

  app.use((err, _req, res, _next) => {
    const statusCode = Number(err?.statusCode) || 500;

    res.status(statusCode).json({
      ok: false,
      error: err?.message || 'Erro interno não tratado',
    });
  });

  return app;
}
