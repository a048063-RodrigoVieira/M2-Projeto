import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// Um documento por sala. Nesta versão, as transições são síncronas e
// executadas num único processo; não há await entre leitura e escrita.
export function createStore(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, document TEXT NOT NULL)');
  const read = db.prepare('SELECT document FROM rooms WHERE code = ?');
  const insert = db.prepare('INSERT INTO rooms (code, document) VALUES (?, ?)');
  const update = db.prepare('UPDATE rooms SET document = ? WHERE code = ?');
  return {
    get(code) { const row = read.get(code); return row ? JSON.parse(row.document) : null; },
    create(room) { insert.run(room.code, JSON.stringify(room)); },
    save(room) { update.run(JSON.stringify(room), room.code); },
    close() { db.close(); }
  };
}
