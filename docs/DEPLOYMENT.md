# Full-site VPS restore / Восстановление полного сайта

## English

### Requirements

A **fresh Ubuntu 22.04 x86_64 VPS**, root access, at least 6 GiB free disk and 4 GiB RAM for the frontend build. The snapshot includes Node.js 22.23.2, installed Linux dependencies and lockfiles. ARM and Alpine Linux are not supported.

Transfer the separately delivered `deep-agg-recovery.key` over SSH to `/root/deep-agg-recovery.key`, then run `chmod 600 /root/deep-agg-recovery.key`. Never paste the key's contents into commands, issues or chats, or commit it.

### Install on the new VPS

Replace the example URL with the new domain or IP. Do not run this on the old server.

```bash
sudo -i
apt-get update
apt-get install -y git python3 gnupg nginx openssl ca-certificates curl libstdc++6
git clone https://github.com/offflinerpsy/deep-components-aggregator-source.git /root/deep-agg-delivery
cd /root/deep-agg-delivery
python3 deploy/migration/restore.py \
  --key-file /root/deep-agg-recovery.key \
  --public-url https://parts.example.com
```

The command downloads the encrypted release pinned in `deploy/migration/snapshot.json`. No separate database import or manual assembly is needed. Existing application directories, services or other enabled Nginx sites cause it to stop without overwriting them. Re-running it is not an update procedure.

If you already transferred the archive, add `--bundle /root/deep-agg-full-site.tar.gz.gpg`. To check the archive without installing an application, use `--verify-only` instead of `--public-url`. The `--no-start` option is for isolated QA; normal VPS installations should omit it.

### Restored components

| Path | Contents |
| --- | --- |
| `/opt/deep-agg` | Complete live backend, dependencies and local assets |
| `/opt/deep-agg-frontend` | Complete live frontend, dependencies and assets; rebuilt for the new URL |
| `/opt/deep-agg-runtime` | Original Node.js and npm |
| `/var/lib/deep-agg` | Databases, sessions, content, settings, catalog/translation caches, reports and uploads |
| `/etc/deep-agg` | Environment, snapshot manifest, restore result and original host configuration |
| systemd and Nginx | API/frontend services, exchange-rate/translation timers, HTTPS proxy and diagnostic restrictions |

SQLite files are captured using the online backup API. All archived file hashes, database integrity and table counts are checked before installation. Passwords, company content and provider settings are preserved; no demo data is substituted.

Only historical backup directories, Git metadata, npm cache and the rebuildable Next.js cache are excluded. This is an application copy, not an image of the whole VPS: SSH access, unrelated services, OS logs and DNS are not transferred. Supplier-hosted images and live catalog updates still require DigiKey access; existing cached data is preserved.

### Before switching traffic

1. The installer creates a **temporary self-signed certificate** for the new address. Browsers will warn until you replace it with a trusted certificate. For a domain already pointing to the new VPS, install Certbot and obtain a certificate for that domain.
2. Check `systemctl status deep-agg deep-agg-ui nginx`, `systemctl list-timers 'deep-agg*'` and `curl -k https://127.0.0.1/api/health`.
3. Check the homepage, company details, a CMS page, login, a test supply request and DigiKey search. Category discovery is progressive; wait for a completed scan before evaluating the category count.
4. Update third-party callback URLs, allowed domains or IP restrictions where needed. The archive preserves credentials but cannot change external account settings or guarantee their future validity.
5. Permit your SSH port and public ports 80/443 in the hosting firewall. Both Node applications bind to loopback; 3000/9201 should not be exposed.
6. Orders and account changes made after the snapshot are not included. Before a later cutover, take a fresh protected snapshot or freeze writes and transfer the final database and uploads. Do not unintentionally leave two independent sites processing real orders.

### Failure and rollback

Private build logs are written to the `/var/tmp/deep-agg-restore-*` directory printed at startup. They can contain operational data; do not publish them. The result and snapshot manifest are retained under `/etc/deep-agg/`.

If restoration fails, keep traffic on the old server. The installer does not touch it. Use another fresh VPS or inspect the partial new installation before retrying; the script does not delete it for you. Keep the old server until the new copy is accepted and independently backed up.

Store the key in a password manager or separate private backup. Losing it makes this snapshot unrecoverable. Keep a separate downloaded copy of the encrypted archive too, so recovery does not depend only on GitHub.

For subsequent source builds, use `export PATH=/opt/deep-agg-runtime/bin:$PATH` and run npm as `deepagg`. Back up the database and source before upgrading dependencies. Restoration uses the saved dependency versions and does not run `npm install`.

---

## Русский

### Требования

**Чистый VPS с Ubuntu 22.04 x86_64**, root-доступ, минимум 6 ГиБ свободного диска и 4 ГиБ RAM для сборки фронтенда. В снимке есть Node.js 22.23.2, установленные Linux-зависимости и lockfile-файлы. ARM и Alpine Linux не поддерживаются.

