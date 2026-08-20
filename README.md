# Deep Components Aggregator

## English

Deep Components Aggregator is a B2B web application for finding electronic components, viewing current supplier data, and creating supply requests. It is built as two Node.js applications: an Express API and a Next.js web client.

The current integration is designed around DigiKey. Searches, product data, category discovery, availability, and images are requested from the supplier at runtime; supplier credentials and production data are deliberately not part of this repository.

### Included

- Express backend with catalog search, product details, accounts, supply-request workflow, administration routes, localization support, and automated tests.
- Next.js frontend with responsive catalog, search suggestions, category navigation, account and manager screens, and project-owned static assets.
- DigiKey category-discovery repair: a full Nvidia scan returns the complete category set instead of stopping at the supplier's 300-result request boundary.
- Deployment templates for systemd and Nginx.
- Bilingual technical documentation and safe configuration examples.

### Not included

- API keys, session secrets, SMTP credentials, OAuth credentials, TLS certificates, SSH keys, databases, cached supplier responses, logs, screenshots, and production backups.
- A production domain, server address, legal contact details, or customer data.

### Quick start

Requirements: Node.js 22 LTS, npm 10 or newer, and a DigiKey API application for live catalog requests.

```bash
# 1. Configure the backend. Keep this file outside version control.
cp backend/.env.example backend/.env

# 2. Install and start the API.
cd backend
npm ci
npm start

# 3. In a second terminal, install and start the web application.
cd ../frontend
cp .env.example .env.local
npm ci
npm run dev
```

For a local HTTP session, use `BEHIND_PROXY=0` and `SESSION_COOKIE_SECURE=0` in `backend/.env`. Do not use those values in a public deployment.

Before accepting production traffic, create the application's persistent data directory, apply the required SQLite schema/migrations for the selected deployment path, and configure DigiKey credentials. The distributed source intentionally contains no production database snapshot.

### Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Security and public-repository scope](docs/SECURITY.md)
- [Client handoff](docs/CLIENT_HANDOFF.md)

### Quality checks

```bash
cd backend
node --test tests/catalog-discovery-v2.test.mjs

cd ../frontend
npm run typecheck
npm run build
```

### License

The repository is public for delivery and review, but it is not open-source licensed. See [LICENSE](LICENSE).

---

## Русский

Deep Components Aggregator — B2B-веб-приложение для поиска электронных компонентов, просмотра актуальных данных поставщика и оформления заявок на поставку. Проект состоит из двух Node.js-приложений: API на Express и веб-клиента на Next.js.

Текущая интеграция построена вокруг DigiKey. Поиск, карточки товаров, категории, наличие и изображения запрашиваются у поставщика во время работы приложения. Учётные данные поставщика и production-данные намеренно не входят в этот репозиторий.

### Что входит

- Backend на Express: поиск по каталогу, карточки товаров, аккаунты, заявки на поставку, административные маршруты, локализация и автоматические тесты.
- Frontend на Next.js: адаптивный каталог, поисковые подсказки, навигация по категориям, кабинеты клиента и менеджера, статические ассеты проекта.
- Исправление поиска категорий DigiKey: полный поиск Nvidia возвращает весь набор категорий и не обрывается на границе 300 результатов поставщика.
- Шаблоны развёртывания для systemd и Nginx.
- Двуязычная техническая документация и безопасные примеры конфигурации.

### Чего здесь нет

- API-ключей, секретов сессий, SMTP- и OAuth-учётных данных, TLS-сертификатов, SSH-ключей, баз данных, кэша ответов поставщика, логов, скриншотов и production-бэкапов.
- Production-домена, адреса сервера, юридических контактов и клиентских данных.

### Быстрый запуск

Нужны Node.js 22 LTS, npm 10 или новее и приложение DigiKey API для запросов к живому каталогу.

```bash
# 1. Настройте backend. Этот файл не должен попадать в Git.
cp backend/.env.example backend/.env

# 2. Установите зависимости и запустите API.
cd backend
npm ci
npm start

# 3. Во втором терминале установите зависимости и запустите веб-приложение.
cd ../frontend
cp .env.example .env.local
npm ci
npm run dev
```

Для локальной HTTP-сессии укажите в `backend/.env` значения `BEHIND_PROXY=0` и `SESSION_COOKIE_SECURE=0`. В публичном развёртывании их использовать нельзя.

Перед открытием production-доступа создайте постоянный каталог данных приложения, примените нужную схему/миграции SQLite для выбранного сценария и настройте учётные данные DigiKey. В поставке нет снимка production-базы данных.

### Документация

- [Архитектура](docs/ARCHITECTURE.md)
- [Развёртывание](docs/DEPLOYMENT.md)
- [Безопасность и границы публичного репозитория](docs/SECURITY.md)
- [Передача клиенту](docs/CLIENT_HANDOFF.md)

### Проверки качества

```bash
cd backend
node --test tests/catalog-discovery-v2.test.mjs

cd ../frontend
npm run typecheck
npm run build
```

### Лицензия

Репозиторий открыт для передачи исходного кода и технического ознакомления, но не распространяется по open-source лицензии. См. [LICENSE](LICENSE).
