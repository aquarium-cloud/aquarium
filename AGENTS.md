# Aquasphere

- Из корня: `make setup`, `make dev`. Rust stable, edition 2024. В `frontend/` используйте Bun из `.bun-version`, включая `bun --bun` для CLI. Коммитьте `Cargo.lock` и `frontend/bun.lock`.
- В production Axum обслуживает `frontend/build` и `/api`. Браузер работает с API своего домена. Секреты, авторизация, почта, проверка прав и лимитов остаются в Rust.
- При изменении моделей API обновите `make types`. Файл `frontend/src/lib/generated/api.ts` генерируется через ts-rs. Каталог конфигураций клиент получает от `/api/catalog`.
- Добавляйте миграции в `backend/migrations/` отдельными SQL-файлами. Расчёт квот и запись ресурсов выполняйте в одной транзакции. Не добавляйте в Git `.env`, ключи, письма, базы, ссылки приглашений и `data/`.
- Перед отправкой: `make check`, `make lint`, `make test`, `make e2e`. Для изменений интерфейса проверяйте клавиатурную навигацию, обе темы и мобильную ширину.
