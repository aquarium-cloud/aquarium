import { test, expect, type Page } from '@playwright/test'
import { backendDir } from '../scripts/backend'
import { invitation, join, owner, project } from './accounts'
import { defaults } from '../shared/cloud'

const errors: string[] = []
test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('Failed to load resource'))
      errors.push(message.text())
  })
})
test.afterEach(() => expect(errors.splice(0)).toEqual([]))

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true, level: 1 })
const menu = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true })

test('Регистрация по коду → лимиты → ресурс → история → пароль → повторный вход', async ({ page }) => {
  const token = await invitation('ivan@example.com')
  await page.goto('/')
  await expect(heading(page, 'Вход в аккаунт')).toBeVisible()
  await page.getByRole('link', { name: 'Ввести код' }).click()
  await page.getByLabel('Ссылка или код приглашения').fill(token)
  await button(page, 'Продолжить').click()
  await page.getByLabel('Имя', { exact: true }).fill('Иван')
  await page.getByLabel('Электронная почта').fill('ivan@example.com')
  await page.locator('input[name=password]').fill('new-test-password')
  await button(page, 'Создать аккаунт').click()
  await expect(page.getByRole('heading', { name: 'Создать ресурс' })).toBeVisible()
  await expect(page.locator('.meters')).toContainText('Свободно: 12 vCPU')
  await expect(button(page, 'Пользователи')).toHaveCount(0)
  await page.getByRole('link', { name: /Облачный сервер/ }).click()
  await page.getByLabel('Название ресурса').fill('qa-server')
  await expect(page.getByLabel('Регион')).toHaveCount(0)
  await expect(page.getByText('Москва')).toBeVisible()
  await page.getByLabel('Операционная система').selectOption('Debian 13')
  await page.getByRole('radio', { name: /4 vCPU/ }).check()
  await button(page, 'Создать ресурс').click()
  await expect(heading(page, 'qa-server')).toBeVisible()
  await expect(page.getByText('Debian 13')).toBeVisible()
  await button(page, 'Остановить').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Остановить' }).click()
  await expect(page.locator('.status')).toHaveText('Остановлен')
  await expect(page.locator('.pixel-icon')).toHaveAttribute('data-running', 'false')
  await button(page, 'Запустить').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Запустить' }).click()
  await expect(page.locator('.status')).toHaveText('Активен')
  await expect(page.locator('.pixel-icon')).toHaveAttribute('data-running', 'true')
  await button(page, 'Действия: qa-server').click()
  await menu(page, 'Изменить размер').click()
  await page.getByRole('radio', { name: /1 vCPU/ }).check()
  await button(page, 'Изменить размер').click()
  await expect(page.getByText('Размер S')).toBeVisible()
  await button(page, 'История событий').click()
  await expect(page.locator('tbody tr')).toHaveCount(4)
  await button(page, 'Дата').click()
  await expect(page.locator('tbody tr').first()).toContainText('Ресурс создан')
  await page.getByLabel('Найти операцию').fill('остановлен')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  const download = page.waitForEvent('download')
  await button(page, 'Скачать CSV').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('lul-host-activity.csv')
  const csv = await Bun.file(await file.path()).text()
  expect(csv).toContain('"Ресурс создан";"qa-server"')
  expect(csv).not.toContain('₽')
  await button(page, 'Настройки').click()
  await page.getByLabel('Имя', { exact: true }).fill('Иван Иванов')
  await button(page, 'Сохранить').click()
  await expect(page.getByText('Иван Иванов')).toBeVisible()
  await page.locator('[name=current]').fill('new-test-password')
  await page.locator('[name=new]').fill('next-test-password')
  await button(page, 'Изменить пароль').click()
  await expect(page.getByText(/Пароль изменён/)).toBeVisible()
  await button(page, 'Выйти').click()
  await expect(heading(page, 'Вход в аккаунт')).toBeVisible()
  await page.getByLabel('Электронная почта').fill('ivan@example.com')
  await page.locator('input[name=password]').fill('next-test-password')
  await button(page, 'Войти').click()
  await expect(page.getByRole('link', { name: /qa-server/ })).toBeVisible()
  await expect(page.locator('.meters')).toContainText('Свободно: 11 vCPU')
})

