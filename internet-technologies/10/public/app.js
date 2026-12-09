const state = { page: 1, limit: 5, done: '', q: '', sort: 'id', order: 'ASC' };

const taskForm = document.getElementById('taskForm');
const taskTitle = document.getElementById('taskTitle');
const taskPriority = document.getElementById('taskPriority');
const searchInput = document.getElementById('searchInput');
const doneFilter = document.getElementById('doneFilter');
const sortSelect = document.getElementById('sortSelect');
const taskList = document.getElementById('taskList');
const paginationEl = document.getElementById('pagination');

async function loadTasks() {
  const params = new URLSearchParams({
    page: String(state.page),
    limit: String(state.limit),
    sort: state.sort,
    order: state.order,
  });
  if (state.done) params.set('done', state.done);
  if (state.q.trim()) params.set('q', state.q.trim());

  const res = await fetch(`/api/tasks?${params.toString()}`);
  const data = await res.json();

  taskList.innerHTML = '';
  for (const item of data.items) {
    const li = document.createElement('li');
    li.className = 'task-item';

    const label = document.createElement('span');
    label.textContent = `${item.title} [p:${item.priority}]`;
    if (item.done) label.classList.add('done');

    const actions = document.createElement('div');
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.textContent = item.done ? 'Вернуть' : 'Готово';
    toggleBtn.addEventListener('click', async () => {
      await fetch(`/api/tasks/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: !item.done }),
      });
      loadTasks();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.textContent = 'Удалить';
    delBtn.addEventListener('click', async () => {
      await fetch(`/api/tasks/${item.id}`, { method: 'DELETE' });
      loadTasks();
    });

    actions.append(toggleBtn, delBtn);
    li.append(label, actions);
    taskList.append(li);
  }

  paginationEl.innerHTML = '';
  if (data.pages > 1) {
    for (let p = 1; p <= data.pages; p++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = String(p);
      if (p === data.page) btn.disabled = true;
      btn.addEventListener('click', () => {
        state.page = p;
        loadTasks();
      });
      paginationEl.append(btn);
    }
  }
}

taskForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = taskTitle.value.trim();
  if (!title) return;
  await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, priority: Number(taskPriority.value) }),
  });
  taskTitle.value = '';
  state.page = 1;
  loadTasks();
});

searchInput.addEventListener('input', () => {
  state.q = searchInput.value;
  state.page = 1;
  loadTasks();
});

doneFilter.addEventListener('change', () => {
  state.done = doneFilter.value;
  state.page = 1;
  loadTasks();
});

sortSelect.addEventListener('change', () => {
  const [sort, order] = sortSelect.value.split(':');
  state.sort = sort;
  state.order = order;
  state.page = 1;
  loadTasks();
});

loadTasks();