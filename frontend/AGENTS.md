# LuL Host · frontend

- Единственный рантайм JavaScript для разработки, сборки, тестов и веб-сервера — Bun. Версия указана в `.bun-version` и `package.json`. Node.js, npm, npx, pnpm и Yarn не используем.
- Установка: `bun install --frozen-lockfile`. Зависимости меняем через `bun add` и `bun remove`, коммитим `bun.lock`. Внешние CLI запускаем через `bun --bun` или `bunx --bun`.
- Используем `Bun.serve`, HTML-импорт, `Bun.build`, `bun check` и `bun:test`. Перед отправкой изменений запускайте `bun run build` и `bun run test`. Для сквозной проверки с API — `bun run test:e2e`.
- Не импортируйте файлы из соседнего репозитория в приложение. Каталог `shared/` генерируется командой `bun run contract:sync` из `lul-host/backend`. Вручную его не редактируйте.
- Браузер обращается к `/api` на своём домене. Секреты, SQLite и почта находятся только в backend.
