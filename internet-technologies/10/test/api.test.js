const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../app');
const { createDb } = require('../db-test');

async function startTestServer(db, options = {}) {
  const server = createApp(db, options).listen(0);
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const close = async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    db.close();
  };

  return { baseUrl, close };
}

function seedInventories(db) {
  db.prepare("INSERT INTO inventories (id, name, quantity) VALUES (1, 'Склад A', 10), (2, 'Склад B', 5)").run();
}

test('1. GET /api/tasks возвращает список задач (HTTP 200)', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  db.prepare("INSERT INTO tasks (title, done, priority) VALUES ('Первая задача', 0, 2), ('Вторая задача', 1, 4)").run();

  const res = await fetch(`${baseUrl}/api/tasks`);
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.equal(body.total, 2);
  assert.equal(body.items.length, 2);
  assert.equal(body.items[0].title, 'Первая задача');
});

test('2. GET несуществующей записи возвращает HTTP 404', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const res = await fetch(`${baseUrl}/api/tasks/9999`);
  assert.equal(res.status, 404);

  const body = await res.json();
  assert.ok(body.error);
});

test('3. Успешный POST /api/tasks создаёт запись в SQLite и возвращает HTTP 201', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const res = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Написать тест', priority: 3 }),
  });
  assert.equal(res.status, 201);

  const created = await res.json();
  assert.ok(created.id > 0);
  assert.equal(created.title, 'Написать тест');
  assert.equal(created.done, false);

  const fromDb = db.prepare('SELECT title, priority FROM tasks WHERE id = ?').get(created.id);
  assert.equal(fromDb.title, 'Написать тест');
  assert.equal(fromDb.priority, 3);
});

test('4. Невалидный POST /api/tasks возвращает HTTP 400 и не пишет в БД', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const res = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '   ', priority: 10 }),
  });
  assert.equal(res.status, 400);

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM tasks').get();
  assert.equal(countRow.cnt, 0);
});

test('5. Успешный PATCH /api/tasks/:id обновляет задачу', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const insert = db.prepare("INSERT INTO tasks (title, done, priority) VALUES ('Черновик', 0, 1)").run();
  const id = insert.lastInsertRowid;

  const res = await fetch(`${baseUrl}/api/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Готовая задача', done: true, priority: 5 }),
  });
  assert.equal(res.status, 200);

  const updated = await res.json();
  assert.equal(updated.title, 'Готовая задача');
  assert.equal(updated.done, true);
  assert.equal(updated.priority, 5);

  const row = db.prepare('SELECT title, done, priority FROM tasks WHERE id = ?').get(id);
  assert.equal(row.title, 'Готовая задача');
  assert.equal(row.done, 1);
  assert.equal(row.priority, 5);
});

test('6. Успешный DELETE /api/tasks/:id удаляет запись и возвращает HTTP 204', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const insert = db.prepare("INSERT INTO tasks (title, done, priority) VALUES ('Удаляемая', 0, 2)").run();
  const id = insert.lastInsertRowid;

  const res = await fetch(`${baseUrl}/api/tasks/${id}`, { method: 'DELETE' });
  assert.equal(res.status, 204);

  const row = db.prepare('SELECT id FROM tasks WHERE id = ?').get(id);
  assert.equal(row, undefined);
});

test('7. Фильтрация задач по done и поисковому запросу q', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  db.prepare(`
    INSERT INTO tasks (title, done, priority) VALUES
    ('Купить молоко', 0, 2),
    ('Купить хлеб', 1, 2),
    ('Сдать отчёт', 0, 3)
  `).run();

  const res = await fetch(`${baseUrl}/api/tasks?done=false&q=${encodeURIComponent('Купить')}`);
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.equal(body.total, 1);
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].title, 'Купить молоко');
  assert.equal(body.items[0].done, false);
});

test('8. Сортировка задач по priority DESC', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  db.prepare(`
    INSERT INTO tasks (title, done, priority) VALUES
    ('Низкий', 0, 1),
    ('Высокий', 0, 5),
    ('Средний', 0, 3)
  `).run();

  const res = await fetch(`${baseUrl}/api/tasks?sort=priority&order=DESC`);
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.deepEqual(
    body.items.map((x) => x.priority),
    [5, 3, 1]
  );
});

test('9. Пагинация (12 задач, 6 невыполненных): page=2&limit=3, total=6, pages=2, без пересечения ID', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const insertStmt = db.prepare('INSERT INTO tasks (title, done, priority) VALUES (?, ?, ?)');
  for (let i = 1; i <= 12; i++) {
    const done = i <= 6 ? 0 : 1;
    insertStmt.run(`Задача ${i}`, done, (i % 5) + 1);
  }

  const res1 = await fetch(`${baseUrl}/api/tasks?done=false&page=1&limit=3`);
  assert.equal(res1.status, 200);
  const page1 = await res1.json();

  const res2 = await fetch(`${baseUrl}/api/tasks?done=false&page=2&limit=3`);
  assert.equal(res2.status, 200);
  const page2 = await res2.json();

  assert.equal(page2.items.length, 3);
  assert.equal(page2.total, 6);
  assert.equal(page2.pages, 2);
  assert.ok(page2.items.every((item) => item.done === false));

  const ids1 = new Set(page1.items.map((x) => x.id));
  const ids2 = new Set(page2.items.map((x) => x.id));
  for (const id of ids2) {
    assert.equal(ids1.has(id), false, `ID ${id} не должен пересекаться между страницами`);
  }
});

test('10. Невалидные query-параметры возвращают HTTP 400', async (t) => {
  const db = createDb();
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  for (const qs of ['page=0', 'sort=unknown', 'limit=99999', 'done=maybe']) {
    const res = await fetch(`${baseUrl}/api/tasks?${qs}`);
    assert.equal(res.status, 400, `Ожидался статус 400 для запроса ?${qs}`);
    const body = await res.json();
    assert.ok(body.error);
  }
});

test('11. Успешная транзакция POST /api/transfers обновляет остатки и пишет журнал', async (t) => {
  const db = createDb();
  seedInventories(db);
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const res = await fetch(`${baseUrl}/api/transfers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fromId: 1, toId: 2, quantity: 3, note: 'Плановый перевод' }),
  });
  assert.equal(res.status, 201);

  const aRow = db.prepare('SELECT quantity FROM inventories WHERE id = 1').get();
  const bRow = db.prepare('SELECT quantity FROM inventories WHERE id = 2').get();
  const txCount = db.prepare('SELECT COUNT(*) AS cnt FROM transfers').get();

  assert.equal(aRow.quantity, 7);
  assert.equal(bRow.quantity, 8);
  assert.equal(txCount.cnt, 1);
});

test('12. Сбой внутри транзакции откатывает списание/начисление и не создаёт запись в transfers', async (t) => {
  const db = createDb();
  seedInventories(db);
  const { baseUrl, close } = await startTestServer(db);
  t.after(close);

  const res = await fetch(`${baseUrl}/api/transfers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fromId: 1, toId: 2, quantity: 4, note: '__FAIL_TX__' }),
  });
  assert.equal(res.status, 500);

  const aRow = db.prepare('SELECT quantity FROM inventories WHERE id = 1').get();
  const bRow = db.prepare('SELECT quantity FROM inventories WHERE id = 2').get();
  const txCount = db.prepare('SELECT COUNT(*) AS cnt FROM transfers').get();

  assert.equal(aRow.quantity, 10);
  assert.equal(bRow.quantity, 5);
  assert.equal(txCount.cnt, 0);
});