test('Фильтры, поиск, проекты, переименование и удаление', async ({ page }) => {
  const dev = await project(page)
  await expect(page.locator('tbody tr')).toHaveCount(5)
  await button(page, 'Фильтр: Все типы').click()
  await menu(page, 'Остановленные').click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await button(page, 'Плитка').click()
  await expect(page.locator('.service-card')).toHaveCount(1)
  await page.getByRole('link', { name: /dev-server/ }).click()
  await page.getByRole('link', { name: 'Обзор' }).click()
  await expect(button(page, 'Фильтр: Остановленные')).toBeVisible()
  await expect(page.locator('.service-card')).toHaveCount(1)
  await page.keyboard.press('Control+k')
  const search = page.getByPlaceholder('Поиск по ресурсам и разделам')
  await search.fill(dev.address)
  await expect(page.locator('.results .pixel-icon')).toHaveAttribute('data-running', 'false')
  await search.fill('postgres')
  await expect(page.locator('.results .pixel-icon')).toHaveAttribute('data-running', 'true')
  await page.keyboard.press('Enter')
  await expect(heading(page, 'postgres-main')).toBeVisible()
  await button(page, 'Действия: postgres-main').click()
  await menu(page, 'Переименовать').click()
  await page.getByLabel('Новое имя').fill('example-db')
  await button(page, 'Переименовать').click()
  await expect(heading(page, 'example-db')).toBeVisible()
  await button(page, 'Проект: Мой проект').click()
  await menu(page, 'Новый проект').click()
  await page.getByLabel('Название проекта').fill('QA')
  await button(page, 'Создать проект').click()
  await expect(page.getByRole('heading', { name: 'Создать ресурс' })).toBeVisible()
  await page.reload()
  await button(page, 'Проект: QA').click()
  await menu(page, 'Мой проект').click()
  await button(page, 'Список').click()
  await button(page, 'Действия: example-db').click()
  await menu(page, 'Удалить').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(4)
  await page.reload()
  await expect(page.locator('tbody tr')).toHaveCount(4)
  await button(page, 'Уведомления').click()
  await button(page, 'Прочитать все').click()
  await expect(page.locator('.bell-dot')).toHaveCount(0)
})

test('Обе темы: нейтральные фоны, однотонная кнопка создания и возврат фокуса', async ({ page }) => {
  await project(page)
  const create = button(page, 'Создать ресурс')
  const gray = /^rgb\((\d+), \1, \1\)$/
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await button(page, 'Светлая тема').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const element of [
      'body',
      '.side',
      '.account-usage',
      '.resource-table th:first-child',
      '.create-btn',
    ]) {
      await expect(page.locator(element)).toHaveCSS('background-color', gray)
    }
    await expect(page.locator('.meter i').first()).toHaveCSS('background-color', gray)
    await expect(page.locator('.nav-item[aria-current]')).toHaveCSS('color', gray)
    await expect(page.locator('.brand')).toHaveCSS('color', gray)
    const dots = await page
      .locator('.workspace')
      .evaluate((el) => getComputedStyle(el, '::before').backgroundImage)
    expect(dots).toContain('/ 0.19')
    const border = await page
      .locator('html')
      .evaluate((el) => getComputedStyle(el).getPropertyValue('--accent-line'))
    expect(border).toContain('24%')
    await create.hover()
    await expect(create).toHaveCSS('background-image', 'none')
    await expect(create).toHaveCSS('box-shadow', 'none')
    await create.click()
    await expect(menu(page, 'Облачный сервер')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(create).toBeFocused()
    await expect(create).toHaveCSS('outline-style', 'solid')
  }
})

