const express = require('express');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const PORT = 3000;
const db = new Database('database.db');

db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS inventories (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    quantity INTEGER NOT NULL CHECK(quantity >= 0)
  );

  CREATE TABLE IF NOT EXISTS transfers (
    id INTEGER PRIMARY KEY,
    from_id INTEGER NOT NULL,
    to_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (from_id) REFERENCES inventories(id),
    FOREIGN KEY (to_id) REFERENCES inventories(id),
    CHECK(from_id <> to_id)
  );
`);

const count = db.prepare('SELECT COUNT(*) as c FROM inventories').get().c;
if (count === 0) {
    db.prepare('INSERT INTO inventories (name, quantity) VALUES (?, ?)').run('Склад A', 10);
    db.prepare('INSERT INTO inventories (name, quantity) VALUES (?, ?)').run('Склад B', 5);
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function isPositiveInteger(x) {
    return Number.isSafeInteger(x) && x > 0;
}

const decrease = db.prepare(
    'UPDATE inventories SET quantity = quantity - ? WHERE id = ? AND quantity >= ?'
);
const increase = db.prepare(
    'UPDATE inventories SET quantity = quantity + ? WHERE id = ?'
);
const saveTransfer = db.prepare(
    'INSERT INTO transfers (from_id, to_id, quantity) VALUES (?, ?, ?)'
);

const transferTx = db.transaction((fromId, toId, quantity) => {
    const source = decrease.run(quantity, fromId, quantity);
    if (source.changes !== 1) throw new Error('SOURCE_UNAVAILABLE');

    const destination = increase.run(quantity, toId);
    if (destination.changes !== 1) throw new Error('DESTINATION_NOT_FOUND');

    const log = saveTransfer.run(fromId, toId, quantity);
    return { id: Number(log.lastInsertRowid), fromId, toId, quantity };
});

app.get('/api/inventories', (req, res) => {
    const rows = db.prepare('SELECT * FROM inventories').all();
    res.json(rows);
});

app.get('/api/transfers', (req, res) => {
    const rows = db.prepare(`
        SELECT t.id, t.quantity, t.created_at, 
               a.name as from_name, b.name as to_name 
        FROM transfers t
        JOIN inventories a ON t.from_id = a.id
        JOIN inventories b ON t.to_id = b.id
        ORDER BY t.id DESC LIMIT 50
    `).all();
    res.json(rows);
});

app.post('/api/transfers', (req, res) => {
    const { fromId, toId, quantity } = req.body ?? {};

    if (!isPositiveInteger(fromId) || !isPositiveInteger(toId) || !isPositiveInteger(quantity) || fromId === toId) {
        return res.status(400).json({ error: 'Некорректные параметры. Проверьте ID и количество.' });
    }

    try {
        const result = transferTx(fromId, toId, quantity);
        return res.status(201).json(result);
    } catch (error) {
        if (error.message === 'SOURCE_UNAVAILABLE') {
            return res.status(409).json({ error: 'Недостаточно средств на складе-источнике или склад не найден.' });
        }
        if (error.message === 'DESTINATION_NOT_FOUND') {
            return res.status(404).json({ error: 'Склад-получатель не найден.' });
        }
        console.error(error);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера.' });
    }
});

app.post('/api/test-rollback', (req, res) => {
    try {
        const testTx = db.transaction(() => {
            db.prepare('UPDATE inventories SET quantity = quantity - 2 WHERE id = 1').run();
            throw new Error('ИСКУССТВЕННЫЙ СБОЙ ДЛЯ ТЕСТА ОТКАТА');
        });
        testTx();
    } catch (e) {
        return res.json({ message: 'Транзакция отменена (Rollback). Данные не изменились.' });
    }
});

app.listen(PORT, () => {
    console.log(`Server started on http://localhost:${PORT}`);
});