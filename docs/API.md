# API ICMC COSMODROM LMS

Базовый URL: `http://127.0.0.1:4310`. Формат — JSON (`Content-Type: application/json`).  
Аутентификация — HttpOnly cookie `lms_session`, устанавливается `POST /api/auth/login`.

Ошибки:

```json
{ "error": "Текст ошибки", "code": "INSUFFICIENT_CREDITS" }
```

Коды: `400` — неверные данные, `401` — нет сессии, `402` — нет доступа к курсу / недостаточно средств, `403` — нет прав, `404` — не найдено, `409` — конфликт, `429` — закончились попытки теста, `500` — ошибка сервера.

---

## Аутентификация и профиль

### `POST /api/auth/register`
```json
{ "name": "Иван Соколов", "email": "ivan@example.ru", "password": "demo12345" }
```
Создаёт студента, начисляет 30 000 ₡, устанавливает сессию. `201`.

### `POST /api/auth/login`
```json
{ "email": "ivan@icmc.ru", "password": "demo1234" }
```
`200` → `{ "user": { ... } }`. При блокировке — `403 BLOCKED`.

### `POST /api/auth/logout`
Сбрасывает cookie.

### 2FA
- `GET /api/2fa` → `{ enabled, recoveryCount, required }`
- `POST /api/2fa/setup` → `{ secret, otpauth }`
- `POST /api/2fa/enable` → `{ code }` → `{ enabled, recoveryCodes[] }`
- `POST /api/2fa/disable` → `{ password, code }`
- `POST /api/2fa/recovery` → `{ code }` → новые резервные коды

Если 2FA включена, `POST /api/auth/login` возвращает `{ twoFactorRequired: true, challenge }` без cookie. Подтверждение:

```http
POST /api/auth/2fa
{ "challenge": "...", "code": "123456" }
```

### `GET /api/me`
```json
{
  "user": { "id": 1, "name": "Иван Соколов", "role": "student", "credits": 76000, "xp": 5400, "level": { "name": "Командор", "progress": 92 } },
  "counts": { "certificates": 9, "documents": 0, "unread": 3, "chats": 2, "pending": 0 }
}
```

### `PATCH /api/me`
Поля: `name`, `phone`, `company`, `position`, `city`, `bio`, `hideLeaderboard`.

### Уведомления
- `GET /api/notifications` → `{ unread, items[] }`
- `POST /api/notifications/read` → `{ id? }` (без id — прочитать все)

---

## Каталог и покупки

### `GET /api/catalog`
Возвращает программу MBA с модулями, отдельные курсы, категории и статистику. Для каждого курса — статус зачисления и прогресс.

### `GET /api/courses/:slug`
Карточка курса: модули, уроки, автор, программа, доступ, кэшбэк.

### `GET /api/programs/:slug`
Программа и входящие курсы.

### `POST /api/courses/:id/purchase`
```json
{ "cohortId": 2 }
```
Списывает стоимость с бонусного счёта, создаёт зачисление, договор и согласие, добавляет в чат курса.  
`402 INSUFFICIENT_CREDITS`, если баланса не хватает.

### `POST /api/programs/:id/purchase`
Покупает программу и открывает все входящие модули.

### `GET /api/my`
Мои курсы и программы: прогресс, оценки, кэшбэк, следующий урок.

---

## Обучение

### `GET /api/learn/:slug`
Структура курса для плеера: модули, уроки, блокировки, статусы заданий и тестов.

### `GET /api/lessons/:id`
Содержимое урока. Тест возвращается **без правильных ответов**.

### `POST /api/lessons/:id/complete`
Для видео/текста — без тела. Для урока с тестом:

```json
{
  "answers": [
    { "id": "q1", "value": 1 },
    { "id": "q2", "value": [0, 1, 2] },
    { "id": "q3", "value": "Развёрнутый ответ" }
  ]
}
```

Ответ:

```json
{
  "passed": true,
  "score": 88,
  "attemptsLeft": 2,
  "completed": true,
  "courseProgress": { "progress": 100, "status": "completed", "grade": 5 }
}
```

### `POST /api/lessons/:id/submit`
```json
{ "text": "Описание проекта…", "fileIds": [12, 13] }
```
Создаёт работу в статусе `pending`, привязывает загруженные файлы. Урок закрывается после проверки преподавателем.

### Файлы
- `POST /api/teacher/lessons/:id/files` — материал урока (raw body, заголовок `X-File-Name`, до 20 МБ).
- `DELETE /api/teacher/files/:id`.
- `POST /api/lessons/:id/files` — файл студента к заданию (raw body).
- `GET /api/files/:id` — скачивание с проверкой доступа.
- `GET /api/teacher/lessons/:id` → `files[]`, `GET /api/lessons/:id` → `attachments[]`, `submission.files[]`.

Допустимые форматы: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, MD, CSV, PNG/JPG, WEBP, ZIP. Проверяется сигнатура файла.

---

## Бонусы, дашборд, геймификация

