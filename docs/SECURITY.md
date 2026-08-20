# Security and public-repository scope / Безопасность и границы публичного репозитория

## English

This is a public source-code repository, not a production export. It contains no credentials, certificates, SSH keys, database files, supplier-response cache, user data, diagnostics, screenshots, logs, or rollback archives.

### Operator responsibilities

- Store `backend.env`, TLS private keys, DigiKey credentials, SMTP/OAuth credentials, and backups outside the repository.
- Use a unique secret for each session and administration setting. Do not reuse example values.
- Give the application account write access only to its state and log directories.
- Terminate HTTPS at Nginx or an equivalent approved edge; set secure-cookie settings for the deployed topology.
- Restrict self-test, diagnostic, and administrative routes according to the deployment policy.
- Review dependency updates and run tests before each release.

### Reporting a sensitive-data issue

Do not open a public issue with a credential or personal data. Contact the repository owner privately, revoke the exposed value immediately, remove it from Git history if it was committed, and rotate related credentials.

The public visibility of this repository does not grant a software license. See [LICENSE](../LICENSE).

---

## Русский

Это публичный репозиторий исходного кода, а не экспорт production-среды. В нём нет учётных данных, сертификатов, SSH-ключей, файлов БД, кэша ответов поставщика, пользовательских данных, диагностики, скриншотов, логов или rollback-архивов.

### Ответственность оператора

- Храните `backend.env`, закрытые TLS-ключи, данные DigiKey, SMTP/OAuth и резервные копии вне репозитория.
- Используйте отдельный секрет для каждой настройки сессий и администрирования. Не используйте значения из примера.
- Дайте сервисной учётной записи права записи только в каталоги состояния и логов.
- Завершайте HTTPS в Nginx или на эквивалентном утверждённом edge; настройте secure-cookie под фактическую схему развёртывания.
- Ограничьте маршруты самопроверки, диагностики и администрирования в соответствии с политикой развёртывания.
- Проверяйте обновления зависимостей и запускайте тесты перед каждым релизом.

### Если обнаружены чувствительные данные

Не создавайте публичную задачу с ключом или персональными данными. Напишите владельцу репозитория приватно, сразу отзовите раскрытое значение, удалите его из истории Git, если оно уже закоммичено, и замените связанные учётные данные.

Публичная видимость репозитория не предоставляет лицензию на использование ПО. См. [LICENSE](../LICENSE).
