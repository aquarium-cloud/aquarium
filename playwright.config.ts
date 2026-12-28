import { defineConfig } from '@playwright/test'
import { backendDir } from './scripts/backend'

const baseURL = 'http://127.0.0.1:3457'
const apiURL = 'http://127.0.0.1:3458'
Bun.env.E2E_OWNER_PASSWORD ||= crypto.randomUUID()
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  use: { baseURL, locale: 'ru-RU', screenshot: 'only-on-failure' },
  reporter: 'list',
  webServer: [
    {
      cwd: backendDir,
      command: 'NODE_ENV=production bun tests/serve.ts',
      url: `${apiURL}/api/recovery`,
      env: {
        APP_URL: baseURL,
        API_HOST: '127.0.0.1',
        API_PORT: '3458',
        DATABASE_PATH: ':memory:',
        E2E_OWNER_PASSWORD: Bun.env.E2E_OWNER_PASSWORD,
        BETTER_AUTH_SECRET: crypto.getRandomValues(new Uint8Array(48)).toBase64(),
        SMTP_URL: '',
        MAIL_FROM: '',
      },
    },
    {
      command: 'bun run start',
      url: baseURL,
      env: { WEB_HOST: '127.0.0.1', WEB_PORT: '3457', API_URL: apiURL },
    },
  ],
})
