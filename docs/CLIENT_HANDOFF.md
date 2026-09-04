# Client handoff / Передача проекта

## English

The delivery consists of this public source repository, its encrypted full-site release and a recovery key delivered separately. Together they reproduce the current site on a new VPS. The public source alone is not a database backup.

Start with [Deployment](DEPLOYMENT.md). The restore preserves accounts, requests, company content and integration settings. You do not need to recreate the schema or enter every setting again. The installer uses the complete snapshot, not the public operator placeholders.

The receiving operator needs root access to a fresh Ubuntu 22.04 x86_64 VPS and the key. DNS, a trusted HTTPS certificate and third-party IP/domain restrictions must be handled for the new address. Keep the old server until the new copy is accepted.

The date, release URL and checksum are pinned in [snapshot.json](../deploy/migration/snapshot.json). Later changes require a fresh final snapshot before cutover. This delivery does not alter the old site.

Store the key privately and retain a second copy of the encrypted archive. Do not attach credentials or unencrypted databases to public issues or commit them to Git.

## Русский

Поставка состоит из открытого репозитория, зашифрованного релиза с полным сайтом и отдельного ключа восстановления. Вместе они позволяют поднять текущий сайт на новом VPS. Одни открытые исходники не заменяют копию базы.

Начните с [инструкции](DEPLOYMENT.md#русский). Восстановление сохраняет пользователей, заявки, содержимое компании и настройки интеграций. Заново создавать схему и вводить каждую настройку не нужно. Установщик использует полный снимок, а не публичные заполнители реквизитов.

Принимающему специалисту нужны root-доступ к чистому Ubuntu 22.04 x86_64 VPS и ключ. Для нового адреса отдельно настраиваются DNS, доверенный HTTPS-сертификат и ограничения IP/домена в сторонних сервисах. Старый сервер оставьте до приёмки новой копии.

Дата, ссылка и контрольная сумма зафиксированы в [snapshot.json](../deploy/migration/snapshot.json). Позднейшие изменения требуют свежего финального снимка перед переключением. Эта поставка не меняет старый сайт.

Храните ключ приватно и сохраните вторую копию зашифрованного архива. Не прикладывайте ключи сервисов и незашифрованные базы к публичным задачам и не добавляйте их в Git.
