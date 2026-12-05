import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { initDatabase } from '../src/db.js';
import { hashPassword } from '../src/security.js';

const rl = readline.createInterface({ input, output });
try {
  const username = (await rl.question('Admin username (3-32 chars): ')).trim();
  const password = await rl.question('Admin password (min 8 chars): ');

  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
    throw new Error('Invalid username format.');
  }
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }

  const db = initDatabase();
  const now = new Date().toISOString();
  const pwHash = hashPassword(password);
  db.prepare(`
    INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)
    ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash
  `).run(username, pwHash, now);
  console.log(`Admin account "${username}" saved securely.`);
  db.close();
} finally {
  rl.close();
}
