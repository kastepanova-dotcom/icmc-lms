import pg from 'pg';

// Асинхронный адаптер PostgreSQL для следующего этапа.
// Текущий демо-сервер использует SQLite; этот модуль нужен для переключения
// маршрутов на pg без изменения SQL-семантики.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30000
});

function toPgPlaceholders(sql) {
  let index = 0;
  return String(sql).replace(/\?/g, () => `$${++index}`);
}

export async function all(sql, params = []) {
  const result = await pool.query(toPgPlaceholders(sql), params);
  return result.rows;
}

export async function get(sql, params = []) {
  const result = await pool.query(toPgPlaceholders(sql), params);
  return result.rows[0] || null;
}

export async function run(sql, params = []) {
  let text = toPgPlaceholders(sql);
  if (/^\s*INSERT\s/i.test(text) && !/RETURNING/i.test(text)) text += ' RETURNING id';
  const result = await pool.query(text, params);
  return {
    changes: result.rowCount,
    lastInsertRowid: result.rows[0]?.id ?? null
  };
}

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const scoped = {
      query: (sql, params = []) => client.query(toPgPlaceholders(sql), params),
      get: async (sql, params = []) => (await client.query(toPgPlaceholders(sql), params)).rows[0] || null,
      all: async (sql, params = []) => (await client.query(toPgPlaceholders(sql), params)).rows,
      run: async (sql, params = []) => {
        let text = toPgPlaceholders(sql);
        if (/^\s*INSERT\s/i.test(text) && !/RETURNING/i.test(text)) text += ' RETURNING id';
        const result = await client.query(text, params);
        return { changes: result.rowCount, lastInsertRowid: result.rows[0]?.id ?? null };
      }
    };
    const result = await fn(scoped);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function close() {
  await pool.end();
}
