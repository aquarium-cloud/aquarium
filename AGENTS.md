# Aquarium

- Из корня: `make setup`, `make dev`. Rust stable, edition 2024. Крейты Cargo workspace находятся в `crates/`. Используйте Bun из `.bun-version`, включая `bun --bun` для CLI. Коммитьте `Cargo.lock` и `bun.lock`.
- В production Axum обслуживает `build/` и `/api`. Браузер работает с API своего домена. Секреты, авторизация, почта, проверка прав и лимитов остаются в Rust.
- При изменении моделей API выполните `make types`. Файл `src/lib/generated/api.ts` генерируется через ts-rs. Каталог конфигураций клиент получает от `/api/catalog`.
- Добавляйте миграции в `crates/aquarium-db/migrations/` отдельными SQL-файлами. Расчёт квот и запись ресурсов выполняйте в одной транзакции. Не добавляйте в Git `.env`, ключи, письма, базы, ссылки приглашений и `data/`.
- Перед отправкой: `make check`, `make lint`, `make test`, `make e2e`. Для изменений интерфейса проверяйте клавиатурную навигацию, обе темы и мобильную ширину.
