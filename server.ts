import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { collectorService } from './src/server/collectorService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  collectorService.start();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Live merged workbook endpoint (base workbook + automated Source_Log collections)
  app.get('/api/sheet/sync', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(collectorService.getWorkbook());
  });

  // Delta endpoint merged silently by client when VITE_SHEET_SYNC_URL points to an external Apps Script URL
  app.get('/api/collector/latest', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(collectorService.getDeltaWorkbook());
  });

  // Secured external scheduler hook. Keep collection silent in the product UI.
  app.post('/api/cron/collect', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    const authorization = req.header('authorization') || '';
    const expected = secret ? `Bearer ${secret}` : '';

    if (!secret || authorization !== expected) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }

    try {
      const summary = await collectorService.runCycle();
      res.json(summary);
    } catch (error) {
      console.error('Cron collection failed:', error);
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Collection failed',
      });
    }
  });

  // Read-only collector diagnostics endpoint (for verification / operational checks)
  app.get('/api/collector/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(collectorService.getStatus());
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgapNet live dashboard server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
