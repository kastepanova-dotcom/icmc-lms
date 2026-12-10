# Подключение LMS к домену

> Для домена **lms2.intercmc.ru** конфиги `deploy/Caddyfile` и `deploy/nginx-lms.conf` уже заполнены. Важно: сейчас A-запись домена указывает на `176.57.64.215`, где отвечает другой сайт («EM Конструктор брифов»), а не LMS. Сначала направьте домен на сервер с LMS или настройте LMS на этом сервере.

Схема: **домен → DNS → сервер → reverse proxy (Caddy/Nginx) → Node.js на 127.0.0.1:4310**.

Сейчас демо запущено на локальной машине по `http://127.0.0.1:4310`, поэтому оно доступно только с этого компьютера. Для домена нужен публичный сервер (VPS) или проброс портов + публичный IP.

## 1. Что понадобится

- домен `lms2.intercmc.ru`;
- доступ к DNS-провайдеру домена;
- сервер с публичным IPv4 (рекомендуется Ubuntu 24.04, 2 CPU / 2 ГБ RAM);
- открытые порты **80** и **443**;
- Node.js **22+** на сервере.

## 2. DNS

Сейчас `lms2.intercmc.ru` указывает на `176.57.64.215`, но там отвечает другой сайт. Нужно либо направить A-запись на сервер с LMS, либо развернуть LMS на этом сервере.

| Тип | Имя | Значение | TTL |
|---|---|---|---|
| A | `lms2` | публичный IP сервера с LMS | 300 |

`www.lms2` сейчас **не настроен**. Если нужен, добавьте отдельную A-запись и тогда верните `www` в конфиги Caddy/Nginx. Без неё не указывайте `www` в сертификате — Let's Encrypt не выпустит сертификат.

Проверка (может занять 5–30 минут):

```bash
dig +short lms2.intercmc.ru
# должен вернуть IP сервера с LMS
```

## 3. Сервер и Node.js

```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs sqlite3 rsync
node -v   # v22.x
```

Создайте пользователя и каталог:

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin icmc
sudo mkdir -p /opt/icmc-lms
sudo chown -R icmc:icmc /opt/icmc-lms
```

## 4. Загрузите приложение

С локальной машины:

```bash
rsync -av --exclude node_modules --exclude .git \
  ./lms/ user@SERVER_IP:/tmp/icmc-lms/

ssh user@SERVER_IP
sudo rsync -av /tmp/icmc-lms/ /opt/icmc-lms/
sudo chown -R icmc:icmc /opt/icmc-lms
```

Если переносите текущую демо-базу — скопируйте `data/lms.db` и `data/uploads/`. Если нужен чистый стенд — на сервере выполните:

```bash
cd /opt/icmc-lms
sudo -u icmc node --no-warnings seed.js --reset
```

## 5. Настройте `.env`

```bash
cd /opt/icmc-lms
sudo -u icmc cp .env.example .env
sudo -u icmc nano .env
```

Минимально для домена:

```env
HOST=127.0.0.1
PORT=4310
APP_URL=https://lms2.intercmc.ru
COOKIE_SECURE=1
TRUST_PROXY=1
```

Почему так:

- `HOST=127.0.0.1` — Node слушает только localhost, наружу его закрывает proxy;
- `APP_URL` — публичный HTTPS-адрес для Robokassa, ЭДО и ссылок;
- `COOKIE_SECURE=1` — cookie сессии только по HTTPS;
- `TRUST_PROXY=1` — реальный IP клиента берётся из `X-Forwarded-For` для журнала входов.

Права:

```bash
sudo chown icmc:icmc .env
sudo chmod 600 .env
```

## 6. systemd

```bash
sudo cp /opt/icmc-lms/deploy/lms.service /etc/systemd/system/lms.service
sudo systemctl daemon-reload
sudo systemctl enable --now lms
sudo systemctl status lms --no-pager
```

Проверка, что приложение слушает localhost:

```bash
curl -I http://127.0.0.1:4310
# HTTP/1.1 200 OK
```

Логи:

```bash
journalctl -u lms -f
```

## 7. HTTPS через Caddy (рекомендуется)

Caddy сам получит и обновит сертификат Let's Encrypt.

```bash
sudo apt install -y caddy
sudo cp /opt/icmc-lms/deploy/Caddyfile /etc/caddy/Caddyfile
# В файле уже указан lms2.intercmc.ru; при другом домене:
# sudo sed -i 's/lms2\.intercmc\.ru/ВАШ_ДОМЕН/g' /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Порты 80/443 должны быть открыты. Caddy:

- сделает редирект `www` → основной домен;
- выпустит TLS-сертификат;
- проксирует запросы на `127.0.0.1:4310`;
- ограничит размер загрузки 25 МБ;
- добавит HSTS и security-заголовки.

