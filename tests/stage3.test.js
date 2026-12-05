import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { createApp } from '../server.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'athar-stage3-'));
const dbPath = path.join(tmpDir, 'test.db');
const uploadsDir = path.join(tmpDir, 'uploads');
const portfolioUploadsDir = path.join(tmpDir, 'portfolio-uploads');

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

test('Stage 3: Admin security, brute-force lockout, notifications, orders & full CRUD', async () => {
  const { app, db } = createApp({ dbPath, uploadsDir, portfolioUploadsDir });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Unauthenticated access must fail with 401
    for (const ep of ['/api/admin/orders', '/api/admin/packages', '/api/admin/settings', '/api/admin/notifications']) {
      const r = await fetch(`${baseUrl}${ep}`);
      assert.equal(r.status, 401, `Expected 401 for ${ep}`);
    }

    // 2. First-time setup (no hardcoded credentials, remote proxy setup blocked)
    const remoteSetup = await fetch(`${baseUrl}/api/admin/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.10' },
      body: JSON.stringify({ username: 'attacker', password: 'Password123' })
    });
    assert.equal(remoteSetup.status, 403);

    const status1 = await (await fetch(`${baseUrl}/api/admin/auth/status`)).json();
    assert.equal(status1.needsSetup, true);
    assert.equal(status1.authenticated, false);

    const setupRes = await fetch(`${baseUrl}/api/admin/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner_admin', password: 'StrongPass!2026' })
    });
    assert.equal(setupRes.status, 201);
    let cookie = extractCookie(setupRes);
    assert.ok(cookie.startsWith('athar_admin_session='));

    // Second setup attempt must be blocked (403)
    const setupAgain = await fetch(`${baseUrl}/api/admin/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'attacker', password: 'Password123' })
    });
    assert.equal(setupAgain.status, 403);

    // Password in DB must be scrypt-hashed, not plaintext
    const adminRow = db.prepare('SELECT password_hash FROM admins WHERE username = ?').get('owner_admin');
    assert.ok(adminRow.password_hash.includes(':'));
    assert.notEqual(adminRow.password_hash, 'StrongPass!2026');

    // 3. Submit a customer order with sample image
    const samplePng = await sharp({
      create: { width: 32, height: 32, channels: 3, background: { r: 47, g: 111, b: 98 } }
    }).png().toBuffer();

    const fd = new FormData();
    fd.append('customer_name', 'خالد حسن');
    fd.append('whatsapp', '01122334455');
    fd.append('business_type', 'store');
    fd.append('package_slug', 'store');
    fd.append('details', 'أرغب في متجر إلكتروني لبيع القهوة المختصة.');
    fd.append('primary_color', '#2F6F62');
    fd.append('secondary_color', '#4FA39A');
    fd.append('accent_color', '#F2A65A');
    fd.append('sample_file', new Blob([samplePng], { type: 'image/png' }), 'brand.png');
    const orderRes = await fetch(`${baseUrl}/api/public/orders`, { method: 'POST', body: fd });
    assert.equal(orderRes.status, 201);
    const { order_code } = await orderRes.json();

    // 4. Admin receives notification & sees order
    const notif1 = await (await fetch(`${baseUrl}/api/admin/notifications`, { headers: { Cookie: cookie } })).json();
    assert.equal(notif1.unseenCount, 1);

    const ordersList = await (await fetch(`${baseUrl}/api/admin/orders?q=${order_code}`, { headers: { Cookie: cookie } })).json();
    assert.equal(ordersList.orders.length, 1);
    const orderId = ordersList.orders[0].id;

    // Customer sample image protected by auth
    const sampleUnauth = await fetch(`${baseUrl}/api/admin/orders/${orderId}/sample`);
    assert.equal(sampleUnauth.status, 401);
    const sampleAuth = await fetch(`${baseUrl}/api/admin/orders/${orderId}/sample`, { headers: { Cookie: cookie } });
    assert.equal(sampleAuth.status, 200);

    // 5. Update order status -> done and verify public tracking reflects it
    const patchRes = await fetch(`${baseUrl}/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ status: 'done', client_note: 'تم إطلاق المتجر بنجاح!', is_seen: true })
    });
    assert.equal(patchRes.status, 200);

    const trackData = await (await fetch(`${baseUrl}/api/public/orders/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_code, whatsapp: '01122334455' })
    })).json();
    assert.equal(trackData.status, 'done');
    assert.equal(trackData.client_note, 'تم إطلاق المتجر بنجاح!');

    // 6. CRUD on packages, FAQs, portfolio & settings
    const pkgAdd = await fetch(`${baseUrl}/api/admin/packages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        slug: 'custom-pro',
        name: 'باقة احترافية مخصصة',
        description: 'وصف اختباري',
        price_label: '9,900 ج.م (تجريبي)',
        delivery_time: '12 يوم',
        features: ['ميزة أ', 'ميزة ب']
      })
    });
    assert.equal(pkgAdd.status, 201);

    const portUploadFd = new FormData();
    portUploadFd.append('image', new Blob([samplePng], { type: 'image/png' }), 'demo.png');
    const portUp = await fetch(`${baseUrl}/api/admin/portfolio/upload`, {
      method: 'POST',
      headers: { Cookie: cookie },
      body: portUploadFd
    });
    assert.equal(portUp.status, 201);
    const { image_url } = await portUp.json();
    assert.ok(image_url.startsWith('/uploads/') && image_url.endsWith('.webp'));

    const settingsPut = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ settings: { slogan: 'أثر.. خلّي ليك مكان يتشاف دائماً' } })
    });
    assert.equal(settingsPut.status, 200);

    const publicSite = await (await fetch(`${baseUrl}/api/public/site`)).json();
    assert.equal(publicSite.packages.length, 4);
    assert.equal(publicSite.settings.slogan, 'أثر.. خلّي ليك مكان يتشاف دائماً');

    // 7. Logout & test brute-force login lockout
    await fetch(`${baseUrl}/api/admin/auth/logout`, { method: 'POST', headers: { Cookie: cookie } });
    const afterLogout = await fetch(`${baseUrl}/api/admin/orders`, { headers: { Cookie: cookie } });
    assert.equal(afterLogout.status, 401);

    for (let i = 0; i < 4; i++) {
      const fail = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'owner_admin', password: 'wrong' })
      });
      assert.equal(fail.status, 401);
    }
    const fifthFail = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner_admin', password: 'wrong' })
    });
    assert.equal(fifthFail.status, 429);

    // Even valid password is blocked during lockout
    const duringLock = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner_admin', password: 'StrongPass!2026' })
    });
    assert.equal(duringLock.status, 429);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
