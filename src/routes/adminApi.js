import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import {
  generateSessionToken,
  hashPassword,
  hashToken,
  isValidHexColor,
  parseCookies,
  verifyPassword
} from '../security.js';

const COOKIE_NAME = 'athar_admin_session';
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const ALLOWED_STATUSES = new Set(['new', 'in_progress', 'done']);
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function createAdminRouter(db, uploadsDir, portfolioUploadsDir) {
  const router = express.Router();
  fs.mkdirSync(portfolioUploadsDir, { recursive: true });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 4 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME.has(file.mimetype)) return cb(new Error('INVALID_FILE_TYPE'));
      cb(null, true);
    }
  });

  function getClientIp(req) {
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  function getAdminFromSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[COOKIE_NAME];
    if (!rawToken) return null;
    const tokenHash = hashToken(rawToken);
    const nowIso = new Date().toISOString();
    const row = db
      .prepare(`
        SELECT admins.id, admins.username, sessions.expires_at
        FROM sessions
        JOIN admins ON admins.id = sessions.admin_id
        WHERE sessions.token_hash = ? AND sessions.expires_at > ?
      `)
      .get(tokenHash, nowIso);
    return row || null;
  }

  function requireAdmin(req, res, next) {
    const admin = getAdminFromSession(req);
    if (!admin) {
      return res.status(401).json({ error: 'غير مصرح. يرجى تسجيل الدخول كمدير.' });
    }
    req.admin = admin;
    next();
  }

  function setSessionCookie(req, res, token) {
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const maxAgeSec = 7 * 24 * 60 * 60;
    const parts = [
      `${COOKIE_NAME}=${encodeURIComponent(token)}`,
      'HttpOnly',
      'SameSite=Lax',
      'Path=/',
      `Max-Age=${maxAgeSec}`
    ];
    if (secure) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  }

  function isLocalSetupAllowed(req) {
    if (process.env.ALLOW_REMOTE_SETUP === 'true') return true;
    if (req.headers['x-forwarded-for']) return false;
    const addr = req.socket?.remoteAddress || '';
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  }

  // Auth status (checks whether initial setup is needed and whether current user is logged in)
  router.get('/auth/status', (req, res) => {
    const adminCount = db.prepare('SELECT COUNT(*) AS cnt FROM admins').get().cnt;
    const admin = getAdminFromSession(req);
    res.json({
      needsSetup: adminCount === 0 && isLocalSetupAllowed(req),
      setupLockedRemote: adminCount === 0 && !isLocalSetupAllowed(req),
      authenticated: Boolean(admin),
      username: admin ? admin.username : null
    });
  });

  // First-time setup (ONLY allowed when zero admins exist AND from localhost unless explicitly enabled)
  router.post('/auth/setup', (req, res) => {
    const adminCount = db.prepare('SELECT COUNT(*) AS cnt FROM admins').get().cnt;
    if (adminCount > 0) {
      return res.status(403).json({ error: 'تم إعداد حساب المدير مسبقاً.' });
    }
    if (!isLocalSetupAllowed(req)) {
      return res.status(403).json({
        error: 'الإعداد عبر الويب متاح محلياً فقط. أنشئ حساب المدير من الطرفية عبر: node scripts/create-admin.js'
      });
    }

    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      return res.status(400).json({ error: 'اسم المستخدم يجب أن يكون من 3 إلى 32 حرفاً (أحرف إنجليزية وأرقام).' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.' });
    }

    const now = new Date().toISOString();
    const pwHash = hashPassword(password);
    const info = db
      .prepare('INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)')
      .run(username, pwHash, now);

    const token = generateSessionToken();
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(hashToken(token), info.lastInsertRowid, expires, now);

    setSessionCookie(req, res, token);
    res.status(201).json({ ok: true, username });
  });

  // Admin Login with strict attempt limiting
  router.post('/auth/login', (req, res) => {
    const ip = getClientIp(req);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const attemptRow = db.prepare('SELECT * FROM login_attempts WHERE ip = ?').get(ip);
    if (attemptRow?.locked_until && new Date(attemptRow.locked_until).getTime() > nowMs) {
      const minsLeft = Math.ceil((new Date(attemptRow.locked_until).getTime() - nowMs) / 60000);
      return res.status(429).json({
        error: `تم تجاوز الحد المسموح لمحاولات الدخول. يرجى المحاولة بعد ${minsLeft} دقيقة.`
      });
    }

    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(username);

    if (!admin || !verifyPassword(password, admin.password_hash)) {
      const prevCount =
        attemptRow && (!attemptRow.locked_until || new Date(attemptRow.locked_until).getTime() <= nowMs)
          ? attemptRow.attempts
          : 0;
      const nextCount = prevCount + 1;
      const lockedUntil =
        nextCount >= MAX_LOGIN_ATTEMPTS
          ? new Date(nowMs + LOCK_MINUTES * 60 * 1000).toISOString()
          : null;

      db.prepare(`
        INSERT INTO login_attempts (ip, attempts, locked_until, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(ip) DO UPDATE SET
          attempts = excluded.attempts,
          locked_until = excluded.locked_until,
          updated_at = excluded.updated_at
      `).run(ip, nextCount, lockedUntil, nowIso);

      if (lockedUntil) {
        return res.status(429).json({
          error: `تم قفل تسجيل الدخول مؤقتاً لمدة ${LOCK_MINUTES} دقيقة بعد ${MAX_LOGIN_ATTEMPTS} محاولات فاشلة.`
        });
      }
      const remaining = MAX_LOGIN_ATTEMPTS - nextCount;
      return res.status(401).json({
        error: `بيانات الدخول غير صحيحة (المتبقي ${remaining} محاولة).`
      });
    }

    // Success -> clear attempts and create session
    db.prepare('DELETE FROM login_attempts WHERE ip = ?').run(ip);
    const token = generateSessionToken();
    const expires = new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare('INSERT INTO sessions (token_hash, admin_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(hashToken(token), admin.id, expires, nowIso);

    setSessionCookie(req, res, token);
    res.json({ ok: true, username: admin.username });
  });

  router.post('/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[COOKIE_NAME]) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(cookies[COOKIE_NAME]));
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // Everything below requires authenticated admin!
  router.use(requireAdmin);

  // Notifications for new/unseen orders
  router.get('/notifications', (_req, res) => {
    const unseenCount = db.prepare('SELECT COUNT(*) AS cnt FROM orders WHERE is_seen = 0').get().cnt;
    const recentUnseen = db
      .prepare('SELECT id, order_code, customer_name, package_name, created_at FROM orders WHERE is_seen = 0 ORDER BY id DESC LIMIT 10')
      .all();
    res.json({ unseenCount, recentUnseen });
  });

  router.post('/notifications/mark-seen', (_req, res) => {
    db.prepare('UPDATE orders SET is_seen = 1 WHERE is_seen = 0').run();
    res.json({ ok: true });
  });

  // Orders: view, search, filter, update, delete, download customer sample image
  router.get('/orders', (req, res) => {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const businessType = String(req.query.business_type || '').trim();

    const clauses = [];
    const params = [];
    if (status && ALLOWED_STATUSES.has(status)) {
      clauses.push('status = ?');
      params.push(status);
    }
    if (businessType) {
      clauses.push('business_type = ?');
      params.push(businessType);
    }
    if (q) {
      clauses.push('(order_code LIKE ? OR customer_name LIKE ? OR whatsapp LIKE ? OR details LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const orders = db
      .prepare(`SELECT * FROM orders ${whereSql} ORDER BY id DESC`)
      .all(...params);
    res.json({ orders });
  });

  router.patch('/orders/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'الطلب غير موجود.' });

    const nextStatus = req.body?.status ?? existing.status;
    if (!ALLOWED_STATUSES.has(nextStatus)) {
      return res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
    }
    const nextNote = req.body?.client_note !== undefined ? String(req.body.client_note).slice(0, 1000) : existing.client_note;
    const nextSeen = req.body?.is_seen !== undefined ? (req.body.is_seen ? 1 : 0) : 1;
    const now = new Date().toISOString();

    db.prepare('UPDATE orders SET status = ?, client_note = ?, is_seen = ?, updated_at = ? WHERE id = ?')
      .run(nextStatus, nextNote, nextSeen, now, id);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    res.json({ order: updated });
  });

  router.delete('/orders/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT sample_file_path FROM orders WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'الطلب غير موجود.' });

    if (existing.sample_file_path) {
      const target = path.join(uploadsDir, path.basename(existing.sample_file_path));
      if (fs.existsSync(target)) fs.unlinkSync(target);
    }
    db.prepare('DELETE FROM orders WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  router.get('/orders/:id/sample', (req, res) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT sample_file_path FROM orders WHERE id = ?').get(id);
    if (!row?.sample_file_path) return res.status(404).json({ error: 'لا يوجد ملف مرفق.' });
    const filePath = path.join(uploadsDir, path.basename(row.sample_file_path));
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'الملف غير موجود.' });
    res.sendFile(filePath);
  });

  // Packages CRUD
  router.get('/packages', (_req, res) => {
    const packages = db
      .prepare('SELECT * FROM packages ORDER BY sort_order ASC, id ASC')
      .all()
      .map((p) => ({ ...p, features: JSON.parse(p.features_json || '[]') }));
    res.json({ packages });
  });

  router.post('/packages', (req, res) => {
    const slug = String(req.body?.slug || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const price_label = String(req.body?.price_label || '').trim();
    const delivery_time = String(req.body?.delivery_time || '').trim();
    const features = Array.isArray(req.body?.features) ? req.body.features : [];
    const is_featured = req.body?.is_featured ? 1 : 0;
    const sort_order = Number(req.body?.sort_order) || 0;

    if (!slug || !name || !price_label || !delivery_time) {
      return res.status(400).json({ error: 'يرجى إكمال جميع حقول الباقة المطلوبة.' });
    }

    try {
      const info = db.prepare(`
        INSERT INTO packages (slug, name, description, price_label, delivery_time, features_json, is_featured, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(slug, name, description, price_label, delivery_time, JSON.stringify(features), is_featured, sort_order);
      res.status(201).json({ id: info.lastInsertRowid });
    } catch {
      res.status(400).json({ error: 'المعرّف (slug) مستخدم مسبقاً.' });
    }
  });

  router.put('/packages/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM packages WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'الباقة غير موجودة.' });

    const name = String(req.body?.name ?? existing.name).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const price_label = String(req.body?.price_label ?? existing.price_label).trim();
    const delivery_time = String(req.body?.delivery_time ?? existing.delivery_time).trim();
    const features = Array.isArray(req.body?.features)
      ? req.body.features
      : JSON.parse(existing.features_json || '[]');
    const is_featured = req.body?.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : existing.is_featured;
    const sort_order = req.body?.sort_order !== undefined ? Number(req.body.sort_order) : existing.sort_order;

    db.prepare(`
      UPDATE packages
      SET name = ?, description = ?, price_label = ?, delivery_time = ?, features_json = ?, is_featured = ?, sort_order = ?
      WHERE id = ?
    `).run(name, description, price_label, delivery_time, JSON.stringify(features), is_featured, sort_order, id);

    res.json({ ok: true });
  });

  router.delete('/packages/:id', (req, res) => {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM packages WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'الباقة غير موجودة.' });
    res.json({ ok: true });
  });

  // FAQs CRUD
  router.get('/faqs', (_req, res) => {
    res.json({ faqs: db.prepare('SELECT * FROM faqs ORDER BY sort_order ASC, id ASC').all() });
  });

  router.post('/faqs', (req, res) => {
    const question = String(req.body?.question || '').trim();
    const answer = String(req.body?.answer || '').trim();
    const sort_order = Number(req.body?.sort_order) || 0;
    if (!question || !answer) return res.status(400).json({ error: 'السؤال والإجابة مطلوبان.' });
    const info = db.prepare('INSERT INTO faqs (question, answer, sort_order) VALUES (?, ?, ?)').run(question, answer, sort_order);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  router.put('/faqs/:id', (req, res) => {
    const id = Number(req.params.id);
    const question = String(req.body?.question || '').trim();
    const answer = String(req.body?.answer || '').trim();
    const sort_order = Number(req.body?.sort_order) || 0;
    if (!question || !answer) return res.status(400).json({ error: 'السؤال والإجابة مطلوبان.' });
    const info = db.prepare('UPDATE faqs SET question = ?, answer = ?, sort_order = ? WHERE id = ?').run(question, answer, sort_order, id);
    if (info.changes === 0) return res.status(404).json({ error: 'السؤال غير موجود.' });
    res.json({ ok: true });
  });

  router.delete('/faqs/:id', (req, res) => {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM faqs WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'السؤال غير موجود.' });
    res.json({ ok: true });
  });

  // Portfolio image upload (converted to compressed WebP in public/uploads/)
  router.post('/portfolio/upload', (req, res) => {
    upload.single('image')(req, res, async (err) => {
      if (err || !req.file) {
        return res.status(400).json({ error: 'يرجى رفع صورة صالحة (PNG / JPG / WebP بحد أقصى 4 ميجابايت).' });
      }
      try {
        const webpBuf = await sharp(req.file.buffer)
          .resize({ width: 1000, height: 700, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 84 })
          .toBuffer();
        const filename = `portfolio-${crypto.randomUUID()}.webp`;
        fs.writeFileSync(path.join(portfolioUploadsDir, filename), webpBuf);
        res.status(201).json({ image_url: `/uploads/${filename}` });
      } catch {
        res.status(400).json({ error: 'تعذر معالجة الصورة.' });
      }
    });
  });

  // Portfolio CRUD
  router.get('/portfolio', (_req, res) => {
    res.json({ portfolio: db.prepare('SELECT * FROM portfolio_items ORDER BY sort_order ASC, id ASC').all() });
  });

  router.post('/portfolio', (req, res) => {
    const slug = String(req.body?.slug || `demo-${Date.now()}`).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
    const business_type = String(req.body?.business_type || 'other').trim();
    const category_label = String(req.body?.category_label || '').trim();
    const title = String(req.body?.title || '').trim();
    const badge = String(req.body?.badge || 'نموذج تجريبي (Demo)').trim();
    const description = String(req.body?.description || '').trim();
    const image_url = String(req.body?.image_url || '/images/demo-photographer.webp').trim();
    const primary_color = String(req.body?.primary_color || '#2F5D8A').trim();
    const accent_color = String(req.body?.accent_color || '#E9A15B').trim();
    const sort_order = Number(req.body?.sort_order) || 0;

    if (!title || !description || !isValidHexColor(primary_color) || !isValidHexColor(accent_color)) {
      return res.status(400).json({ error: 'يرجى إدخال عنوان ووصف وألوان صالحة.' });
    }

    try {
      const info = db.prepare(`
        INSERT INTO portfolio_items (slug, business_type, category_label, title, badge, description, image_url, primary_color, accent_color, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(slug, business_type, category_label, title, badge, description, image_url, primary_color, accent_color, sort_order);
      res.status(201).json({ id: info.lastInsertRowid });
    } catch {
      res.status(400).json({ error: 'المعرّف (slug) مستخدم مسبقاً.' });
    }
  });

  router.put('/portfolio/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM portfolio_items WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'العنصر غير موجود.' });

    const title = String(req.body?.title ?? existing.title).trim();
    const badge = String(req.body?.badge ?? existing.badge).trim();
    const category_label = String(req.body?.category_label ?? existing.category_label).trim();
    const business_type = String(req.body?.business_type ?? existing.business_type).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const image_url = String(req.body?.image_url ?? existing.image_url).trim();
    const primary_color = String(req.body?.primary_color ?? existing.primary_color).trim();
    const accent_color = String(req.body?.accent_color ?? existing.accent_color).trim();
    const sort_order = req.body?.sort_order !== undefined ? Number(req.body.sort_order) : existing.sort_order;

    if (!isValidHexColor(primary_color) || !isValidHexColor(accent_color)) {
      return res.status(400).json({ error: 'صيغة الألوان غير صالحة.' });
    }

    db.prepare(`
      UPDATE portfolio_items
      SET business_type = ?, category_label = ?, title = ?, badge = ?, description = ?, image_url = ?, primary_color = ?, accent_color = ?, sort_order = ?
      WHERE id = ?
    `).run(business_type, category_label, title, badge, description, image_url, primary_color, accent_color, sort_order, id);
    res.json({ ok: true });
  });

  router.delete('/portfolio/:id', (req, res) => {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM portfolio_items WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'العنصر غير موجود.' });
    res.json({ ok: true });
  });

  // Site settings & colors
  router.get('/settings', (_req, res) => {
    const rows = db.prepare('SELECT key, value FROM site_settings').all();
    const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const colorSets = db.prepare('SELECT * FROM business_color_sets').all();
    res.json({ settings, colorSets });
  });

  router.put('/settings', (req, res) => {
    const incoming = req.body?.settings || {};
    for (const colorKey of ['primary_color', 'secondary_color', 'accent_color']) {
      if (incoming[colorKey] && !isValidHexColor(incoming[colorKey])) {
        return res.status(400).json({ error: `قيمة اللون ${colorKey} غير صالحة.` });
      }
    }
    const upsert = db.prepare(`
      INSERT INTO site_settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);
    for (const [key, val] of Object.entries(incoming)) {
      if (typeof val === 'string' && key.length <= 64) {
        upsert.run(key, val.trim().slice(0, 2000));
      }
    }
    res.json({ ok: true });
  });

  router.put('/color-sets', (req, res) => {
    const sets = Array.isArray(req.body?.colorSets) ? req.body.colorSets : [];
    const updateStmt = db.prepare(`
      UPDATE business_color_sets
      SET label = ?, primary_color = ?, secondary_color = ?, accent_color = ?
      WHERE business_type = ?
    `);
    for (const s of sets) {
      if (!isValidHexColor(s.primary_color) || !isValidHexColor(s.secondary_color) || !isValidHexColor(s.accent_color)) {
        return res.status(400).json({ error: 'صيغة الألوان غير صالحة.' });
      }
      updateStmt.run(
        String(s.label || s.business_type).trim(),
        s.primary_color.toUpperCase(),
        s.secondary_color.toUpperCase(),
        s.accent_color.toUpperCase(),
        s.business_type
      );
    }
    res.json({ ok: true });
  });

  return router;
}