### Вариант с Nginx

```bash
sudo apt install -y nginx certbot python3-certbot-nginx
sudo cp /opt/icmc-lms/deploy/nginx-lms.conf /etc/nginx/sites-available/icmc-lms
sudo ln -s /etc/nginx/sites-available/icmc-lms /etc/nginx/sites-enabled/icmc-lms
# В файле уже указан lms2.intercmc.ru; при другом домене:
# sudo sed -i 's/lms2\.intercmc\.ru/ВАШ_ДОМЕН/g' /etc/nginx/sites-available/icmc-lms
sudo nginx -t
sudo certbot --nginx -d lms2.intercmc.ru
sudo systemctl reload nginx
```

## 8. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

Порт `4310` **не открывайте** наружу.

## 9. Проверка

```bash
curl -I https://lms2.intercmc.ru
curl -s https://lms2.intercmc.ru/api/public
```

В браузере:

1. Откройте `https://lms2.intercmc.ru`.
2. Войдите: `ivan@icmc.ru / demo1234`.
3. Проверьте «Бизнес-карточки», загрузку файла, кабинет эксперта.
4. DevTools → Application → Cookies: у `lms_session` должен быть флаг **Secure**, `HttpOnly`, `SameSite=Lax`.

## 10. Robokassa и ЭДО

В `.env` на сервере:

```env
ROBOKASSA_MERCHANT_LOGIN=...
ROBOKASSA_PASSWORD1=...
ROBOKASSA_PASSWORD2=...
ROBOKASSA_TEST=0
```

В кабинете Robokassa:

- ResultURL: `https://lms2.intercmc.ru/api/payments/robokassa/result`
- SuccessURL: `https://lms2.intercmc.ru/api/payments/robokassa/success`
- FailURL: `https://lms2.intercmc.ru/api/payments/robokassa/fail`

Для ЭДО:

```env
EDO_PROVIDER=generic
EDO_API_URL=https://...
EDO_API_TOKEN=...
EDO_WEBHOOK_SECRET=...
```

Callback: `https://lms2.intercmc.ru/api/edo/callback`.

## 11. Обновления и бэкапы

Обновление:

```bash
rsync -av --exclude data --exclude .env ./lms/ user@SERVER:/tmp/icmc-lms/
ssh user@SERVER
sudo rsync -av /tmp/icmc-lms/ /opt/icmc-lms/
sudo chown -R icmc:icmc /opt/icmc-lms
sudo systemctl restart lms
```

Бэкап SQLite и файлов:

```bash
sudo mkdir -p /opt/icmc-lms/backups
sudo sqlite3 /opt/icmc-lms/data/lms.db \
  ".backup '/opt/icmc-lms/backups/lms-$(date +%F-%H%M).db'"
sudo tar czf /opt/icmc-lms/backups/uploads-$(date +%F).tar.gz \
  -C /opt/icmc-lms/data uploads
```

Храните бэкапы вне сервера. Для production лучше PostgreSQL + S3 — см. [POSTGRES.md](POSTGRES.md).

## 12. Частые ошибки

| Симптом | Причина | Решение |
|---|---|---|
| `502 Bad Gateway` | Node не запущен или другой порт | `systemctl status lms`, `journalctl -u lms`, проверить `PORT` |
| Сертификат не выпускается | DNS ещё не указывает на сервер / закрыты 80–443 | `dig`, `ufw status`, логи Caddy |
| `413 Request Entity Too Large` | Маленький лимит proxy | `client_max_body_size 25m` / Caddy `request_body` |
| Бесконечный редирект входа | `COOKIE_SECURE=1` на HTTP или нет `TRUST_PROXY` | для HTTPS оба флага `1`; для локального HTTP `0` |
| Не работают платежи | неверный `APP_URL` / URL в кабинете Robokassa | проверить `https://домен/api/...` |
| Сайт открывается по IP, но не по домену | DNS / `server_name` | проверить A-запись и конфиг proxy |
| Файлы не загружаются | лимит proxy или права `data/uploads` | `25m`, `chown -R icmc:icmc data` |

## 13. Если сервер — домашний Windows-ПК

Можно поставить Caddy для Windows, открыть 80/443 в роутере и настроить проброс на ПК. Но это требует публичного IP (не CGNAT) и оставляет компьютер включённым. Для стабильного production лучше VPS.

Альтернатива без публичного IP — **Cloudflare Tunnel**: домен в Cloudflare, `cloudflared` на ПК, туннель на `http://127.0.0.1:4310`. В этом случае TLS и проксирование делает Cloudflare, а `APP_URL=https://lms2.intercmc.ru`.

---

Если пришлёте **домен**, **IP сервера** и **какой proxy** (Caddy/Nginx), можно подставить точные значения в конфиги.
