// SQLite database using Node's built-in node:sqlite module.
// Tables and eligibility rules are created on first start.
const { DatabaseSync } = require("node:sqlite");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");

const dataDir = path.join(__dirname, "..", "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, "scholarship.db"));
db.exec("PRAGMA foreign_keys = ON;");

const NOW = "(strftime('%Y-%m-%dT%H:%M:%SZ','now'))";

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  category TEXT DEFAULT 'Scheduled Tribe (ST)',
  role TEXT DEFAULT 'applicant',
  created_at TEXT DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  scheme TEXT DEFAULT 'National Fellowship for Scheduled Tribes (NFST)',
  category TEXT,
  full_name TEXT,
  dob TEXT,
  gender TEXT,
  state TEXT,
  address TEXT,
  academic_level TEXT,
  institution TEXT,
  course TEXT,
  annual_income REAL,
  marks_percent REAL,
  status TEXT DEFAULT 'Submitted',
  eligibility_reason TEXT,
  admin_note TEXT,
  flagged_duplicate INTEGER DEFAULT 0,
  duplicate_of_application_id INTEGER,
  created_at TEXT DEFAULT ${NOW},
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id INTEGER NOT NULL,
  document_type TEXT,
  file_path TEXT,
  file_hash TEXT,
  ocr_raw_text TEXT,
  ocr_comparison_json TEXT,
  created_at TEXT DEFAULT ${NOW},
  FOREIGN KEY (application_id) REFERENCES applications(id)
);

CREATE TABLE IF NOT EXISTS eligibility_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scheme TEXT,
  rule_key TEXT,
  rule_value TEXT
);
`);

// ---- Seed: NFST eligibility rules (edit these values any time) ----
const ruleCount = db.prepare("SELECT COUNT(*) AS c FROM eligibility_rules").get().c;
if (ruleCount === 0) {
  const ins = db.prepare("INSERT INTO eligibility_rules (scheme, rule_key, rule_value) VALUES (?, ?, ?)");
  const scheme = "National Fellowship for Scheduled Tribes (NFST)";
  ins.run(scheme, "max_annual_income", "600000");
  ins.run(scheme, "required_category", "Scheduled Tribe (ST)");
  ins.run(scheme, "min_marks_percent", "55");
}

// ---- Seed: admin account (only if set in .env) ----
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminEmail && adminPassword && !db.prepare("SELECT id FROM users WHERE email = ?").get(adminEmail)) {
  db.prepare(
    "INSERT INTO users (full_name, email, phone, password_hash, category, role) VALUES (?, ?, ?, ?, ?, 'admin')"
  ).run("Admin", adminEmail, null, bcrypt.hashSync(adminPassword, 10), null);
}

// ---- Query wrapper ----
function cleanParams(params) {
  return (params || []).map(p => {
    if (p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p;
  });
}

const pool = {
  async query(sql, params = []) {
    const stmt = db.prepare(sql);
    const p = cleanParams(params);
    if (/^\s*(select|with|pragma)/i.test(sql)) {
      const rows = stmt.all(...p).map(r => ({ ...r }));
      return [rows];
    }
    const info = stmt.run(...p);
    return [{ insertId: Number(info.lastInsertRowid), affectedRows: info.changes }];
  }
};

module.exports = pool;
