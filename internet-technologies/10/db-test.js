const Database = require('better-sqlite3');
const { initSchema } = require('./db');

function createDb() {
  const db = new Database(':memory:');
  return initSchema(db);
}

module.exports = { createDb };