test('Вход: фон не перехватывает нажатия и реагирует на отключение анимации', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/login')
  const card = page.locator('.auth-page')
  const wave = card.locator('.wave')
  const animations = () => wave.evaluate((el) => el.getAnimations({ subtree: true }).length)
  await expect(wave).toHaveAttribute('aria-hidden', 'true')
  await expect(wave).toHaveCSS('pointer-events', 'none')
  await card.hover({ position: { x: 255, y: 30 } })
  expect(await animations()).toBeGreaterThan(0)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(animations).toBe(0)
  await card.hover({ position: { x: 215, y: 60 } })
  expect(await animations()).toBe(0)
  await page.getByLabel('Электронная почта').click()
  await expect(page.getByLabel('Электронная почта')).toBeFocused()
})

test('Боковое меню: наведение не залипает между группами, фокус виден с клавиатуры', async ({ page }) => {
  await project(page)
  const nav = page.getByRole('navigation')
  const servers = nav.getByRole('button', { name: /Серверы/ })
  const hovered = nav.getByRole('listitem').filter({ has: page.locator('[data-slot="hover-pill"]') })
  await servers.click()
  await expect(servers).toHaveCSS('outline-style', 'none')
  await nav.getByRole('button', { name: /Приложения/ }).hover()
  await expect(hovered).toContainText('Приложения')
  await button(page, 'История событий').hover()
  await expect(hovered).toHaveCount(1)
  await expect(hovered).toContainText('История событий')
  await heading(page, 'Серверы').hover()
  await expect(hovered).toHaveCount(0)
  await expect(nav.locator('[aria-current="page"]')).toContainText('Серверы')

  await page.keyboard.press('Tab')
  await expect(nav.getByRole('button', { name: /Базы данных/ })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(servers).toBeFocused()
  await expect(servers).toHaveCSS('outline-style', 'solid')
  await expect(servers).toHaveCSS('box-shadow', 'none')
  await expect(hovered).toHaveCount(0)
})

test('Боковое меню: подсветка движется между разделами, строки и ширина меню остаются на месте', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 740 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await project(page)
  const nav = page.getByRole('navigation')
  const marker = nav.locator('.nav-indicator')
  const alignment = () =>
    marker.evaluate((el) => {
      const active = el.parentElement!.querySelector('[aria-current="page"]')!.closest('li')!
      const row = active.getBoundingClientRect()
      const mark = el.getBoundingClientRect()
      return Math.max(Math.abs(mark.top - row.top), Math.abs(mark.width - row.width))
    })
  await button(page, 'Плитка').click()
  await expect.poll(alignment).toBeLessThan(1)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

  const history = button(page, 'История событий')
  await history.hover()
  const trace = await history.evaluate(async (target: HTMLButtonElement) => {
    const nav = target.closest('nav')!
    const first = nav.querySelector('li')!
    const marker = nav.querySelector('.nav-indicator')!
    const start = marker.getBoundingClientRect().top
    const end = target.closest('li')!.getBoundingClientRect().top
    const initial = first.getBoundingClientRect().top
    const frames = []
    target.click()
    // A scroll reset once shifted every row and created a temporary scrollbar.
    for (let i = 0; i < 60; i++) {
      await new Promise(requestAnimationFrame)
      const y = marker.getBoundingClientRect().top
      frames.push({
        between: y > start + 1 && y < end - 1,
        shift: first.getBoundingClientRect().top - initial,
        overflow: nav.scrollHeight - nav.clientHeight,
      })
      if (Math.abs(y - end) < 0.1) break
    }
    return frames
  })
  expect(trace.some((frame) => frame.between)).toBe(true)
  expect(trace.every((frame) => frame.shift === 0 && frame.overflow === 0)).toBe(true)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await expect.poll(alignment).toBeLessThan(1)

  for (const name of ['Обзор', 'Настройки', 'Базы данных']) {
    await nav.getByRole('button', { name: new RegExp(name) }).click()
  }
  await expect(nav.locator('[aria-current]')).toContainText('Базы данных')
  await expect.poll(alignment).toBeLessThan(1)
  const logo = page.getByRole('link', { name: 'LuL Host' })
  const logoRatio = () => logo.evaluate((el: HTMLAnchorElement) => el.offsetWidth / el.offsetHeight)
  expect(await logoRatio()).toBeGreaterThan(3)
  await button(page, 'Переключить меню').click()
  await expect(page.locator('.side-wrapper')).toHaveCSS('width', '76px')
  await expect(logo).toBeInViewport({ ratio: 0.99 })
  expect(await logoRatio()).toBeCloseTo(1, 1)
  expect(await nav.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await button(page, 'Настройки').click()
  await expect.poll(alignment).toBeLessThan(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button(page, 'Обзор').click()
  await expect(marker).toHaveCSS('transition-duration', '0s')
  await expect.poll(alignment).toBeLessThan(1)
})

test('Быстрый поиск: поле закреплено, результаты видны целиком, стрелки прокручивают список', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const dev = await project(page)
  const trigger = page.getByRole('button', { name: /^Поиск/ })
  const dialog = page.getByRole('dialog', { name: 'Поиск' })
  const input = dialog.getByRole('textbox', { name: 'Поиск' })
  const results = dialog.locator('.results')
  for (const [width, height] of [
    [1366, 800],
    [320, 640],
    [844, 378],
  ]) {
    await page.setViewportSize({ width, height })
    await trigger.click()
    await expect(input).toBeFocused()
    await expect(dialog).toBeInViewport({ ratio: 0.99 })
    await expect(input).toHaveCSS('outline-width', '0px')
    const field = await input.boundingBox()
    const layout = await results.evaluate((list) => {
      const rows = [...list.querySelectorAll('button')]
      return {
        partialRow: list.clientHeight % rows[0].offsetHeight,
        columns: new Set(rows.map((row) => row.querySelector('.truncate')!.getBoundingClientRect().x)).size,
        overflow: list.scrollWidth - list.clientWidth,
      }
    })
    expect(layout).toEqual({ partialRow: 0, columns: 1, overflow: 0 })
    await input.press('ArrowUp')
    await expect(results.locator('.selected')).toContainText('api-gateway')
    await expect(results.locator('.selected')).toBeInViewport({ ratio: 0.99 })
    await input.press('ArrowDown')
    await expect(results.locator('.selected')).toHaveText('Обзор')
    await expect(results.getByText('Разделы')).toBeInViewport()
    await input.press('ArrowUp')
    await input.fill(dev.address)
    await expect(results.locator('.selected')).toHaveText('dev-server')
    await expect(results.getByText('Ресурсы')).toBeInViewport()
    expect(await input.boundingBox()).toEqual(field)
    if (width < 768) await dialog.getByRole('button', { name: 'Закрыть поиск' }).click()
    else await input.press('Escape')
    await expect(trigger).toBeFocused()
  }
})

test('Мобильная навигация, смена темы, история и размер S3', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await project(page)
  await button(page, 'Светлая тема').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await button(page, 'Переключить меню').click()
  await button(page, 'История событий').click()
  await expect(heading(page, 'История событий')).toBeVisible()
  await button(page, 'Следующая страница').click()
  await expect(page.locator('.pagination')).toHaveText('2 / 2')
  await button(page, 'Переключить меню').click()
  await page.getByRole('button', { name: /Хранилища S3/ }).click()
  await page.getByRole('link', { name: 'Создать ресурс' }).click()
  await page.getByLabel('Название ресурса').fill('static-files')
  await expect(page.getByRole('radio', { name: /50 ГБ/ })).toBeChecked()
  await page.getByRole('radio', { name: /100 ГБ/ }).check()
  await button(page, 'Создать ресурс').click()
  await expect(heading(page, 'static-files')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.getByRole('link', { name: 'Хранилища S3' }).click()
  await expect(heading(page, 'Хранилища S3')).toBeVisible()
})

test('Владелец приглашает друга, меняет лимит и отзывает другую ссылку', async ({ page, browser }) => {
  await owner(page.request)
  await page.goto('/')
  await button(page, 'Пользователи').click()
  const friend = 'friend@example.org'
  async function send(email: string) {
    await button(page, 'Пригласить').click()
    await page.getByLabel('Электронная почта').fill(email)
    await page.getByLabel('Ядра vCPU').fill('1')
    await button(page, 'Создать ссылку').click()
    const link = await page.getByLabel('Ссылка приглашения').inputValue()
    await button(page, 'Готово').click()
    return link
  }
  await send('revoke@example.org')
  await button(page, 'Отозвать: revoke@example.org').click()
  await button(page, 'Отозвать').click()
  await expect(page.getByText('revoke@example.org')).toHaveCount(0)
  const link = await send(friend)
  const member = await browser.newPage()
  try {
    await member.goto(link)
    await member.getByLabel('Имя', { exact: true }).fill('Друг')
    await member.getByLabel('Электронная почта').fill('incorrect@example.org')
    await member.locator('[name=password]').fill('new-test-password')
    await button(member, 'Создать аккаунт').click()
    await expect(member.getByRole('alert')).toContainText('Проверьте почту')
    await member.getByLabel('Электронная почта').fill(friend)
    await button(member, 'Создать аккаунт').click()
    await expect(member.locator('.meters')).toContainText('Свободно: 1 vCPU')
    await member.goto(new URL('/access', link).href)
    await expect(heading(member, 'Обзор')).toBeVisible()
    await member.getByRole('link', { name: /Приложение/ }).click()
    await member.getByLabel('Название ресурса').fill('frontend')
    await member.getByLabel('Среда выполнения').selectOption('Docker')
    await button(member, 'Создать ресурс').click()
    await expect(heading(member, 'frontend')).toBeVisible()
    await button(member, 'Действия: frontend').click()
    await menu(member, 'Изменить размер').click()
    await member.getByRole('radio', { name: /2 vCPU/ }).check()
    await expect(button(member, 'Изменить размер')).toBeDisabled()
    await member.keyboard.press('Escape')
    await page.reload()
    await button(page, `Лимиты: ${friend}`).click()
    await page.locator('[name=cpu]').fill('2')
    await button(page, 'Сохранить').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await member.reload()
    await button(member, 'Действия: frontend').click()
    await menu(member, 'Изменить размер').click()
    await member.getByRole('radio', { name: /2 vCPU/ }).check()
    await button(member, 'Изменить размер').click()
    await expect(member.getByText('Размер L')).toBeVisible()
  } finally {
    await member.close()
  }
})

test('Общие лимиты во втором проекте и проверка размера до создания', async ({ page }) => {
  await project(page)
  await button(page, 'Проект: Мой проект').click()
  await menu(page, 'Новый проект').click()
  await page.getByLabel('Название проекта').fill('Сайт')
  await button(page, 'Создать проект').click()
  await expect(page.locator('.meters')).toContainText('Свободно: 150 ГБ')
  await page.getByRole('link', { name: /S3-хранилище/ }).click()
  await page.getByRole('radio', { name: /500 ГБ/ }).check()
  await expect(page.getByRole('alert')).toContainText('Диск и S3')
  await expect(button(page, 'Создать ресурс')).toBeDisabled()
})

test.describe('Сенсорный экран', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  test('Меню и выход через профиль', async ({ page }) => {
    await project(page)
    await button(page, 'Переключить меню').tap()
    await page.getByRole('button', { name: /Серверы/ }).tap()
    await expect(heading(page, 'Серверы')).toBeVisible()
    await button(page, 'Переключить меню').tap()
    await expect(page.locator('[data-slot="hover-pill"]')).toHaveCount(0)
    await page.getByRole('link', { name: 'LuL Host' }).tap()
    await expect(button(page, 'Переключить меню')).toHaveAttribute('aria-expanded', 'false')
    await button(page, 'Переключить меню').tap()
    await page.getByRole('button', { name: /Меню профиля/ }).tap()
    await menu(page, 'Выйти').tap()
    await expect(heading(page, 'Вход в аккаунт')).toBeVisible()
  })
})

