# Лабораторная работа №8 — Серверная фильтрация, сортировка и пагинация

## Запуск
1. npm install
2. npm start
3. Открыть http://localhost:3000

## Структура проекта
- server.js — Express + SQLite (API и раздача статики)
- public/ — интерфейс (HTML, CSS, JS)
- data.db — база данных (создается автоматически, при первом запуске заполняется 24 книгами)

## Таблица параметров API
| Параметр | Допустимые значения | По умолчанию |
|---|---|---|
| page | целое >= 1 | 1 |
| limit | целое 1..50 | 5 |
| search | строка до 100 символов | — |
| available | true / false | — |
| sort | id, title, author, year | id |
| order | asc, desc | asc |

## Пример JSON-ответа с пагинацией
`{"items":[{"id":1,"title":"Война и мир","author":"Толстой","year":1869,"available":true}],"pagination":{"page":1,"limit":5,"total":24,"pages":5}}`

## SQL-примеры
- WHERE: `title LIKE ? OR author LIKE ?` и `available = ?` (параметры передаются через ?)
- ORDER BY: имя поля берется из белого списка `sortColumns`, направление — из `['asc', 'desc']`
- LIMIT/OFFSET: `LIMIT ? OFFSET ?`, где `offset = (page - 1) * limit`

## Защита от SQL-инъекций
Имя поля сортировки выбирается только из объекта `sortColumns` (белый список). Направление проверяется на `'asc'` или `'desc'`. Пользовательский ввод никогда не подставляется в SQL напрямую — только через параметры (`?`).

## Чем серверная фильтрация отличается от array.filter()
Серверная фильтрация выполняется в SQL (WHERE), возвращая только нужные записи (и только одну страницу). Клиентская (array.filter) загружает все записи и фильтрует их в браузере. При 10 000 записей клиентский подход неэффективен.

## Скриншоты

### 1. Главная страница (первая страница, 5 книг)
<div align="center">
  <img src="screenshots/main_page.png" width="800">
  <br>
  <em>Рис. 1. Главная страница со списком книг</em>
</div>

### 2. Поиск по автору
<div align="center">
  <img src="screenshots/search.png" width="800">
  <br>
  <em>Рис. 2. Поиск по слову "Толстой"</em>
</div>

### 3. Фильтр по доступности
<div align="center">
  <img src="screenshots/filter.png" width="800">
  <br>
  <em>Рис. 3. Фильтр "Доступные"</em>
</div>

### 4. Сортировка
<div align="center">
  <img src="screenshots/sort.png" width="800">
  <br>
  <em>Рис. 4. Сортировка по году по убыванию</em>
</div>

### 5. Вторая страница
<div align="center">
  <img src="screenshots/page2.png" width="800">
  <br>
  <em>Рис. 5. Вторая страница списка</em>
</div>

### 6. Ошибка 400 (некорректный параметр)
<div align="center">
  <img src="screenshots/network_400.png" width="800">
  <br>
  <em>Рис. 6. Ответ 400 на запрос ?sort=nonexistent</em>
</div>