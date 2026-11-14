const API_URL = '/api/books';

let books = [];
let pagination = { page: 1, limit: 5, total: 0, pages: 0 };
let loading = false;

const bookForm = document.getElementById('book-form');
const titleInput = document.getElementById('title');
const authorInput = document.getElementById('author');
const yearInput = document.getElementById('year');
const messageEl = document.getElementById('message');
const listEl = document.getElementById('book-list');
const searchInput = document.getElementById('search');
const availableFilter = document.getElementById('available-filter');
const sortSelect = document.getElementById('sort');
const orderSelect = document.getElementById('order');
const limitSelect = document.getElementById('limit');
const prevBtn = document.getElementById('prev');
const nextBtn = document.getElementById('next');
const pageInfo = document.getElementById('page-info');

async function request(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    let message = 'HTTP ' + response.status;
    try { const data = await response.json(); message = data.error || message; } catch {}
    throw new Error(message);
  }
  if (response.status === 204) return null;
  return response.json();
}

function showMessage(text, isError = true) {
  messageEl.textContent = text;
  messageEl.style.color = isError ? '#d9534f' : '#28a745';
  setTimeout(() => { messageEl.textContent = ''; }, 3000);
}

function makeUrl() {
  const params = new URLSearchParams({
    page: pagination.page,
    limit: pagination.limit,
    sort: sortSelect.value,
    order: orderSelect.value
  });
  if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
  if (availableFilter.value) params.set('available', availableFilter.value);
  return API_URL + '?' + params.toString();
}

async function refreshBooks() {
  loading = true;
  render();
  try {
    const result = await request(makeUrl());
    books = result.items;
    pagination = result.pagination;
  } catch (error) {
    showMessage('Ошибка загрузки: ' + error.message);
    books = [];
  } finally {
    loading = false;
    render();
  }
}

function render() {
  listEl.innerHTML = '';
  
  if (loading) { listEl.innerHTML = '<li>Загрузка...</li>'; return; }
  if (books.length === 0) { listEl.innerHTML = '<li>Список пуст</li>'; updatePagination(); return; }

  for (const book of books) {
    const li = document.createElement('li');
    const info = document.createElement('div');
    info.className = 'book-info';
    const title = document.createElement('div');
    title.className = 'book-title';
    title.textContent = book.title;
    const details = document.createElement('div');
    details.className = 'book-details';
    details.textContent = `${book.author} (${book.year || '—'}) — ${book.available ? 'Доступна' : 'Выдана'}`;
    info.append(title, details);

    const actions = document.createElement('div');
    actions.className = 'actions';
    const editBtn = document.createElement('button');
    editBtn.className = 'btn-edit';
    editBtn.textContent = 'Изменить';
    editBtn.addEventListener('click', () => editBook(book));
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'btn-delete';
    deleteBtn.textContent = 'Удалить';
    deleteBtn.addEventListener('click', () => deleteBook(book.id));
    actions.append(editBtn, deleteBtn);

    li.append(info, actions);
    listEl.appendChild(li);
  }
  updatePagination();
}

function updatePagination() {
  pageInfo.textContent = `Страница ${pagination.page} из ${pagination.pages || 1} (всего: ${pagination.total})`;
  prevBtn.disabled = pagination.page <= 1;
  nextBtn.disabled = pagination.page >= pagination.pages;
}

async function createBook(data) {
  try {
    await request(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    showMessage('Книга добавлена', false);
    pagination.page = 1;
    await refreshBooks();
  } catch (error) { showMessage('Ошибка: ' + error.message); }
}

async function editBook(book) {
  const newTitle = prompt('Новое название:', book.title);
  if (newTitle === null) return;
  const newAvailable = confirm('Книга доступна?');
  try {
    await request(`${API_URL}/${book.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: newTitle.trim(), available: newAvailable }) });
    showMessage('Книга обновлена', false);
    await refreshBooks();
  } catch (error) { showMessage('Ошибка: ' + error.message); }
}

async function deleteBook(id) {
  if (!confirm('Удалить книгу?')) return;
  try {
    await request(`${API_URL}/${id}`, { method: 'DELETE' });
    showMessage('Книга удалена', false);
    if (books.length === 1 && pagination.page > 1) pagination.page -= 1;
    await refreshBooks();
  } catch (error) { showMessage('Ошибка: ' + error.message); }
}

bookForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = titleInput.value.trim();
  const author = authorInput.value.trim();
  if (!title || !author) { showMessage('Заполните поля'); return; }
  await createBook({ title, author, year: yearInput.value ? Number(yearInput.value) : null, available: true });
  bookForm.reset();
});

let debounceTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => { pagination.page = 1; refreshBooks(); }, 300);
});

availableFilter.addEventListener('change', () => { pagination.page = 1; refreshBooks(); });
sortSelect.addEventListener('change', () => { pagination.page = 1; refreshBooks(); });
orderSelect.addEventListener('change', () => { pagination.page = 1; refreshBooks(); });
limitSelect.addEventListener('change', () => { pagination.limit = Number(limitSelect.value); pagination.page = 1; refreshBooks(); });

prevBtn.addEventListener('click', () => { if (pagination.page > 1) { pagination.page--; refreshBooks(); } });
nextBtn.addEventListener('click', () => { if (pagination.page < pagination.pages) { pagination.page++; refreshBooks(); } });

pagination.limit = Number(limitSelect.value);
refreshBooks();