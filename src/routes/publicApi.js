import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import {
  generateOrderCode,
  isValidHexColor,
  isValidWhatsapp,
  normalizeWhatsapp
} from '../security.js';

const ALLOWED_BUSINESS_TYPES = new Set(['photographer', 'teacher', 'store', 'other']);
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export function createPublicRouter(db, uploadsDir) {
  const router = express.Router();
  fs.mkdirSync(uploadsDir, { recursive: true });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME.has(file.mimetype)) {
        return cb(new Error('INVALID_FILE_TYPE'));
      }
      cb(null, true);
    }
  });

  // Public site configuration + dynamic content
  router.get('/site', (_req, res) => {
    const settingRows = db.prepare('SELECT key, value FROM site_settings').all();
    const settings = Object.fromEntries(settingRows.map((r) => [r.key, r.value]));

    const colorSets = db.prepare('SELECT * FROM business_color_sets').all();
    const packages = db
      .prepare('SELECT * FROM packages ORDER BY sort_order ASC, id ASC')
      .all()
      .map((p) => ({
        ...p,
        features: (() => {
          try {
            return JSON.parse(p.features_json);
          } catch {
            return [];
          }
        })()
      }));

    const portfolio = db.prepare('SELECT * FROM portfolio_items ORDER BY sort_order ASC, id ASC').all();
    const faqs = db.prepare('SELECT * FROM faqs ORDER BY sort_order ASC, id ASC').all();

    res.json({ settings, colorSets, packages, portfolio, faqs });
  });

  // Create new order with validation + optional image upload
  router.post('/orders', (req, res) => {
    upload.single('sample_file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        if (uploadErr.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ error: 'حجم الصورة يتجاوز الحد المسموح (3 ميجابايت).' });
        }
        if (uploadErr.message === 'INVALID_FILE_TYPE') {
          return res.status(400).json({ error: 'نوع الملف غير مدعوم. يُسمح فقط بصور PNG أو JPG أو WebP.' });
        }
        return res.status(400).json({ error: 'تعذر معالجة الملف المرفق.' });
      }

      const customer_name = String(req.body.customer_name || '').trim();
      const whatsapp = String(req.body.whatsapp || '').trim();
      const business_type = String(req.body.business_type || '').trim();
      const package_slug = String(req.body.package_slug || '').trim();
      const details = String(req.body.details || '').trim();
      const primary_color = String(req.body.primary_color || '#2F5D8A').trim();
      const secondary_color = String(req.body.secondary_color || '#4FA39A').trim();
      const accent_color = String(req.body.accent_color || '#E9A15B').trim();

      if (customer_name.length < 3 || customer_name.length > 80) {
        return res.status(400).json({ error: 'يرجى إدخال اسم صحيح (من 3 إلى 80 حرفاً).' });
      }
      if (!isValidWhatsapp(whatsapp)) {
        return res.status(400).json({ error: 'يرجى إدخال رقم واتساب صحيح (8 إلى 15 رقماً).' });
      }
      if (!ALLOWED_BUSINESS_TYPES.has(business_type)) {
        return res.status(400).json({ error: 'نوع النشاط المختار غير صالح.' });
      }
      if (details.length < 15 || details.length > 2000) {
        return res.status(400).json({ error: 'يرجى كتابة تفاصيل المشروع (15 حرفاً على الأقل).' });
      }
      if (!isValidHexColor(primary_color) || !isValidHexColor(secondary_color) || !isValidHexColor(accent_color)) {
        return res.status(400).json({ error: 'صيغة الألوان المختارة غير صالحة.' });
      }

      const pkg = db
        .prepare('SELECT slug, name FROM packages WHERE slug = ? OR CAST(id AS TEXT) = ?')
        .get(package_slug, package_slug);
      if (!pkg) {
        return res.status(400).json({ error: 'الباقة المختارة غير موجودة.' });
      }

      let sampleFilePath = null;
      let sampleFileName = null;
      if (req.file) {
        try {
          // Verify actual raster image content with sharp and re-encode safely as WebP
          const webpBuffer = await sharp(req.file.buffer)
            .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 82 })
            .toBuffer();
          const savedName = `${crypto.randomUUID()}.webp`;
          fs.writeFileSync(path.join(uploadsDir, savedName), webpBuffer);
          sampleFilePath = savedName;
          sampleFileName = path.basename(req.file.originalname).slice(0, 120);
        } catch {
          return res.status(400).json({ error: 'الملف المرفق ليس صورة صالحة.' });
        }
      }

      let orderCode = generateOrderCode();
      while (db.prepare('SELECT 1 FROM orders WHERE order_code = ?').get(orderCode)) {
        orderCode = generateOrderCode();
      }

      const now = new Date().toISOString();
      const whatsappNorm = normalizeWhatsapp(whatsapp);

      db.prepare(`
        INSERT INTO orders (
          order_code, customer_name, whatsapp, whatsapp_norm,
          business_type, package_slug, package_name, details,
          primary_color, secondary_color, accent_color,
          sample_file_path, sample_file_name, status, client_note, is_seen,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', '', 0, ?, ?)
      `).run(
        orderCode,
        customer_name,
        whatsapp,
        whatsappNorm,
        business_type,
        pkg.slug,
        pkg.name,
        details,
        primary_color.toUpperCase(),
        secondary_color.toUpperCase(),
        accent_color.toUpperCase(),
        sampleFilePath,
        sampleFileName,
        now,
        now
      );

      return res.status(201).json({
        order_code: orderCode,
        status: 'new',
        created_at: now
      });
    });
  });

  // Track order by BOTH unique order_code AND matching WhatsApp number
  router.post('/orders/track', (req, res) => {
    const order_code = String(req.body?.order_code || '').trim().toUpperCase();
    const whatsapp = String(req.body?.whatsapp || '').trim();
    const whatsappNorm = normalizeWhatsapp(whatsapp);

    if (!order_code || !isValidWhatsapp(whatsappNorm)) {
      return res.status(400).json({ error: 'يرجى إدخال رقم الطلب ورقم الواتساب بشكل صحيح.' });
    }

    const order = db
      .prepare(`
        SELECT order_code, customer_name, business_type, package_slug, package_name,
               primary_color, secondary_color, accent_color, status, client_note,
               created_at, updated_at
        FROM orders
        WHERE order_code = ? AND whatsapp_norm = ?
      `)
      .get(order_code, whatsappNorm);

    if (!order) {
      return res.status(404).json({ error: 'لم يتم العثور على طلب مطابق لرقم الطلب ورقم الواتساب المدخلين.' });
    }

    return res.json(order);
  });

  return router;
}
