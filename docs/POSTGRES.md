# PostgreSQL: миграция и развёртывание

Текущий демо-стенд работает на SQLite — это осознанное решение, чтобы запускать LMS без внешней инфраструктуры. В репозитории подготовлен полный контур PostgreSQL для переключения.

## Что готово

- `deploy/postgres/schema.sql` — полная схема PostgreSQL 16: все таблицы, внешние ключи, индексы, поля 2FA, файлов и платежей.
- `deploy/docker-compose.yml` — PostgreSQL 16 + Adminer + сервис миграции.
- `scripts/migrate-sqlite-to-postgres.mjs` — переносит данные из `data/lms.db` в PostgreSQL, сохраняя ID и последовательности.
- `db/pg.js` — асинхронный адаптер (`all/get/run/tx`) для следующего этапа: перевода маршрутов с SQLite на `pg`.
- `package.json` → `optionalDependencies.pg` (нужен только для миграции и PostgreSQL-режима).

## Быстрый запуск PostgreSQL

```bash
docker compose -f deploy/docker-compose.yml up -d postgres
```

Проверка:

```bash
docker compose -f deploy/docker-compose.yml ps
```

## Миграция данных

```bash
docker compose -f deploy/docker-compose.yml run --rm migrate
```

Или локально:

```bash
npm install pg
DATABASE_URL=postgres://icmc:icmc_dev_password@localhost:5432/icmc_lms \
  node scripts/migrate-sqlite-to-postgres.mjs
```

Скрипт:

1. применяет `schema.sql`;
2. очищает целевые таблицы;
3. переносит данные в порядке внешних ключей;
4. выставляет последовательности `SERIAL` по максимальным ID.

Файлы из `data/uploads` переносятся отдельно — в S3/MinIO или на диск приложения.

## Переключение приложения

Схема и адаптер готовы, но **текущий `server.js` синхронный** (SQLite). Для боевого переключения нужно:

1. заменить импорт `db` на `db/pg.js`;
2. перевести вызовы `db.prepare(...).get/all/run` на `await get/all/run` (маршруты уже `async`);
3. обернуть транзакции в `await tx(async (client) => ...)`;
4. заменить SQLite-специфичный SQL (`AUTOINCREMENT`, `INSERT OR IGNORE`, `lastInsertRowid` → `RETURNING id`);
5. прогнать интеграционные тесты на реальной PostgreSQL.

Это отдельный этап, потому что переписывание слоя доступа затрагивает все маршруты и требует нагрузочного тестирования. Демо специально оставлено рабочим на SQLite, чтобы не сломать стенд.

## Production-рекомендации

- PostgreSQL 16 managed (Yandex Managed PostgreSQL / Cloud SQL), а не локальный Docker.
- Отдельный пользователь БД с минимальными правами, SSL `sslmode=require`.
- Ежедневные бэкапы + WAL-архивирование, проверка восстановления.
- S3/MinIO для файлов и видео, подписанные URL.
- Redis/BullMQ для очередей: транскрибация, письма, вебхуки.
- Секреты в Vault/секретах платформы, не в `.env` на диске.
- Мониторинг: p95 запросов, ошибки 5xx, очередь проверки, платежи без подтверждения.