test('Сброс пароля: локальное письмо, завершение сеанса и одноразовая ссылка', async ({
  page,
  request,
  baseURL,
}) => {
  const email = 'recovery@example.com'
  const id = await join(request, email)
  const file = Bun.file(`${backendDir}/data/mail/${id}.txt`)
  try {
    expect((await request.get('/api/workspace')).status()).toBe(200)
    await page.goto('/login')
    await page.getByLabel('Электронная почта').fill(email)
    await page.getByRole('link', { name: 'Забыли пароль?' }).click()
    await expect(heading(page, 'Сброс пароля')).toBeVisible()
    await expect(page.getByLabel('Электронная почта')).toHaveValue(email)
    await button(page, 'Отправить ссылку').click()
    await expect(heading(page, 'Проверьте почту')).toBeVisible()
    const message = await file.text()
    expect(message).toContain('Тема: Новый пароль для LuL Host')
    const link = message.split('\n').find((line) => line.startsWith(`${baseURL}/reset-password#`))
    expect(link).toBeTruthy()
    await page.goto(link!)
    const password = page.locator('input[name=password]')
    await password.fill('after-reset-password')
    await page.locator('input[name=confirm]').fill('other-password')
    await button(page, 'Сохранить пароль').click()
    await expect(page.getByRole('alert')).toHaveText('Пароли не совпадают.')
    await page.locator('input[name=confirm]').fill('after-reset-password')
    await button(page, 'Сохранить пароль').click()
    await expect(heading(page, 'Вход в аккаунт')).toBeVisible()
    expect((await request.get('/api/workspace')).status()).toBe(401)
    const repeated = await request.post('/api/auth/reset-password', {
      headers: { Origin: baseURL! },
      data: { token: new URL(link!).hash.slice(1), newPassword: 'repeated-reset-attempt' },
    })
    expect(repeated.status()).toBe(400)
    await page.getByLabel('Электронная почта').fill(email)
    await password.fill('after-reset-password')
    await button(page, 'Войти').click()
    await expect(heading(page, 'Обзор')).toBeVisible()
    await expect(page.getByText('Анна', { exact: true })).toBeVisible()
  } finally {
    if (await file.exists()) await file.delete()
  }
})

