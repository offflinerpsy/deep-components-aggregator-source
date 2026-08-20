# Architecture / Архитектура

## English

### Components

| Area | Technology | Responsibility |
| --- | --- | --- |
| `backend/` | Node.js, Express, SQLite | API, supplier integration, catalog search, accounts, supply requests, sessions, administration, and server-side localization. |
| `frontend/` | Next.js, React, TypeScript | Public catalog interface, search suggestions, product views, account and manager interfaces. |
| DigiKey | Official API | Live product data, stock, prices, images, and category information. |
| Nginx | Reverse proxy | Public entry point, TLS termination, and routing to the API or web client. |

### Request flow

1. The browser sends catalog and account requests to the public application.
2. Nginx forwards `/api`, `/auth`, and `/admin` routes to Express on port 9201; other routes go to Next.js on port 3000.
3. The backend requests supplier data only through the configured DigiKey integration and stores application state in the configured data directory.
4. The frontend renders the returned data and keeps its own routes free of supplier credentials.

### Category discovery

Supplier responses can span more than one page. The backend starts with the visible search page and continues category discovery in the background. The scanner respects DigiKey's `offset + limit <= 300` request window, uses a partial final page when required, and only resumes a coherent checkpoint. The search UI requests the normal 24-row discovery entry point, displays a compact list of products, and waits for the category set to complete.

### Data boundaries

The repository includes code and SQL migrations, not production state. Keep SQLite files, session storage, caches, generated translations, diagnostics, and uploads in a writable directory outside the checkout. A migration plan and any import data should be managed by the deployment owner.

---

## Русский

### Компоненты

| Область | Технологии | Ответственность |
| --- | --- | --- |
| `backend/` | Node.js, Express, SQLite | API, интеграция с поставщиком, поиск по каталогу, аккаунты, заявки на поставку, сессии, администрирование и серверная локализация. |
| `frontend/` | Next.js, React, TypeScript | Публичный каталог, поисковые подсказки, карточки товаров, интерфейсы клиента и менеджера. |
| DigiKey | Официальный API | Актуальные данные о товарах, наличии, ценах, изображениях и категориях. |
| Nginx | Reverse proxy | Публичная точка входа, завершение TLS и маршрутизация к API или веб-клиенту. |

### Поток запроса

1. Браузер отправляет запросы каталога и аккаунта в публичное приложение.
2. Nginx направляет маршруты `/api`, `/auth` и `/admin` в Express на порт 9201; остальные маршруты — в Next.js на порт 3000.
3. Backend получает данные поставщика только через настроенную интеграцию DigiKey и хранит состояние приложения в заданном каталоге данных.
4. Frontend отображает ответ и не содержит учётных данных поставщика.

### Обнаружение категорий

Ответ поставщика может занимать несколько страниц. Backend начинает с видимой страницы поиска и продолжает поиск категорий в фоне. Сканер соблюдает ограничение DigiKey `offset + limit <= 300`, при необходимости делает последний частичный запрос и возобновляет работу только из согласованной контрольной точки. Интерфейс поиска использует стандартный вход на 24 строки, показывает компактный список товаров и ждёт завершения списка категорий.

### Границы данных

В репозиторий входят код и SQL-миграции, но не production-состояние. Файлы SQLite, хранилище сессий, кэш, сгенерированные переводы, диагностику и загрузки храните в доступном на запись каталоге вне checkout. План миграции и импортные данные остаются у владельца развёртывания.
