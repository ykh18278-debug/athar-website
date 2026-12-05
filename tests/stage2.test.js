import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { createApp } from '../server.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'athar-stage2-'));
const dbPath = path.join(tmpDir, 'test.db');
const uploadsDir = path.join(tmpDir, 'uploads');

async function startServer() {
  const { app, db } = createApp({ dbPath, uploadsDir });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  return { server, db, baseUrl: `http://127.0.0.1:${port}` };
}

test('Stage 2: SQLite seed, order validation, upload, unguessable code, tracking & persistence', async () => {
  let ctx = await startServer();
  let createdOrderCode = '';

  try {
    // 1. Seed data
    const siteRes = await fetch(`${ctx.baseUrl}/api/public/site`);
    assert.equal(siteRes.status, 200);
    const site = await siteRes.json();
    assert.equal(site.packages.length, 3);
    assert.equal(site.portfolio.length, 3);
    assert.equal(site.colorSets.length, 4);
    assert.equal(site.faqs.length, 5);

    // 2. Reject invalid order
    const badFd = new FormData();
    badFd.append('customer_name', 'أ');
    badFd.append('whatsapp', '123');
    badFd.append('business_type', 'photographer');
    badFd.append('package_slug', 'basic');
    badFd.append('details', 'قصير');
    const badRes = await fetch(`${ctx.baseUrl}/api/public/orders`, { method: 'POST', body: badFd });
    assert.equal(badRes.status, 400);

    // 3. Reject disguised non-image file
    const fakeFd = new FormData();
    fakeFd.append('customer_name', 'محمد علي');
    fakeFd.append('whatsapp', '01012345678');
    fakeFd.append('business_type', 'photographer');
    fakeFd.append('package_slug', 'standard');
    fakeFd.append('details', 'أريد موقع بورتفوليو احترافي لتصوير حفلات الزفاف.');
    fakeFd.append('primary_color', '#2B2D42');
    fakeFd.append('secondary_color', '#4FA39A');
    fakeFd.append('accent_color', '#D4A373');
    fakeFd.append('sample_file', new Blob(['not an image'], { type: 'image/png' }), 'fake.png');
    const fakeRes = await fetch(`${ctx.baseUrl}/api/public/orders`, { method: 'POST', body: fakeFd });
    assert.equal(fakeRes.status, 400);

    // 4. Create valid order with real PNG
    const validPng = await sharp({
      create: { width: 40, height: 40, channels: 3, background: { r: 43, g: 45, b: 66 } }
    }).png().toBuffer();

    const goodFd = new FormData();
    goodFd.append('customer_name', 'سارة إبراهيم');
    goodFd.append('whatsapp', '01098765432');
    goodFd.append('business_type', 'photographer');
    goodFd.append('package_slug', 'standard');
    goodFd.append('details', 'أحتاج موقع بورتفوليو مع معرض صور وألوان مخصصة هادئة.');
    goodFd.append('primary_color', '#2B2D42');
    goodFd.append('secondary_color', '#4FA39A');
    goodFd.append('accent_color', '#D4A373');
    goodFd.append('sample_file', new Blob([validPng], { type: 'image/png' }), 'logo.png');

    const goodRes = await fetch(`${ctx.baseUrl}/api/public/orders`, { method: 'POST', body: goodFd });
    assert.equal(goodRes.status, 201);
    const created = await goodRes.json();
    assert.match(created.order_code, /^ATH-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{2}$/);
    assert.equal(created.status, 'new');
    createdOrderCode = created.order_code;

    // Verify stored WebP file exists in private uploadsDir
    const uploadedFiles = fs.readdirSync(uploadsDir);
    assert.equal(uploadedFiles.length, 1);
    assert.ok(uploadedFiles[0].endsWith('.webp'));

    // 5. Tracking with wrong WhatsApp must fail
    const wrongTrack = await fetch(`${ctx.baseUrl}/api/public/orders/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_code: createdOrderCode, whatsapp: '01000000000' })
    });
    assert.equal(wrongTrack.status, 404);
  } finally {
    ctx.server.close();
    ctx.db.close();
  }

  // 6. Restart server on same SQLite DB and verify persistence
  ctx = await startServer();
  try {
    const trackRes = await fetch(`${ctx.baseUrl}/api/public/orders/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_code: createdOrderCode, whatsapp: '010 9876 5432' })
    });
    assert.equal(trackRes.status, 200);
    const tracked = await trackRes.json();
    assert.equal(tracked.order_code, createdOrderCode);
    assert.equal(tracked.status, 'new');
    assert.equal(tracked.primary_color, '#2B2D42');
    assert.equal(tracked.accent_color, '#D4A373');
  } finally {
    ctx.server.close();
    ctx.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
