const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

const SCHEMA_SQL = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

function initSchema(db) {
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);
  return db;
}

function openDatabase(filename = path.join(__dirname, 'data.db')) {
  const db = new Database(filename);
  return initSchema(db);
}

module.exports = {
  initSchema,
  openDatabase,
};