Передайте отдельный файл `deep-agg-recovery.key` по SSH в `/root/deep-agg-recovery.key`, затем выполните `chmod 600 /root/deep-agg-recovery.key`. Не вставляйте содержимое ключа в команды, публичные задачи или чаты и не добавляйте его в Git.

### Установка на новом VPS

Замените адрес из примера новым доменом или IP. Не выполняйте установку на старом сервере.

```bash
sudo -i
apt-get update
apt-get install -y git python3 gnupg nginx openssl ca-certificates curl libstdc++6
git clone https://github.com/offflinerpsy/deep-components-aggregator-source.git /root/deep-agg-delivery
cd /root/deep-agg-delivery
python3 deploy/migration/restore.py \
  --key-file /root/deep-agg-recovery.key \
  --public-url https://parts.example.com
```

Команда скачивает зашифрованный релиз из `deploy/migration/snapshot.json`. Отдельно импортировать базу или собирать файлы по папкам не нужно. При обнаружении существующих каталогов приложения, служб или других включённых сайтов Nginx скрипт остановится без их перезаписи. Повторный запуск не используется как способ обновления.

Если архив уже передан, добавьте `--bundle /root/deep-agg-full-site.tar.gz.gpg`. Для проверки архива без установки используйте `--verify-only` вместо `--public-url`. Параметр `--no-start` нужен для изолированных тестов; при обычной установке на VPS его указывать не нужно.

### Что восстанавливается

| Путь | Содержимое |
| --- | --- |
| `/opt/deep-agg` | Полный рабочий backend, зависимости и локальные ресурсы |
| `/opt/deep-agg-frontend` | Полный рабочий frontend, зависимости и ресурсы; сборка под новый адрес |
| `/opt/deep-agg-runtime` | Исходные Node.js и npm |
| `/var/lib/deep-agg` | Базы, сессии, содержимое страниц, настройки, кэш каталога и переводов, отчёты и загрузки |
| `/etc/deep-agg` | Окружение, манифест, результат восстановления и исходная конфигурация сервера |
| systemd и Nginx | Службы API/frontend, таймеры курсов и переводов, HTTPS-прокси и ограничения диагностики |

SQLite сохраняется через штатный online backup. До установки проверяются хеши всех файлов, целостность баз и количество строк в таблицах. Пароли, содержимое компании и настройки провайдеров сохраняются; демонстрационные данные не подставляются.

Исключены только каталоги старых копий, метаданные Git, кэш npm и пересоздаваемый кэш Next.js. Это копия приложения, не образ всего VPS: SSH-доступ, посторонние службы, системные журналы и DNS не переносятся. Внешние изображения и обновления каталога по-прежнему требуют доступа к DigiKey; имеющийся кэш сохранён.

### Перед переключением трафика

1. Установщик создаёт **временный самоподписанный сертификат** под новый адрес. Браузер будет предупреждать, пока вы не замените его доверенным. Для домена, уже направленного на новый VPS, установите Certbot и получите сертификат этого домена.
2. Проверьте `systemctl status deep-agg deep-agg-ui nginx`, `systemctl list-timers 'deep-agg*'` и `curl -k https://127.0.0.1/api/health`.
3. Проверьте главную, реквизиты, CMS-страницу, вход, тестовую заявку и поиск DigiKey. Категории обнаруживаются постепенно: оценивать их количество нужно после завершения сканирования.
4. При необходимости обновите callback URL, разрешённые домены и IP в сторонних сервисах. Архив сохраняет ключи, но не меняет настройки внешних аккаунтов и не гарантирует бессрочную действительность ключей.
5. В firewall хостинга разрешите ваш SSH-порт и публичные порты 80/443. Оба Node-приложения слушают loopback; открывать 3000/9201 наружу не нужно.
6. Заявки и изменения пользователей после даты снимка в него не входят. Перед отложенным переносом нужен свежий защищённый снимок либо остановка записи и перенос финальной базы с загрузками. Не оставляйте две независимые копии случайно обрабатывать реальные заказы.

### Ошибки и откат

Закрытые журналы сборки находятся в каталоге `/var/tmp/deep-agg-restore-*`, выведенном при запуске. Они могут содержать служебные данные — не публикуйте их. Результат и манифест сохраняются в `/etc/deep-agg/`.

Если установка не завершилась, оставьте трафик на старом сервере: установщик его не меняет. Используйте другой чистый VPS либо разберите частичную установку перед повторной попыткой; автоматически удалять её скрипт не будет. Старый сервер сохраняйте до приёмки новой копии и её независимого резервного копирования.

Сохраните ключ в менеджере паролей или другой отдельной закрытой копии. Без него снимок восстановить нельзя. Сам зашифрованный архив тоже сохраните отдельно, чтобы не зависеть только от GitHub.

Для дальнейших сборок используйте `export PATH=/opt/deep-agg-runtime/bin:$PATH` и запускайте npm от `deepagg`. Перед обновлением зависимостей сохраняйте базу и исходники. Восстановление использует сохранённые версии зависимостей и не запускает `npm install`.