test('API: независимые сессии, запрет подмены проекта и проверка источника', async ({
  request,
  playwright,
  baseURL,
}) => {
  const headers = { Origin: baseURL! }
  const guest = await playwright.request.newContext({ baseURL })
  try {
    expect((await request.get('/api/workspace')).status()).toBe(401)
    expect((await request.post('/api/demo', { headers })).status()).toBe(404)
    expect((await request.get('/api/access')).status()).toBe(401)
    const credentials = { email: 'closed@example.org', name: 'User', password: 'test-password' }
    expect((await request.post('/api/auth/sign-up/email', { headers, data: credentials })).ok()).toBe(false)
    expect((await request.post('/api/register', { headers, data: credentials })).status()).toBe(400)
    await join(request)
    await join(guest)
    expect((await request.get('/api/access')).status()).toBe(403)
    expect(
      (
        await request.post('/api/access/invite', {
          headers,
          data: { email: 'other@example.org', limits: defaults },
        })
      ).status(),
    ).toBe(403)
    const first = await (await request.get('/api/workspace')).json()
    const second = await (await guest.get('/api/workspace')).json()
    expect(first.project.id).not.toBe(second.project.id)
    const path = '/api/projects/' + first.project.id
    const data = { type: 'addProject', name: 'other' }
    expect((await guest.get(`/api/workspace?project=${first.project.id}`)).status()).toBe(404)
    expect((await guest.post(path, { headers, data })).status()).toBe(404)
    expect((await request.post(path, { headers: { Origin: 'https://other.invalid' }, data })).status()).toBe(
      403,
    )
    expect(
      (
        await request.post(path, { headers, data: { type: 'topup', amount: 20, key: crypto.randomUUID() } })
      ).status(),
    ).toBe(400)
    const state = await (await request.get('/api/workspace')).json()
    expect(state.resources).toHaveLength(0)
    expect(state.projects).toHaveLength(1)
    expect(state.project).not.toHaveProperty('balance')
  } finally {
    await guest.dispose()
  }
})