- `GET /api/wallet` → баланс, суммы, 60 последних операций.
- `POST /api/wallet/topup` → `{ "amount": 50000 }` (демо-платёж, 1 000–1 000 000 ₡).
- `POST /api/payments/robokassa` → `{ "amount": 5000 }` → `{ paymentUrl, paymentId, test }`; требует ключей `.env`.
- `POST /api/payments/robokassa/result` — публичный ResultURL Robokassa (form-urlencoded, подпись MD5, ответ `OK{InvId}`).
- `GET /api/payments/:id` — статус платежа владельца/админа.
- `GET /api/dashboard` → статистика, курсы, программа, активность за 7 дней, достижения, топ-5, события.
- `GET /api/achievements` → все бейджи и статус получения.
- `GET /api/leaderboard` → топ-20 и позиция текущего пользователя.
- `GET /api/calendar` → вебинары, дедлайны, флаг `canCreate`.

---

## CRM менеджера

Доступ: роль `manager` работает со своими клиентами; `admin` и `superadmin` видят CRM всех менеджеров и могут вести документы, счета и чаты.

- `GET /api/manager` → клиенты, документы, счета, студенты для привязки, менеджеры, профиль подписи/печати и статистика.
- `POST /api/manager/clients`, `PATCH /api/manager/clients/:id`, `DELETE /api/manager/clients/:id` — простая CRM; поле `programId` задаёт программу клиента. В `GET /api/manager` клиенты содержат `bonusPaid`, `bonusBalance`, `bonusPurchases`, `hasSurvey` и `segmentLabel`.
- `GET /api/manager/clients/:id/curator-card` — карточка куратора для привязанного студента: анкета, сегмент, бизнес-анализ, бизнес-задача, рекомендации и оплата бонусами.
- `POST /api/manager/documents` — загрузка договора или спецификации (query: `clientId`, `type`, `parentId`, `title`, `number`; raw PDF/DOC/DOCX).
- `POST /api/manager/invoices` → `{ clientId, amount, dueDate, title, number }` — выставление счёта.
- `POST /api/manager/documents/:id/sign` — подпись договора, спецификации или счёта загруженными подписью и печатью.
- `POST /api/manager/invoices/:id/pay` — отметить счёт оплаченным.
- `POST /api/manager/settings/signature` и `/stamp` — загрузка PNG/JPG подписи руководителя и печати.
- Чат с клиентом использует существующие `POST /api/chats/personal` и `POST /api/chats/:id/messages`.

---

## Чаты

- `GET /api/chats` → чаты, последнее сообщение, unread, контакты преподавателей.
- `GET /api/chats/:id/messages` → история; отмечает чат прочитанным.
- `POST /api/chats/:id/messages` → `{ "text": "…" }`.
- `POST /api/chats/:id/read`.
- `POST /api/chats/personal` → `{ "userId": 7 }` — создать/найти личный чат.

## Экспертиза

- `GET /api/expert` — кабинет эксперта: закреплённые курсы, очередь работ, статистика, события.
- `GET /api/teacher/submissions` — для эксперта возвращает работы только закреплённых курсов.
- `POST /api/teacher/submissions/:id/review` — оценка или возврат на доработку; эксперту доступны только его курсы.
- `GET /api/admin/courses/:id/experts` — назначенные и доступные эксперты.
- `POST /api/admin/courses/:id/experts` — `{ expertId, action: "add" | "remove" }`.

Роль `expert` назначается администратором в разделе «Пользователи». Эксперт не может менять структуру курса, но видит материалы закреплённых курсов и проверяет работы.

## Бизнес-карточки

- `GET /api/networking?role=all|students|teachers|experts` → `{ viewer, cards[], matches[], stats }`.
  Карточка содержит имя, роль, город, должность, компанию, био, теги курсов, число общих курсов, XP и уровень.
- `POST /api/networking/swipe` → `{ "targetId": 4, "action": "like" }` или `action: "skip"`.
  При взаимной симпатии возвращает `{ match: { id, chatId, matchedAt, user } }`, создаёт мэтч и личный чат.

---

## Программы (админ)

- `GET /api/admin/programs` — список программ, количество модулей, студентов и выручка.
- `POST /api/admin/programs` — создать программу (создаётся в статусе `draft`).
- `GET /api/admin/programs/:id` — программа, модули по порядку и все доступные курсы.
- `PATCH /api/admin/programs/:id` — название, slug, описание, цена, часы, цвет, статус.
- `PATCH /api/admin/programs/:id/courses` — `{ "courseIds": [3, 1, 2] }`; порядок курсов = порядок модулей.
- `GET /api/programs/:slug` — публичная программа; черновик доступен только администратору.

Опубликовать программу без курсов нельзя. Курсы можно добавлять, убирать и менять их порядок.

## Документы и верификация

- `GET /api/documents` → сертификаты и документы на подпись.
- `GET /api/documents/:id` → HTML-документ.
- `POST /api/documents/:id/sign` → `{ "code": "4821" }`; сохраняет время, IP и SHA-256.
- `GET /api/certificates/:id` → данные для печати.
- `GET /api/verify/:number` — **публичный**; возвращает ФИО с маскировкой, программу, дату и статус.
- `POST /api/documents/:id/signed-file` — загрузка подписанного PDF (raw body).
- `POST /api/documents/:id/edo` — отправить документ во внешний ЭДО (нужны `EDO_*`).
- `POST /api/edo/callback` — вебхук ЭДО с HMAC-подписью `X-EDO-Signature`; принимает `signedFileBase64`.

