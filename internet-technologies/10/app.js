const path = require('node:path');
const express = require('express');
const { isPositiveInteger, parseTaskQuery } = require('./validation');

function createApp(db, options = {}) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/api/tasks', (req, res) => {
    const parsed = parseTaskQuery(req.query);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { done, q, page, limit, sortColumn, orderDir } = parsed.value;
    const whereClauses = [];
    const params = [];

    if (done !== null) {
      whereClauses.push('done = ?');
      params.push(done);
    }

    if (q.length > 0) {
      whereClauses.push('title LIKE ?');
      params.push(`%${q}%`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM tasks ${whereSql}`)
      .get(...params);

    const total = countRow.total;
    const pages = total === 0 ? 0 : Math.ceil(total / limit);
    const offset = (page - 1) * limit;

    const rows = db
      .prepare(
        `SELECT id, title, done, priority, created_at
         FROM tasks
         ${whereSql}
         ORDER BY ${sortColumn} ${orderDir}, id ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset);

    const items = rows.map((row) => ({
      ...row,
      done: Boolean(row.done),
    }));

    return res.status(200).json({
      items,
      total,
      pages,
      page,
      limit,
    });
  });

  app.get('/api/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!isPositiveInteger(id)) {
      return res.status(400).json({ error: 'Некорректный ID задачи' });
    }

    const row = db
      .prepare('SELECT id, title, done, priority, created_at FROM tasks WHERE id = ?')
      .get(id);

    if (!row) {
      return res.status(404).json({ error: 'Задача не найдена' });
    }

    return res.status(200).json({
      ...row,
      done: Boolean(row.done),
    });
  });

  app.post('/api/tasks', (req, res) => {
    const { title, done = false, priority = 2 } = req.body || {};

    if (typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({ error: 'Поле title обязательно и не должно быть пустым' });
    }

    if (typeof done !== 'boolean') {
      return res.status(400).json({ error: 'Поле done должно быть булевым значением' });
    }

    if (!Number.isSafeInteger(priority) || priority < 1 || priority > 5) {
      return res.status(400).json({ error: 'Поле priority должно быть целым числом от 1 до 5' });
    }

    const info = db
      .prepare('INSERT INTO tasks (title, done, priority) VALUES (?, ?, ?)')
      .run(title.trim(), done ? 1 : 0, priority);

    const created = db
      .prepare('SELECT id, title, done, priority, created_at FROM tasks WHERE id = ?')
      .get(info.lastInsertRowid);

    return res.status(201).json({
      ...created,
      done: Boolean(created.done),
    });
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!isPositiveInteger(id)) {
      return res.status(400).json({ error: 'Некорректный ID задачи' });
    }

    const existing = db
      .prepare('SELECT id, title, done, priority, created_at FROM tasks WHERE id = ?')
      .get(id);

    if (!existing) {
      return res.status(404).json({ error: 'Задача не найдена' });
    }

    const body = req.body || {};
    const nextTitle = body.title !== undefined ? body.title : existing.title;
    const nextDone = body.done !== undefined ? body.done : Boolean(existing.done);
    const nextPriority = body.priority !== undefined ? body.priority : existing.priority;

    if (typeof nextTitle !== 'string' || nextTitle.trim().length === 0) {
      return res.status(400).json({ error: 'Некорректное значение title' });
    }
    if (typeof nextDone !== 'boolean') {
      return res.status(400).json({ error: 'Некорректное значение done' });
    }
    if (!Number.isSafeInteger(nextPriority) || nextPriority < 1 || nextPriority > 5) {
      return res.status(400).json({ error: 'Некорректное значение priority' });
    }

    db.prepare('UPDATE tasks SET title = ?, done = ?, priority = ? WHERE id = ?').run(
      nextTitle.trim(),
      nextDone ? 1 : 0,
      nextPriority,
      id
    );

    const updated = db
      .prepare('SELECT id, title, done, priority, created_at FROM tasks WHERE id = ?')
      .get(id);

    return res.status(200).json({
      ...updated,
      done: Boolean(updated.done),
    });
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!isPositiveInteger(id)) {
      return res.status(400).json({ error: 'Некорректный ID задачи' });
    }

    const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Задача не найдена' });
    }

    return res.status(204).send();
  });

  app.get('/api/inventories', (_req, res) => {
    const rows = db
      .prepare('SELECT id, name, quantity FROM inventories ORDER BY id ASC')
      .all();
    return res.status(200).json({ items: rows });
  });

  app.get('/api/transfers', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, from_id, to_id, quantity, note, created_at
         FROM transfers
         ORDER BY id ASC`
      )
      .all();
    return res.status(200).json({ items: rows });
  });

  const executeTransferTx = db.transaction(({ fromId, toId, quantity, note }) => {
    const fromRow = db
      .prepare('SELECT id, name, quantity FROM inventories WHERE id = ?')
      .get(fromId);
    const toRow = db
      .prepare('SELECT id, name, quantity FROM inventories WHERE id = ?')
      .get(toId);

    if (!fromRow || !toRow) {
      const err = new Error('Один из складов не найден');
      err.statusCode = 404;
      throw err;
    }

    if (fromRow.quantity < quantity) {
      const err = new Error('Недостаточно остатка на складе-источнике');
      err.statusCode = 409;
      throw err;
    }

    db.prepare('UPDATE inventories SET quantity = quantity - ? WHERE id = ?').run(
      quantity,
      fromId
    );
    db.prepare('UPDATE inventories SET quantity = quantity + ? WHERE id = ?').run(
      quantity,
      toId
    );

    if (options.failBeforeInsertTransfer || note === '__FAIL_TX__') {
      const err = new Error('Simulated failure inside transfer transaction');
      err.statusCode = 500;
      throw err;
    }

    const info = db
      .prepare('INSERT INTO transfers (from_id, to_id, quantity, note) VALUES (?, ?, ?, ?)')
      .run(fromId, toId, quantity, note);

    return {
      transferId: info.lastInsertRowid,
      from: db.prepare('SELECT id, name, quantity FROM inventories WHERE id = ?').get(fromId),
      to: db.prepare('SELECT id, name, quantity FROM inventories WHERE id = ?').get(toId),
    };
  });

  app.post('/api/transfers', (req, res) => {
    const { fromId, toId, quantity, note = '' } = req.body || {};

    if (!isPositiveInteger(fromId) || !isPositiveInteger(toId)) {
      return res.status(400).json({ error: 'fromId и toId должны быть положительными целыми числами' });
    }
    if (fromId === toId) {
      return res.status(400).json({ error: 'Склад-источник и склад-приёмник должны различаться' });
    }
    if (!isPositiveInteger(quantity)) {
      return res.status(400).json({ error: 'quantity должно быть положительным целым числом' });
    }

    try {
      const result = executeTransferTx({
        fromId,
        toId,
        quantity,
        note: typeof note === 'string' ? note : '',
      });
      return res.status(201).json(result);
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({ error: err.message });
    }
  });

  return app;
}

module.exports = { createApp };