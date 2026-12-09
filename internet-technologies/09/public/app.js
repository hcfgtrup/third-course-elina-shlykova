const fromSelect = document.getElementById('from-id');
const toSelect = document.getElementById('to-id');
const form = document.getElementById('transfer-form');
const messageDiv = document.getElementById('message');
const invTable = document.getElementById('inventories-table').querySelector('tbody');
const histTable = document.getElementById('history-table').querySelector('tbody');

async function loadData() {
    try {
        const [invRes, histRes] = await Promise.all([
            fetch('/api/inventories'),
            fetch('/api/transfers')
        ]);
        
        const inventories = await invRes.json();
        const history = await histRes.json();

        fromSelect.innerHTML = '';
        toSelect.innerHTML = '';
        invTable.innerHTML = '';

        inventories.forEach(inv => {
            fromSelect.innerHTML += `<option value="${inv.id}">${inv.name} (${inv.quantity} шт.)</option>`;
            toSelect.innerHTML += `<option value="${inv.id}">${inv.name} (${inv.quantity} шт.)</option>`;
            
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${inv.id}</td><td></td><td><strong></strong></td>`;
            tr.children[1].textContent = inv.name;
            tr.children[2].textContent = inv.quantity;
            invTable.appendChild(tr);
        });

        histTable.innerHTML = '';
        history.forEach(h => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${h.id}</td><td></td><td></td><td>${h.quantity}</td><td></td>`;
            tr.children[1].textContent = h.from_name;
            tr.children[2].textContent = h.to_name;
            tr.children[4].textContent = h.created_at;
            histTable.appendChild(tr);
        });
    } catch (e) {
        console.error("Ошибка загрузки данных", e);
    }
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    messageDiv.className = 'message';
    messageDiv.style.display = 'none';

    const fromId = parseInt(fromSelect.value);
    const toId = parseInt(toSelect.value);
    const quantity = parseInt(document.getElementById('quantity').value);

    try {
        const response = await fetch('/api/transfers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fromId, toId, quantity })
        });
        
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Ошибка сервера');
        }

        messageDiv.textContent = `Успешно перенесено ${quantity} шт.`;
        messageDiv.className = 'message success';
        await loadData();
    } catch (err) {
        messageDiv.textContent = err.message;
        messageDiv.className = 'message error';
        await loadData(); 
    }
});

document.getElementById('btn-test-rollback').addEventListener('click', async () => {
    try {
        await fetch('/api/test-rollback', { method: 'POST' });
        messageDiv.textContent = 'Тестовая транзакция откатилась. Остатки не изменились!';
        messageDiv.className = 'message success';
        await loadData();
    } catch (e) {
        messageDiv.textContent = 'Ошибка при тесте';
        messageDiv.className = 'message error';
    }
});

loadData();