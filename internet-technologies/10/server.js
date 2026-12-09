const { openDatabase } = require('./db');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const db = openDatabase();
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});