import Database from "better-sqlite3";
import path from "path";

const dbPath = path.resolve(process.cwd(), "referral.sqlite");
const db = new Database(dbPath);

// create table if not exists
db.prepare(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  referral_code TEXT NOT NULL UNIQUE,
  points INTEGER DEFAULT 0,
  referred_by TEXT
);
`).run();

export default db;
