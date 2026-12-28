# Aquarium

Личный кабинет хостинга с регистрацией по приглашению. Владелец выдаёт доступ и лимиты. У каждого участника свои проекты, ресурсы и журнал событий. Сервер проверяет квоты по всем проектам аккаунта в одной транзакции.

**Тестовый режим:** создаются записи в SQLite с адресами `.msk.example`. Реальные серверы, базы данных, приложения и S3-хранилища пока не разворачиваются.

![Обзор кабинета Aquarium](docs/overview.png)

[На телефоне](docs/mobile.png) · [Светлая тема](docs/light.png) · [Плитка](docs/grid.png) · [Поиск](docs/search.png) · [Мобильный поиск](docs/search-mobile.png) · [Создание](docs/create.png) · [Ресурс](docs/resource.png) · [Пользователи](docs/access.png) · [Приглашение](docs/invite.png)

## Разработка

Нужны Rust stable с Cargo, C-компилятор для сборки SQLite, Make и Bun [1.4.5](.bun-version). Для локальной работы `.env` не нужен.

```sh
make setup
make owner
make dev
```

1. При первой настройке откройте ссылку из `data/owner-link.txt` и создайте аккаунт владельца. Ссылка секретная: до первого входа любой получивший её может стать владельцем. После регистрации файл можно удалить.
2. Откройте [localhost:5173](http://localhost:5173). В режиме разработки Vite обновляет интерфейс и передаёт `/api` в Axum на `127.0.0.1:8080`. После правок Rust перезапустите `make dev`.
3. В разделе **Пользователи → Пригласить** укажите почту и лимиты. Передайте одноразовую ссылку лично. Она действует семь дней и отображается один раз. Чтобы заменить её, отзовите приглашение и создайте новое.

`make owner` до регистрации заменяет предыдущую ссылку. После регистрации команда откажется создавать второго владельца. Регистрация проверяет совпадение адреса с приглашением. Отдельного подтверждения через почту нет.

**Управление:** `Ctrl/⌘ K` — поиск по разделам, именам и адресам, `Ctrl/⌘ B` — переключение меню. Остановленный ресурс сохраняет выделенные мощности. Уменьшение размера и удаление освобождают квоту. Диски и S3 учитываются вместе. В истории можно фильтровать события и скачать CSV.

[Вход](docs/login.png) · [Вход на телефоне](docs/login-mobile.png) · [Регистрация](docs/register.png) · [Регистрация на телефоне](docs/register-mobile.png) · [Пустой проект](docs/empty.png)

## Сборка и запуск

```sh
make build
make run
```

Запускайте из корня репозитория. Один процесс `target/release/aquarium` обслуживает `/api` и `build/` на [localhost:8080](http://localhost:8080). Для первого запуска сборки с чистой базой выполните `target/release/aquarium owner`. Если используется `.env`, проверьте, что `APP_URL` соответствует адресу в браузере.

### Docker Compose

```sh
docker compose up -d --build
docker compose exec aquarium aquarium owner
docker compose exec aquarium cat data/owner-link.txt
```

Последние две команды нужны при первой настройке. Открывайте ссылку только в доверенном терминале. Compose привязывает порт к `127.0.0.1:8080`, процесс работает от UID `10001`. Каталог `/app/data` хранится в именованном томе. Это отдельная база от локального `data/`. Удаление тома уничтожит данные.

Для внешнего доступа настройте HTTPS на обратном прокси, передайте публичный `APP_URL` и закройте прямой доступ к порту API. Прокси должен сохранять `Origin`. Если задаёте `TRUSTED_PROXY_IP`, прокси должен заменять `X-Real-IP` реальным адресом клиента.

### Настройки и данные

Пример — [.env.example](.env.example). Значения окружения имеют приоритет.

| Переменная | Назначение |
|---|---|
| `APP_URL` | Адрес кабинета с протоколом и портом, без пути. По умолчанию `http://localhost:8080`, для `make dev` и локального `make owner` — `http://localhost:5173`. Внешний адрес требует HTTPS. |
| `BIND_ADDR` | Адрес прослушивания Axum, по умолчанию `127.0.0.1:8080`. В контейнере `0.0.0.0:8080`. |
| `DATA_DIR` | Закрытый каталог базы, ссылки владельца и локальной почты. По умолчанию `data`. |
| `DATABASE_PATH` | Путь к файлу SQLite. По умолчанию `DATA_DIR/aquarium.sqlite`. Для нестандартного пути заранее создайте каталог с ограниченным доступом. |
| `SMTP_URL`, `MAIL_FROM` | Указываются вместе. Например, `smtps://user:password@smtp.example.org:465` и `Aquarium <noreply@example.org>`. |
| `TRUSTED_PROXY_IP` | IP непосредственно подключённого доверенного прокси. Без него сервер использует адрес соединения для ограничения запросов. |

Пароли хранятся как хеши Argon2id. Сессии действуют до семи дней; cookie имеет `HttpOnly`, `SameSite=Lax` и `Secure` для HTTPS. Ссылка сброса пароля одноразовая, действует 30 минут. Сброс завершает все сессии. Без SMTP на localhost письма сохраняются в `data/mail`, для внешнего адреса восстановление отключено.

**Переход с LuL Host:** используется новая схема SQLx. Прежняя база Drizzle/Better Auth не импортируется. Сохраните резервную копию старой базы отдельно. Для текущей базы SQLite с WAL используйте SQLite Backup API или `.backup`, не копируйте один файл открытой базы.

## Устройство репозитория

Cargo workspace и SvelteKit используют общий корень. `cargo run` запускает `aquarium`, `cargo test --workspace` проверяет все крейты.

- [`crates/aquarium`](crates/aquarium/) — запуск и конфигурация, HTTP API на Axum, авторизация, права доступа и почта.
- [`crates/aquarium-core`](crates/aquarium-core/) — модели, команды, каталог и расчёт квот. Не зависит от Axum и SQLx.
- [`crates/aquarium-db`](crates/aquarium-db/) — подключение к SQLite через SQLx, запросы и транзакции. [Миграции](crates/aquarium-db/migrations/) применяются при запуске.
- [`src`](src/) и [`static`](static/) — Svelte 5, SvelteKit, TypeScript, Tailwind CSS, Bits UI. Интерфейс собирается через `adapter-static` в SPA. JavaScript на сервере в production не нужен.
- [`src/lib/generated/api.ts`](src/lib/generated/api.ts) — типы из Rust через `ts-rs`. После изменения моделей выполните `make types`. Тарифы и лимиты доступны через `/api/catalog`.
- [`tests/unit`](tests/unit/) — модульные тесты Bun. [`tests/e2e`](tests/e2e/) — Playwright и axe. Сквозные тесты используют отдельный каталог `data/e2e-…`, поднимают release-сборку на `127.0.0.1:3457` и создают тестового владельца.

| Команда | Действие |
|---|---|
| `make check` | Сверка типов API, Cargo и `svelte-check` |
| `make fmt` / `make lint` | Форматирование / проверка Rust и интерфейса |
| `make test` | Тесты Rust и Bun |
| `bun run browser:install --only-shell` | Установка Chromium для первого запуска Playwright |
| `make e2e` | Сборка и сквозные проверки, включая доступность |

[GitLab CI](.gitlab-ci.yml) проверяет обе части, запускает браузерные тесты и собирает образ. Для последнего этапа нужен runner с Docker-in-Docker и общим каталогом TLS-сертификатов `/certs/client`. Публикация и деплой не выполняются.

## Оформление

Исходный дизайн LuL Host перенесён на Svelte. Боковое меню адаптировано по [BeUI](https://beui.dev/) ([лицензия](LICENSE-BeUI)). В основе рисунка фона и эффектов — [Mint Chrome Ribbons](https://21st.dev/community/gradients/mint-chrome-ribbons-a88cd1bc-af76-4d3b-9bc6-ecd2b1151c85), [Waves Shader](https://21st.dev/community/shaders/waves-shader-ace62ee8-adc2-4e55-b53c-0df98b8c50e5), [Gradient Wave](https://21st.dev/@designali-in/components/gradient-wave), [Grid Pattern](https://21st.dev/@dillionverma/components/grid-pattern), [Pixel Trail](https://21st.dev/@danielpetho/components/pixel-trail) и [Dither Card](https://21st.dev/@ham7a311/components/dither-card). Значок проекта вдохновлён [Agent Avatar](https://21st.dev/@educalvolpz/components/agent-avatar).
