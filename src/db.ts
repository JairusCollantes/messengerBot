import Database from 'better-sqlite3';
import { ConversationMessage } from './types';
import { resolve } from 'path';
import { existsSync } from 'fs';

const DB_PATH = resolve(process.cwd(), 'data', 'messages.db');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;

  const dataDir = resolve(process.cwd(), 'data');
  if (!existsSync(dataDir)) {
    require('fs').mkdirSync(dataDir, { recursive: true });
  }

  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  initSchema(db);
  return db;
}

export function getHistory(userId: string, limit: number = 20): ConversationMessage[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT id, user_id, role, content, created_at
    FROM messages
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `);
  const rows = stmt.all(userId, limit) as ConversationMessage[];
  return rows.reverse(); // Chronological order for LLM
}

export function appendMessage(userId: string, role: 'user' | 'assistant', content: string): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO messages (user_id, role, content)
    VALUES (?, ?, ?)
  `);
  const result = stmt.run(userId, role, content);
  return Number(result.lastInsertRowid);
}

export function clearHistory(userId: string): number {
  const db = getDb();
  const stmt = db.prepare('DELETE FROM messages WHERE user_id = ?');
  const result = stmt.run(userId);
  return result.changes;
}

export function getStats(): { totalMessages: number; uniqueUsers: number } {
  const db = getDb();
  const total = db.prepare('SELECT COUNT(*) as count FROM messages').get() as { count: number };
  const unique = db.prepare('SELECT COUNT(DISTINCT user_id) as count FROM messages').get() as { count: number };
  return { totalMessages: total.count, uniqueUsers: unique.count };
}

export function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_user_id ON messages(user_id);
    CREATE INDEX IF NOT EXISTS idx_created_at ON messages(created_at);
  `);
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}