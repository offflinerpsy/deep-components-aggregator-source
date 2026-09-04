# Deep Components Aggregator

[English](#english) · [Русский](#русский)

## English

A B2B electronic-components catalog with DigiKey search, product details, accounts, supply requests and administration. The API runs on Express; the web application runs on Next.js.

### Restore the complete site

Follow the [VPS restore guide](docs/DEPLOYMENT.md). The encrypted release contains the running site: complete source trees, installed Linux dependencies, the frontend build, Node.js, SQLite databases, accounts, orders, CMS content, translations, local files and application settings.

The snapshot was taken on **4 September 2026 at 07:30 UTC**. It includes the deployed category-discovery, image and Russian-localization fixes. It is a point-in-time copy, not ongoing synchronization with the old server.

The restore command downloads the archive from this repository's release, verifies its checksum and contents, decrypts it with the separately delivered key and installs it on a fresh VPS. It rebuilds the frontend for the new address and configures Nginx, systemd and the exchange-rate/translation timers.

The repository stays public. Working credentials and customer data exist **only inside the encrypted archive**. The recovery key is not in GitHub. Cloning the source without the key does not provide access to the working site's data.

### Contents

- `backend/` — reviewable API source, integrations, database code and tests.
- `frontend/` — catalog, search, accounts, management screens, styles and assets.
- `deploy/migration/` — restore command and pinned snapshot checksum.
- `deploy/systemd/`, `deploy/nginx/` — generic configuration examples.
- `docs/` — technical documentation in English and Russian.

The encrypted snapshot is authoritative for reproducing the existing installation. Public source uses placeholders for operator details; do not overwrite restored business content with those placeholders.

### Development checks

```bash
cd backend
npm ci
node --test tests/catalog-discovery-v2.test.mjs
cd ../frontend
npm ci
npm run typecheck
npm run build
```

Local development requires environment files and a protected copy of the restored database. This delivery does not provide an empty-database bootstrap. Do not run historical ad-hoc migrations against the restored database.

[Deployment](docs/DEPLOYMENT.md) · [Architecture](docs/ARCHITECTURE.md) · [Security](docs/SECURITY.md) · [Handoff](docs/CLIENT_HANDOFF.md)

The repository is public for delivery and review, but is not open-source licensed. See [LICENSE](LICENSE).

---

## Русский

B2B-каталог электронных компонентов: поиск DigiKey, карточки товаров, личные кабинеты, заявки на поставку и административная часть. API работает на Express, веб-приложение — на Next.js.

### Восстановление полного сайта

Используйте [инструкцию для VPS](docs/DEPLOYMENT.md#русский). Зашифрованный релиз содержит работающий сайт: полные деревья исходников, установленные Linux-зависимости, сборку фронтенда, Node.js, базы SQLite, пользователей, заявки, содержимое страниц, переводы, локальные файлы и настройки приложения.

Снимок сделан **4 сентября 2026 года в 07:30 UTC**. В нём сохранены установленные исправления обнаружения категорий, изображений и русской локализации. Это копия на конкретный момент, не постоянная синхронизация со старым сервером.

Команда восстановления скачивает архив из релиза этого репозитория, проверяет контрольную сумму и содержимое, расшифровывает отдельным ключом и устанавливает сайт на чистый VPS. Затем пересобирает фронтенд под новый адрес и настраивает Nginx, systemd и таймеры курсов и переводов.

Репозиторий остаётся открытым. Рабочие ключи и клиентские данные находятся **только внутри зашифрованного архива**. Ключ восстановления в GitHub не хранится. Клонирование исходников без ключа не даёт доступа к данным рабочего сайта.

### Состав

- `backend/` — исходники API, интеграции, работа с базой и тесты.
- `frontend/` — каталог, поиск, кабинеты, управление, стили и ресурсы.
- `deploy/migration/` — команда восстановления и контрольная сумма снимка.
- `deploy/systemd/`, `deploy/nginx/` — общие примеры конфигурации.
- `docs/` — техническая документация на английском и русском.

Для воспроизведения существующего сайта используйте зашифрованный снимок. В открытых исходниках реквизиты оператора заменены заполнителями; не переносите их поверх восстановленных данных компании.

### Проверки для разработки

```bash
cd backend
npm ci
node --test tests/catalog-discovery-v2.test.mjs
cd ../frontend
npm ci
npm run typecheck
npm run build
```

Для локальной разработки нужны файлы окружения и защищённая копия восстановленной базы. Запуск с пустой базой в этой поставке не предусмотрен. Не запускайте старые разовые миграции на восстановленной базе.

[Развёртывание](docs/DEPLOYMENT.md) · [Архитектура](docs/ARCHITECTURE.md) · [Безопасность](docs/SECURITY.md) · [Передача](docs/CLIENT_HANDOFF.md)

Репозиторий открыт для передачи и просмотра, но не распространяется по open-source лицензии. См. [LICENSE](LICENSE).
