const express = require('express');
const Database = require('better-sqlite3');
const path = require('node:path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const db = new Database('data.db');

db.prepare(`
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    year INTEGER,
    available INTEGER NOT NULL DEFAULT 1
  )
`).run();

const countRow = db.prepare('SELECT COUNT(*) as count FROM books').get();
if (countRow.count === 0) {
  const seed = db.prepare('INSERT INTO books (title, author, year, available) VALUES (?, ?, ?, ?)');
  const seedData = [
    ['Война и мир', 'Толстой', 1869, 1], ['Анна Каренина', 'Толстой', 1877, 1],
    ['Преступление и наказание', 'Достоевский', 1866, 0], ['Идиот', 'Достоевский', 1868, 1],
    ['Мастер и Маргарита', 'Булгаков', 1967, 1], ['Собачье сердце', 'Булгаков', 1925, 0],
    ['1984', 'Оруэлл', 1949, 1], ['Скотный двор', 'Оруэлл', 1945, 1],
    ['Гарри Поттер', 'Роулинг', 1997, 0], ['Гарри Поттер 2', 'Роулинг', 1998, 1],
    ['Хоббит', 'Толкин', 1937, 1], ['Властелин колец', 'Толкин', 1954, 1],
    ['Евгений Онегин', 'Пушкин', 1833, 0], ['Капитанская дочка', 'Пушкин', 1836, 1],
    ['Герой нашего времени', 'Лермонтов', 1840, 1], ['Мцыри', 'Лермонтов', 1840, 0],
    ['Отцы и дети', 'Тургенев', 1862, 1], ['Муму', 'Тургенев', 1854, 1],
    ['Обломов', 'Гончаров', 1859, 0], ['Ревизор', 'Гоголь', 1836, 1],
    ['Мертвые души', 'Гоголь', 1842, 1], ['Тихий Дон', 'Шолохов', 1940, 0],
    ['Судьба человека', 'Шолохов', 1956, 1], ['Доктор Живаго', 'Пастернак', 1957, 1]
  ];
  const insertMany = db.transaction((data) => { for (const row of data) seed.run(...row); });
  insertMany(seedData);
}

function parsePositiveInt(raw, defaultValue, maxValue) {
  if (raw === undefined) return defaultValue;
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value > maxValue) return null;
  return value;
}

function parseAvailable(raw) {
  if (raw === undefined || raw === '') return undefined;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return null;
}

app.get('/api/books', (req, res) => {
  const page = parsePositiveInt(req.query.page, 1, 1000000);
  const limit = parsePositiveInt(req.query.limit, 5, 50);
  const available = parseAvailable(req.query.available);
  const search = req.query.search ?? '';
  const sort = req.query.sort ?? 'id';
  const order = req.query.order ?? 'asc';

  const sortColumns = { id: 'id', title: 'title', author: 'author', year: 'year' };

  if (page === null || limit === null || available === null || 
      typeof search !== 'string' || search.length > 100 ||
      !Object.hasOwn(sortColumns, sort) || !['asc', 'desc'].includes(order)) {
    return res.status(400).json({ error: 'Некорректные параметры' });
  }

  const where = [];
  const params = [];

  if (search.trim()) {
    where.push('(title LIKE ? OR author LIKE ?)');
    params.push('%' + search.trim() + '%', '%' + search.trim() + '%');
  }
  if (available !== undefined) {
    where.push('available = ?');
    params.push(available ? 1 : 0);
  }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  
  const total = db.prepare('SELECT COUNT(*) AS total FROM books ' + whereSql).get(...params).total;
  
  const offset = (page - 1) * limit;
  const sortSql = sortColumns[sort];
  const orderSql = order.toUpperCase();

  const rows = db.prepare(
    'SELECT * FROM books ' + whereSql + ' ORDER BY ' + sortSql + ' ' + orderSql + ', id ASC LIMIT ? OFFSET ?'
  ).all(...params, limit, offset);

  res.json({
    items: rows.map(r => ({ ...r, available: Boolean(r.available) })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  });
});

app.get('/api/books/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Book not found' });
  res.json({ ...row, available: Boolean(row.available) });
});

app.post('/api/books', (req, res) => {
  const title = String(req.body.title ?? '').trim();
  const author = String(req.body.author ?? '').trim();
  const year = req.body.year ? Number(req.body.year) : null;
  const available = req.body.available === undefined ? 1 : (req.body.available ? 1 : 0);

  if (!title || !author) return res.status(400).json({ error: 'title and author are required' });

  const result = db.prepare('INSERT INTO books (title, author, year, available) VALUES (?, ?, ?, ?)').run(title, author, year, available);
  const newBook = db.prepare('SELECT * FROM books WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ ...newBook, available: Boolean(newBook.available) });
});

app.patch('/api/books/:id', (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
  if (!current) return res.status(404).json({ error: 'Book not found' });

  const title = req.body.title === undefined ? current.title : String(req.body.title).trim();
  const author = req.body.author === undefined ? current.author : String(req.body.author).trim();
  const year = req.body.year === undefined ? current.year : Number(req.body.year);
  const available = req.body.available === undefined ? current.available : (req.body.available ? 1 : 0);

  if (!title || !author) return res.status(400).json({ error: 'title and author cannot be empty' });

  db.prepare('UPDATE books SET title = ?, author = ?, year = ?, available = ? WHERE id = ?').run(title, author, year, available, id);
  const updated = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
  res.json({ ...updated, available: Boolean(updated.available) });
});

app.delete('/api/books/:id', (req, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM books WHERE id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ error: 'Book not found' });
  res.status(204).end();
});

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Internal server error' }); });

app.listen(PORT, () => { console.log(`Server started on port ${PORT}`); });