---

## Преподаватель

Роли: `teacher`, `admin`, `superadmin`.

| Метод | Назначение |
|---|---|
| `GET /api/teacher` | Обзор: курсы, студенты, очередь, средняя оценка |
| `GET /api/teacher/courses/:id` | Курс с модулями, уроками и студентами |
| `POST /api/teacher/courses` | Создать черновик курса; админ может передать `authorId` |
| `PATCH /api/teacher/courses/:id` | Обновить настройки; админ может менять `authorId` |
| `POST /api/teacher/courses/:id/publish` | Опубликовать |
| `POST /api/teacher/courses/:id/modules` | Добавить модуль |
| `DELETE /api/teacher/modules/:id` | Удалить модуль |
| `POST /api/teacher/modules/:id/lessons` | Добавить урок |
| `GET /api/teacher/lessons/:id` | Полный урок для конструктора (включая ответы теста) |
| `PATCH/DELETE /api/teacher/lessons/:id` | Редактировать/удалить урок |
| `GET /api/teacher/submissions` | Очередь работ (`?status=pending`) |
| `POST /api/teacher/submissions/:id/review` | Оценка или доработка |
| `GET /api/teacher/gradebook/:courseId` | Журнал |
| `GET /api/teacher/gradebook/:courseId/export` | CSV |
| `POST /api/events` | Создать вебинар/дедлайн |

Пример проверки:

```json
{ "grade": 5, "feedback": "Сильная работа…", "action": "grade" }
```
`action: "revision"` возвращает работу без оценки.

Создание/редактирование урока (`POST /api/teacher/modules/:id/lessons`, `PATCH /api/teacher/lessons/:id`):

```json
{
  "title": "Анализ стейкхолдеров",
  "kind": "video",
  "duration": 20,
  "summary": "Практический урок",
  "isFree": false,
  "videoUrl": "https://www.youtube.com/watch?v=…",
  "content": [
    { "t": "h", "text": "Карта влияния" },
    { "t": "p", "text": "Первый абзац." },
    { "t": "list", "items": ["Кто решает", "Кто влияет", "Кто рискует"] },
    { "t": "quote", "text": "Стратегия без стейкхолдеров — презентация.", "author": "ICMC" },
    { "t": "note", "title": "Важно", "text": "Заполните шаблон до вебинара." },
    { "t": "link", "title": "Шаблон карты", "url": "https://example.com/map", "text": "Скачать" }
  ],
  "test": {
    "passScore": 70,
    "attempts": 3,
    "timeLimit": 15,
    "showAnswers": true,
    "questions": [
      { "id": "q1", "type": "single", "q": "Вопрос?", "options": ["A", "B"], "answer": 1, "explanation": "B", "points": 1 },
      { "id": "q2", "type": "multiple", "q": "Выберите всё", "options": ["A", "B", "C"], "answer": [0, 2], "points": 2 },
      { "id": "q3", "type": "text", "q": "Опишите вывод", "answer": "" }
    ]
  },
  "assignment": {
    "prompt": "Составьте карту стейкхолдеров",
    "criteria": ["Полнота", "Риски", "Стратегия"],
    "maxScore": 100,
    "minWords": 200,
    "deadlineDays": 14
  }
}
```

`contentText` (абзацы через пустую строку) поддерживается как упрощённый fallback.  
`test: null` и `assignment: null` удаляют тест/задание. `videoUrl: ""` убирает видео.

---

## Администратор

Роли: `admin`, `superadmin`.

| Метод | Назначение |
|---|---|
| `GET /api/admin` | KPI, курсы, финансы по месяцам, новые пользователи |
| `GET /api/admin/courses` | Все курсы: автор, программа, уроки, студенты, статус |
| `POST /api/admin/courses/:id/status` | `{ status: "published" \| "draft" \| "archived" }` |
| `GET /api/admin/users?search=&role=` | Пользователи |
| `PATCH /api/admin/users/:id` | `{ role, status, blockReason }` |
| `GET /api/admin/finance` | Операции и остатки |
| `GET /api/admin/audit` | Журнал действий |
| `GET /api/admin/cohorts` | Когорты, курсы, преподаватели |
| `POST /api/admin/cohorts` | Создать когорту |
| `POST /api/admin/cohorts/:id/students` | `{ "userId": 5 }` |
| `POST /api/admin/diplomas` | `{ userId, programId, grade }` — ручная выдача |

Публичный `GET /api/public` — счётчики для страницы входа.

---

## Пример запроса

```bash
curl -c cookies.txt -H "Content-Type: application/json" \
  -d '{"email":"ivan@icmc.ru","password":"demo1234"}' \
  http://127.0.0.1:4310/api/auth/login

curl -b cookies.txt http://127.0.0.1:4310/api/dashboard
```

> OpenAPI/Swagger-спецификация — следующий шаг для production-контура.
