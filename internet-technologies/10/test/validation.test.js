const test = require('node:test');
const assert = require('node:assert/strict');
const { isPositiveInteger, parseTaskQuery } = require('../validation');

test('isPositiveInteger: валидные и невалидные значения', () => {
  assert.equal(isPositiveInteger(1), true);
  assert.equal(isPositiveInteger(42), true);
  assert.equal(isPositiveInteger(0), false);
  assert.equal(isPositiveInteger(-5), false);
  assert.equal(isPositiveInteger('5'), false);
  assert.equal(isPositiveInteger(2.5), false);
  assert.equal(isPositiveInteger(null), false);
});

test('parseTaskQuery: корректные параметры по умолчанию и фильтрации', () => {
  const def = parseTaskQuery({});
  assert.equal(def.ok, true);
  assert.equal(def.value.page, 1);
  assert.equal(def.value.limit, 10);
  assert.equal(def.value.sortColumn, 'id');
  assert.equal(def.value.orderDir, 'ASC');

  const filtered = parseTaskQuery({ done: 'false', page: '2', limit: '3', sort: 'priority', order: 'DESC' });
  assert.equal(filtered.ok, true);
  assert.equal(filtered.value.done, 0);
  assert.equal(filtered.value.page, 2);
  assert.equal(filtered.value.limit, 3);
  assert.equal(filtered.value.sortColumn, 'priority');
  assert.equal(filtered.value.orderDir, 'DESC');
});

test('parseTaskQuery: отклоняет невалидные значения', () => {
  assert.equal(parseTaskQuery({ page: '0' }).ok, false);
  assert.equal(parseTaskQuery({ limit: '99999' }).ok, false);
  assert.equal(parseTaskQuery({ sort: 'unknown' }).ok, false);
  assert.equal(parseTaskQuery({ done: 'maybe' }).ok, false);
});