# Client handoff / Передача клиенту

## English

### Delivery contents

This repository is the source-code handoff for Deep Components Aggregator. It contains the backend, frontend, lockfiles, SQL migrations, deployment templates, configuration examples, and documentation needed to review and continue technical work.

The delivery is intentionally clean: no production database, server access, API credentials, personal data, or deployment history is bundled with it.

### First actions for a new technical owner

1. Clone the repository and read the root README, architecture, and deployment notes.
2. Create new DigiKey, mail, OAuth, and translation credentials under the new owner's control where those features are needed.
3. Build a new deployment using the example environment files; never copy secrets into the repository.
4. Prepare a new database/migration plan and a backup policy before importing any operational data.
5. Run the backend category-discovery tests and the frontend type/build checks before publishing a release.
6. Configure the final domain, TLS certificate, legal contact information, and access policy before public launch.

### Acceptance focus

At minimum, verify the health endpoint, a live DigiKey search, product detail, login/session handling, a supply request, the administrative access boundary, desktop/mobile catalog layout, and Nvidia category discovery. The expected search behavior is a complete category set, not merely the first few categories from the initial product page.

### Ownership boundary

The source is delivered as-is for the project owner. Running it in a new environment requires the new owner to supply infrastructure, supplier access, legal content, monitoring, backups, and operational credentials.

---

## Русский

### Состав передачи

Этот репозиторий — передача исходного кода Deep Components Aggregator. В нём есть backend, frontend, lockfile-файлы, SQL-миграции, шаблоны развёртывания, примеры конфигурации и документация, необходимые для технического ознакомления и дальнейшей работы.

Поставка намеренно чистая: в ней нет production-базы, доступа к серверу, API-учётных данных, персональных данных или истории развёртываний.

### Первые действия нового технического владельца

1. Клонируйте репозиторий и прочитайте корневой README, архитектуру и инструкцию по развёртыванию.
2. Создайте новые учётные данные DigiKey, почты, OAuth и перевода под контролем нового владельца, если эти функции нужны.
3. Соберите новое окружение по примерам конфигурации; никогда не копируйте секреты в репозиторий.
4. Подготовьте новый план БД/миграций и политику резервного копирования до импорта рабочих данных.
5. До публикации релиза запустите backend-тесты обнаружения категорий и frontend-проверки типов/сборки.
6. До публичного запуска настройте финальный домен, TLS-сертификат, юридические контакты и политику доступа.

### На что смотреть при приёмке

Как минимум проверьте health endpoint, живой поиск DigiKey, карточку товара, вход и сессии, создание заявки, границу доступа к админке, каталог на desktop/mobile и обнаружение категорий Nvidia. Ожидаемый результат поиска — полный набор категорий, а не несколько категорий из первой страницы товаров.

### Граница ответственности

Исходный код передаётся владельцу проекта в текущем виде. Для запуска в новом окружении новый владелец предоставляет инфраструктуру, доступ поставщика, юридический контент, мониторинг, резервное копирование и рабочие учётные данные.
