import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './security.js';

export function initDatabase(dbPathInput) {
  const dbPath = dbPathInput || process.env.DB_PATH || path.resolve('data/athar.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS business_color_sets (
      business_type TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      secondary_color TEXT NOT NULL,
      accent_color TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price_label TEXT NOT NULL,
      delivery_time TEXT NOT NULL,
      features_json TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS portfolio_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      business_type TEXT NOT NULL,
      category_label TEXT NOT NULL,
      title TEXT NOT NULL,
      badge TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS faqs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT UNIQUE NOT NULL,
      customer_name TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      whatsapp_norm TEXT NOT NULL,
      business_type TEXT NOT NULL,
      package_slug TEXT NOT NULL,
      package_name TEXT NOT NULL,
      details TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      secondary_color TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      sample_file_path TEXT,
      sample_file_name TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      client_note TEXT NOT NULL DEFAULT '',
      is_seen INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      ip TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      updated_at TEXT NOT NULL
    );
  `);

  seedInitialData(db);
  bootstrapAdminFromEnv(db);
  return db;
}

function bootstrapAdminFromEnv(db) {
  const adminCount = db.prepare('SELECT COUNT(*) AS cnt FROM admins').get().cnt;
  if (adminCount > 0) return;

  const username = String(process.env.ADMIN_USERNAME || '').trim();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username) || password.length < 8) return;

  const now = new Date().toISOString();
  db.prepare('INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)')
    .run(username, hashPassword(password), now);
}

function seedInitialData(db) {
  const defaultSettings = {
    slogan: 'أثر.. خلّي ليك مكان يتشاف',
    hero_title: 'نصمّم لك موقعاً إلكترونياً يعبّر عن',
    hero_subtitle:
      'في "أثر" نحوّل فكرتك أو نشاطك إلى موقع سريع، مريح للعين، ومتوافق مع الجوال والكمبيوتر — من صفحات البورتفوليو ومنصات المدرسين إلى المتاجر الإلكترونية المتكاملة.',
    about_title: 'من الفكرة إلى موقع جاهز لاستقبال عملائك',
    about_desc:
      'بدل التعقيد والتشتت، نمنحك تجربة طلب واضحة: تختار الباقة، تعاين ألوان موقعك مباشرة، وترسل تفاصيلك لتحصل على رقم طلب لمتابعة كل خطوة.',
    cta_title: 'اطلب موقعك اليوم وخلّي لك مكان يتشاف',
    cta_subtitle: 'جرّب اختيار ألوان نشاطك وشاهد المعاينة الفورية، ثم أرسل طلبك واحصل على رقم تتبع خاص بك.',
    primary_color: '#2F5D8A',
    secondary_color: '#4FA39A',
    accent_color: '#E9A15B',
    contact_whatsapp: '+20 100 000 0000 (رقم تجريبي)',
    contact_phone: '+20 100 000 0000 (رقم تجريبي)',
    contact_email: 'hello@athar-demo.example'
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO site_settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  const colorCount = db.prepare('SELECT COUNT(*) AS cnt FROM business_color_sets').get().cnt;
  if (colorCount === 0) {
    const insColor = db.prepare(
      'INSERT INTO business_color_sets (business_type, label, primary_color, secondary_color, accent_color) VALUES (?, ?, ?, ?, ?)'
    );
    insColor.run('photographer', 'مصور / مصمم / مستقل', '#2B2D42', '#4FA39A', '#D4A373');
    insColor.run('teacher', 'مدرس / مركز دروس', '#2F5D8A', '#4FA39A', '#E9A15B');
    insColor.run('store', 'متجر إلكتروني', '#2F6F62', '#4FA39A', '#F2A65A');
    insColor.run('other', 'نشاط تجاري / مشروع آخر', '#2F5D8A', '#4FA39A', '#E9A15B');
  }

  const pkgCount = db.prepare('SELECT COUNT(*) AS cnt FROM packages').get().cnt;
  if (pkgCount === 0) {
    const insPkg = db.prepare(
      'INSERT INTO packages (slug, name, description, price_label, delivery_time, features_json, is_featured, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insPkg.run(
      'basic',
      'الباقة الأساسية (Basic)',
      'صفحة واحدة متجاوبة تعرّف بنشاطك مع زر تواصل مباشر عبر واتساب.',
      'يبدأ من 2,500 ج.م (سعر تجريبي)',
      '3 – 4 أيام',
      JSON.stringify([
        'تصميم صفحة واحدة عصرية (RTL)',
        'زر واتساب عائم ومباشر',
        'ألوان مخصصة حسب نشاطك',
        'متوافق مع الموبايل والتابلت'
      ]),
      0,
      1
    );
    insPkg.run(
      'standard',
      'الباقة القياسية (Standard)',
      'موقع متعدد الصفحات مع معرض صور احترافي ونموذج تواصل.',
      'يبدأ من 4,500 ج.م (سعر تجريبي)',
      '5 – 7 أيام',
      JSON.stringify([
        'حتى 5 صفحات متكاملة',
        'معرض صور وأعمال تفاعلي',
        'جداول وحجز أو عرض خدمات للمدرسين والمصورين',
        'تحسين سرعة الصور (WebP)'
      ]),
      1,
      2
    );
    insPkg.run(
      'store',
      'باقة المتجر الإلكتروني (Online Store)',
      'متجر متكامل بالمنتجات وسلة التسوق ولوحة تحكم لإدارة طلباتك.',
      'يبدأ من 7,500 ج.م (سعر تجريبي)',
      '7 – 10 أيام',
      JSON.stringify([
        'كتالوج منتجات وتصنيفات مرنة',
        'سلة تسوق وخطوات إتمام الطلب',
        'لوحة تحكم لإضافة المنتجات ومتابعة الطلبات',
        'دعم كامل للغة العربية والألوان المخصصة'
      ]),
      0,
      3
    );
  }

  const portCount = db.prepare('SELECT COUNT(*) AS cnt FROM portfolio_items').get().cnt;
  if (portCount === 0) {
    const insPort = db.prepare(
      'INSERT INTO portfolio_items (slug, business_type, category_label, title, badge, description, image_url, primary_color, accent_color, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insPort.run(
      'photographer-demo',
      'photographer',
      'بورتفوليو مصورين',
      'استوديو عدسة — نموذج تجريبي (Demo)',
      'نموذج تجريبي (Demo)',
      'موقع بورتفوليو أنيق لمصور فوتوغرافي بألوان #2B2D42 و #D4A373 لعرض جلسات التصوير وحجز المواعيد.',
      '/images/demo-photographer.webp',
      '#2B2D42',
      '#D4A373',
      1
    );
    insPort.run(
      'teacher-demo',
      'teacher',
      'مدرسون ومراكز دروس',
      'أكاديمية النخبة — نموذج تجريبي (Demo)',
      'نموذج تجريبي (Demo)',
      'منصة لمدرس ومركز دروس تشمل جدول الحصص الأسبوعي، حجز المقاعد، وتحميل المذكرات الدراسية.',
      '/images/demo-teacher.webp',
      '#2F5D8A',
      '#E9A15B',
      2
    );
    insPort.run(
      'store-demo',
      'store',
      'متجر إلكتروني',
      'متجر نسمة — نموذج تجريبي (Demo)',
      'نموذج تجريبي (Demo)',
      'متجر إلكتروني للمنتجات اليدوية مع عرض المنتجات، سلة تسوق تفاعلية، ولوحة تحكم.',
      '/images/demo-store.webp',
      '#2F6F62',
      '#F2A65A',
      3
    );
  }

  const faqCount = db.prepare('SELECT COUNT(*) AS cnt FROM faqs').get().cnt;
  if (faqCount === 0) {
    const insFaq = db.prepare('INSERT INTO faqs (question, answer, sort_order) VALUES (?, ?, ?)');
    insFaq.run(
      'كم تستغرق مدة تسليم الموقع؟',
      'تتراوح المدة التقديرية من 3 إلى 4 أيام للباقة الأساسية، ومن 5 إلى 7 أيام للباقة القياسية، ومن 7 إلى 10 أيام للمتاجر الإلكترونية (مدة استرشادية حسب جاهزية المحتوى).',
      1
    );
    insFaq.run(
      'ما هي الأسعار وكيف يتم التأكيد؟',
      'تبدأ الأسعار من الباقات الموضحة في صفحة الخدمات (أسعار تجريبية قابلة للتعديل)، وبعد مراجعة تفاصيل طلبك نرسل لك العرض النهائي عبر واتساب قبل بدء التنفيذ.',
      2
    );
    insFaq.run(
      'هل يشمل الطلب اسم النطاق (الدومين)؟',
      'نساعدك في حجز اسم النطاق (Domain) المناسب لاسم مشروعك ويُسجل ببياناتك لضمان ملكيتك الكاملة له (رسوم الدومين السنوية تحدد حسب الامتداد المختار).',
      3
    );
    insFaq.run(
      'كيف يتم توفير الاستضافة (Hosting)؟',
      'نرشّح لك الاستضافة الأنسب لحجم موقعك وميزانيتك ونقوم برفع الموقع وإعداده بالكامل، سواء استضافة سحابية اقتصادية أو خادم مستقل للمتاجر.',
      4
    );
    insFaq.run(
      'هل تتوفر تعديلات بعد استلام التصميم؟',
      'نعم، تشمل كل باقة من 2 إلى 3 جولات تعديلات مجانية على الألوان والنصوص والتنسيق أثناء التنفيذ لضمان مطابقة الموقع لتوقعاتك.',
      5
    );
  }
}
