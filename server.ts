import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createCorePlatform } from './core/src/index.ts';
import { LocalFileStorage } from './core/src/storage/local-file-storage.ts';
import { createWorldModuleRouter } from './modules/villa-world/backend/world-router.ts';
import { createSeasonModuleRouter } from './modules/seasons/backend/season-router.ts';
import { getServerFeatureFlags } from './shared/config/platform-features.ts';

dotenv.config();

async function bootstrapServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const flags = getServerFeatureFlags();
  const core = createCorePlatform({
    ...(flags.firebaseEnabled ? {} : { storage: new LocalFileStorage() }),
    firebaseEnabled: flags.firebaseEnabled,
    authEnabled: flags.authEnabled,
  });
  const worldModule = createWorldModuleRouter(core);
  const seasonModule = createSeasonModuleRouter(core);

  // Mount versioned Core Platform v1, Villa World v1 & Seasons v1 APIs
  app.use('/api/v1/core', core.router);
  app.use('/api/v1/world', worldModule.router);
  app.use('/api/v1/seasons', seasonModule.router);

  const isProduction = process.env['NODE_ENV'] === 'production';

  if (!isProduction) {
    const hmrEnabled =
      process.env['ENABLE_HMR'] === 'true' && process.env['DISABLE_HMR'] !== 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrEnabled,
        ws: hmrEnabled ? undefined : false,
      },
      appType: 'spa',
    });

    if (!hmrEnabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) {
            next();
            return;
          }
          const patchedCode = transformed.code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled in preview runtime */',
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.status(200).send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
    }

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
