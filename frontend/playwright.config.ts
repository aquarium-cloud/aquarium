import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:3457'
Bun.env.E2E_OWNER_PASSWORD ||= crypto.randomUUID()
if (!Bun.env.TEST_WORKER_INDEX) Bun.env.E2E_DIR = `data/e2e-${crypto.randomUUID()}`
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  globalSetup: './tests/setup.ts',
  workers: 1,
  use: { baseURL, locale: 'ru-RU', screenshot: 'only-on-failure' },
  reporter: 'list',
  webServer: {
    cwd: '..',
    command: 'target/release/aquasphere owner && target/release/aquasphere',
    url: `${baseURL}/api/recovery`,
    env: {
      APP_URL: baseURL,
      BIND_ADDR: '127.0.0.1:3457',
      DATA_DIR: Bun.env.E2E_DIR!,
      DATABASE_PATH: `${Bun.env.E2E_DIR}/test.sqlite`,
      SMTP_URL: '',
      MAIL_FROM: '',
    },
  },
})
