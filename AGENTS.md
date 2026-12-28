# LuL Host · backend

- Единственный рантайм JavaScript и менеджер пакетов — Bun. Версия указана в `.bun-version` и `package.json`. Node.js, npm, npx, pnpm и Yarn не используем.
- Установка: `bun install --frozen-lockfile`. Зависимости меняем через `bun add` и `bun remove`, коммитим `bun.lock`. Внешние CLI запускаем через `bun --bun` или `bunx --bun`.
- Проверки: `bun check`, `bun run db:check`, `bun run test`, `bun run build`. Для тестов используем `bun:test` и SQLite в памяти.
- Репозиторий содержит только API. Публичные типы, конфигурации и названия в `shared/` должны быть пригодны для браузера. После их изменения синхронизируйте `lul-host/frontend` и `lul-host/landing` командой `bun run contract:sync` в каждом репозитории.
- Изменения схемы оформляйте новыми миграциями Drizzle. Не коммитьте `.env`, ключи, письма, базы, резервные копии или `data/`.
