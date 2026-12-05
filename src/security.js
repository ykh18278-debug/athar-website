import crypto from 'node:crypto';

const ORDER_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateOrderCode() {
  const bytes = crypto.randomBytes(10);
  let chars = '';
  for (let i = 0; i < 10; i++) {
    chars += ORDER_ALPHABET[bytes[i] % ORDER_ALPHABET.length];
  }
  return `ATH-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 10)}`;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function normalizeWhatsapp(raw) {
  let clean = String(raw || '').trim().replace(/[\s\-().]/g, '');
  if (clean.startsWith('00')) {
    clean = '+' + clean.slice(2);
  }
  return clean;
}

export function isValidWhatsapp(raw) {
  const norm = normalizeWhatsapp(raw);
  return /^\+?[0-9]{8,15}$/.test(norm);
}

export function isValidHexColor(hex) {
  return /^#[0-9a-fA-F]{6}$/.test(String(hex || '').trim());
}

export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}
