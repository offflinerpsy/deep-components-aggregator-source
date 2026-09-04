# Security and public-repository scope / Безопасность и границы публичного репозитория

## English

The Git tree contains source and restore tooling, not plaintext production credentials or databases. The full-site release is a GnuPG AES-256 encrypted archive with integrity protection. Its randomly generated recovery key is delivered separately, never stored in GitHub. The decrypted snapshot is confidential: it contains working credentials, customer data and original host configuration.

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

В дереве Git находятся исходники и средства восстановления, но нет незашифрованных рабочих ключей и баз. Полный снимок приложен к релизу как архив GnuPG с шифрованием AES-256 и проверкой целостности. Случайный ключ восстановления передаётся отдельно, не через GitHub. Расшифрованный снимок конфиденциален: он содержит рабочие ключи, клиентские данные и исходную конфигурацию сервера.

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
