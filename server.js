import compression from 'compression';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase } from './src/db.js';
import { createAdminRouter } from './src/routes/adminApi.js';
import { createPublicRouter } from './src/routes/publicApi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

export function createApp(options = {}) {
  const db = initDatabase(options.dbPath);
  const uploadsDir = options.uploadsDir || path.join(__dirname, 'data', 'uploads');
  const portfolioUploadsDir =
    options.portfolioUploadsDir || path.join(PUBLIC_DIR, 'uploads');

  const app = express();
  app.disable('x-powered-by');
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.static(PUBLIC_DIR, { extensions: ['html'], maxAge: '1h' }));
  app.use('/api/public', createPublicRouter(db, uploadsDir));
  app.use('/api/admin', createAdminRouter(db, uploadsDir, portfolioUploadsDir));

  app.get(['/', '/services', '/portfolio', '/order', '/track', '/faq', '/contact', '/admin'], (req, res) => {
    const name = req.path === '/' ? 'index' : req.path.slice(1);
    res.sendFile(path.join(PUBLIC_DIR, `${name}.html`));
  });

  return { app, db, uploadsDir, portfolioUploadsDir };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const PORT = Number(process.env.PORT) || 3000;
  const { app } = createApp();
  app.listen(PORT, () => {
    console.log(`Athar server running at http://localhost:${PORT}`);
  });
}
