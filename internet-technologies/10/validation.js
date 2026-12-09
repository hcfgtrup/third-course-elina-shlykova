const ALLOWED_SORT_FIELDS = new Map([
  ['id', 'id'],
  ['title', 'title'],
  ['done', 'done'],
  ['priority', 'priority'],
  ['created_at', 'created_at'],
]);

function isPositiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function parseStrictInt(raw) {
  if (typeof raw !== 'string' || !/^-?\d+$/.test(raw.trim())) {
    return null;
  }
  const num = Number(raw);
  return Number.isSafeInteger(num) ? num : null;
}

function parseDoneFilter(raw) {
  if (raw === undefined) return { ok: true, value: null };
  if (raw === 'true' || raw === '1') return { ok: true, value: 1 };
  if (raw === 'false' || raw === '0') return { ok: true, value: 0 };
  return { ok: false, error: 'Некорректный параметр done (ожидается true/false)' };
}

function parseTaskQuery(query = {}) {
  const doneParsed = parseDoneFilter(query.done);
  if (!doneParsed.ok) {
    return { ok: false, error: doneParsed.error };
  }

  let page = 1;
  if (query.page !== undefined) {
    const parsedPage = parseStrictInt(String(query.page));
    if (parsedPage === null || parsedPage < 1) {
      return { ok: false, error: 'Параметр page должен быть целым числом >= 1' };
    }
    page = parsedPage;
  }

  let limit = 10;
  if (query.limit !== undefined) {
    const parsedLimit = parseStrictInt(String(query.limit));
    if (parsedLimit === null || parsedLimit < 1 || parsedLimit > 100) {
      return { ok: false, error: 'Параметр limit должен быть целым числом от 1 до 100' };
    }
    limit = parsedLimit;
  }

  let sortColumn = 'id';
  if (query.sort !== undefined) {
    const mapped = ALLOWED_SORT_FIELDS.get(String(query.sort));
    if (!mapped) {
      return {
        ok: false,
        error: `Недопустимое поле сортировки: ${query.sort}`,
      };
    }
    sortColumn = mapped;
  }

  let orderDir = 'ASC';
  if (query.order !== undefined) {
    const upper = String(query.order).toUpperCase();
    if (upper !== 'ASC' && upper !== 'DESC') {
      return { ok: false, error: 'Параметр order должен быть ASC или DESC' };
    }
    orderDir = upper;
  }

  const q = typeof query.q === 'string' ? query.q.trim() : '';

  return {
    ok: true,
    value: {
      done: doneParsed.value,
      q,
      page,
      limit,
      sortColumn,
      orderDir,
    },
  };
}

module.exports = {
  isPositiveInteger,
  parseStrictInt,
  parseDoneFilter,
  parseTaskQuery,
  ALLOWED_SORT_FIELDS,
};