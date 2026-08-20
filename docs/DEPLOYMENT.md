# Deployment / Развёртывание

## English

This is a reference deployment for Ubuntu 22.04+ with Node.js 22, systemd, and Nginx. Adapt paths, host names, TLS, user accounts, backups, and firewall rules to the target environment.

### 1. Prepare the host

Create a non-login service account and the persistent state directories. The application process needs write access only to those state directories.

```bash
sudo useradd --system --home /nonexistent --shell /usr/sbin/nologin deepagg
sudo install -d -o deepagg -g deepagg -m 0750 \
  /var/lib/deep-components-aggregator \
  /var/log/deep-components-aggregator
sudo install -d -o root -g deepagg -m 0750 /etc/deep-components-aggregator
```

### 2. Install the source and dependencies

```bash
sudo mkdir -p /opt/deep-components-aggregator
sudo rsync -a --delete ./backend/ /opt/deep-components-aggregator/backend/
sudo rsync -a --delete ./frontend/ /opt/deep-components-aggregator/frontend/
sudo chown -R root:root /opt/deep-components-aggregator

cd /opt/deep-components-aggregator/backend && sudo -u deepagg npm ci --omit=dev
cd /opt/deep-components-aggregator/frontend
sudo -u deepagg cp .env.example .env.local
# Edit .env.local and set the final public URL before building.
sudo -u deepagg npm ci
sudo -u deepagg npm run build
```

### 3. Configure secrets and data

Copy `backend/.env.example` to `/etc/deep-components-aggregator/backend.env`, set real values, and restrict the file:

```bash
sudo install -o root -g deepagg -m 0640 backend/.env.example \
  /etc/deep-components-aggregator/backend.env
sudoedit /etc/deep-components-aggregator/backend.env
```

Use a unique high-entropy value for every session/admin secret. Set `DATA_DIR=/var/lib/deep-components-aggregator`; do not keep runtime SQLite files in the source checkout. Configure the DigiKey API credentials before testing live search. Keep the configuration file, database backup, and TLS key outside Git.

Before production cutover, apply and verify the required SQL migrations in `backend/db/migrations` against the new data store. This source delivery intentionally does not contain a database dump.

### 4. Install services and proxy

Copy the example units, adjust absolute paths if needed, and load them:

```bash
sudo cp deploy/systemd/deep-components-aggregator.service.example /etc/systemd/system/deep-components-aggregator.service
sudo cp deploy/systemd/deep-components-aggregator-ui.service.example /etc/systemd/system/deep-components-aggregator-ui.service
sudo cp deploy/nginx/deep-components-aggregator.conf.example /etc/nginx/sites-available/deep-components-aggregator
sudo ln -s /etc/nginx/sites-available/deep-components-aggregator /etc/nginx/sites-enabled/deep-components-aggregator
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now deep-components-aggregator deep-components-aggregator-ui
sudo systemctl reload nginx
```

The Nginx example is intentionally HTTP-only. Add a real hostname and a certificate from your approved certificate process before exposing accounts or administration over the public internet. Keep `/api/digikey/selftest` private.

### 5. Acceptance checks

```bash
curl -fsS http://127.0.0.1:9201/api/health
curl -I http://127.0.0.1/
sudo systemctl status deep-components-aggregator deep-components-aggregator-ui --no-pager
```

Also test a DigiKey-backed search, login/session flow, a supply request, the `/admin` access policy, and an Nvidia search with category discovery. Check logs before making the site public.

---

## Русский

Это эталонный сценарий для Ubuntu 22.04+ с Node.js 22, systemd и Nginx. Пути, имена хостов, TLS, учётные записи, резервные копии и правила firewall нужно адаптировать под целевую среду.

### 1. Подготовьте сервер

Создайте сервисную учётную запись без входа и постоянные каталоги состояния. Процесс приложения должен иметь права записи только в эти каталоги.

```bash
sudo useradd --system --home /nonexistent --shell /usr/sbin/nologin deepagg
sudo install -d -o deepagg -g deepagg -m 0750 \
  /var/lib/deep-components-aggregator \
  /var/log/deep-components-aggregator
sudo install -d -o root -g deepagg -m 0750 /etc/deep-components-aggregator
```

### 2. Установите исходники и зависимости

```bash
sudo mkdir -p /opt/deep-components-aggregator
sudo rsync -a --delete ./backend/ /opt/deep-components-aggregator/backend/
sudo rsync -a --delete ./frontend/ /opt/deep-components-aggregator/frontend/
sudo chown -R root:root /opt/deep-components-aggregator

cd /opt/deep-components-aggregator/backend && sudo -u deepagg npm ci --omit=dev
cd /opt/deep-components-aggregator/frontend
sudo -u deepagg cp .env.example .env.local
# Перед сборкой укажите в .env.local финальный публичный URL.
sudo -u deepagg npm ci
sudo -u deepagg npm run build
```

### 3. Настройте секреты и данные

Скопируйте `backend/.env.example` в `/etc/deep-components-aggregator/backend.env`, задайте реальные значения и ограничьте доступ к файлу:

```bash
sudo install -o root -g deepagg -m 0640 backend/.env.example \
  /etc/deep-components-aggregator/backend.env
sudoedit /etc/deep-components-aggregator/backend.env
```

Для каждого секрета сессий и администрирования используйте отдельное криптографически стойкое значение. Укажите `DATA_DIR=/var/lib/deep-components-aggregator`; не храните рабочие SQLite-файлы в checkout исходников. До проверки живого поиска настройте учётные данные DigiKey API. Файл конфигурации, резервную копию БД и TLS-ключ держите вне Git.

До включения production-доступа примените и проверьте нужные SQL-миграции из `backend/db/migrations` в новом хранилище данных. В этой поставке намеренно нет дампа базы данных.

### 4. Установите сервисы и proxy

Скопируйте шаблоны unit-файлов, при необходимости скорректируйте абсолютные пути и загрузите их:

```bash
sudo cp deploy/systemd/deep-components-aggregator.service.example /etc/systemd/system/deep-components-aggregator.service
sudo cp deploy/systemd/deep-components-aggregator-ui.service.example /etc/systemd/system/deep-components-aggregator-ui.service
sudo cp deploy/nginx/deep-components-aggregator.conf.example /etc/nginx/sites-available/deep-components-aggregator
sudo ln -s /etc/nginx/sites-available/deep-components-aggregator /etc/nginx/sites-enabled/deep-components-aggregator
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now deep-components-aggregator deep-components-aggregator-ui
sudo systemctl reload nginx
```

Шаблон Nginx намеренно работает только по HTTP. Перед публичным размещением аккаунтов или админки добавьте реальное имя хоста и сертификат по согласованной процедуре. Маршрут `/api/digikey/selftest` должен оставаться закрытым.

### 5. Приёмочные проверки

```bash
curl -fsS http://127.0.0.1:9201/api/health
curl -I http://127.0.0.1/
sudo systemctl status deep-components-aggregator deep-components-aggregator-ui --no-pager
```

Также проверьте поиск через DigiKey, вход и сессии, создание заявки, политику доступа к `/admin` и поиск Nvidia с обнаружением категорий. До открытия сайта просмотрите логи.
