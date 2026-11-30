const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

/**
 * Initialize SQLite database connection and ensure schema exists.
 * @param {string} [dbPath] - Optional custom path to SQLite file (e.g. ':memory:' for tests).
 * @returns {import('better-sqlite3').Database}
 */
function createDatabase(dbPath) {
  const resolvedPath = dbPath || process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'tasks.db');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new Database(resolvedPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('daily', 'weekly', 'monthly')),
      reminder_enabled INTEGER NOT NULL DEFAULT 0,
      reminder_time TEXT,
      day_of_week TEXT,
      day_of_month INTEGER,
      is_paused INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  return db;
}

module.exports = { createDatabase };
