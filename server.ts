import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createCorePlatform } from './core/src/index.ts';
import { createWorldModuleRouter } from './modules/villa-world/backend/world-router.ts';

dotenv.config();

async function bootstrapServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const core = createCorePlatform();
  const worldModule = createWorldModuleRouter(core);

  // Mount versioned Core Platform v1 & Villa World v1 APIs
  app.use('/api/v1/core', core.router);
  app.use('/api/v1/world', worldModule.router);

  const isProduction = process.env['NODE_ENV'] === 'production';

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env['DISABLE_HMR'] !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    core.audit.logStructured({
      module: 'core',
      action: 'server_started',
      severity: 'info',
      port,
      environment: core.config.getPublicBrandConfig().environment,
      brandName: core.config.getPublicBrandConfig().brandName,
    });
  });
}

bootstrapServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
