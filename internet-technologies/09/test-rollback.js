const Database = require('better-sqlite3');
const db = new Database('database.db');
db.pragma('foreign_keys = ON');

function showBalances() {
    const rows = db.prepare('SELECT id, name, quantity FROM inventories').all();
    console.log('Текущие остатки');
    rows.forEach(r => console.log(`${r.name}: ${r.quantity}`));
}

console.log('ДО ТЕСТА:');
showBalances();

const demoTx = db.transaction(() => {
    db.prepare('UPDATE inventories SET quantity = quantity - 2 WHERE id = 1').run();
    console.log('Первая операция выполнена (A уменьшен на 2)');
    
    throw new Error('Имитация сбоя после первого UPDATE');
});

try {
    demoTx();
} catch (e) {
    console.log('\n[!] Ошибка:', e.message);
}

console.log('\nПОСЛЕ ОТКАТА:');
showBalances();
console.log('\n(Если остатки совпадают с исходными, значит транзакция откатилась корректно!)');