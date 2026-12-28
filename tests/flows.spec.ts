import { test, expect, type Page } from '@playwright/test'
import { backendDir } from '../scripts/backend'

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

test('Регистрация → пополнение в форме → ресурс → биллинг → пароль → повторный вход', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Войти' }).click()
  await page.getByRole('link', { name: 'Зарегистрироваться' }).click()
  await page.getByLabel('Имя', { exact: true }).fill('Иван')
  await page.getByLabel('Электронная почта').fill('ivan@example.com')
  await page.locator('input[name=password]').fill('new-test-password')
  await button(page, 'Создать аккаунт').click()
  await expect(page.getByRole('heading', { name: 'Создать ресурс' })).toBeVisible()
  await expect(page.locator('.balance .sum')).toHaveText('0 ₽')
  await page.getByRole('link', { name: /Облачный сервер/ }).click()
  await page.getByLabel('Название ресурса').fill('qa-server')
  await page.getByLabel('Регион').selectOption('spb')
  await page.getByLabel('Операционная система').selectOption('Debian 13')
  await page.getByRole('radio', { name: /Pro/ }).check()
  await button(page, 'Пополнить баланс').click()
  await expect(page.getByLabel('Сумма, ₽')).toBeFocused()
  await expect(page.getByLabel('Сумма, ₽')).toHaveValue('60')
  await page.getByLabel('Сумма, ₽').fill('59')
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Пополнить', exact: true }),
  ).toBeDisabled()
  await page.getByLabel('Сумма, ₽').fill('250')
  await page.getByRole('button', { name: /Пополнить на 250/ }).click()
  await expect(page.getByLabel('Название ресурса')).toHaveValue('qa-server')
  await page.getByRole('button', { name: /Создать за 60/ }).click()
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
  await menu(page, 'Сменить тариф').click()
  await page.getByRole('radio', { name: /Start/ }).check()
  await button(page, 'Сменить тариф').click()
  await expect(page.getByText('Со следующего списания — Start, 15 ₽ в сутки.')).toBeVisible()
  await button(page, 'Биллинг').click()
  await expect(page.locator('.balance .sum')).toHaveText('190 ₽')
  await expect(page.locator('.expenses .sum')).toHaveText('60 ₽')
  await expect(page.locator('tbody tr')).toHaveCount(2)
  await button(page, 'Сумма').click()
  await expect(page.locator('tbody tr').first()).toContainText('-60 ₽')
  await button(page, 'Сумма').click()
  await expect(page.locator('tbody tr').first()).toContainText('+250 ₽')
  await page.getByLabel('Найти операцию').fill('qa-server')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  const download = page.waitForEvent('download')
  await button(page, 'Скачать CSV').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('lul-host-billing.csv')
  const csv = await Bun.file(await file.path()).text()
  expect(csv).toContain('"Оплата за сутки";"qa-server";"-60"')
  expect(csv).toContain('"Пополнение баланса";"Тестовое пополнение";"250"')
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
  await expect(page.locator('.balance .sum')).toHaveText('190 ₽')
})

test('Демо: фильтры, график, поиск, проекты, переименование и удаление', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('tbody tr')).toHaveCount(5)
  await button(page, 'Период: За 30 дней').click()
  await menu(page, 'За 7 дней').click()
  await expect(page.locator('.expenses .sum')).toHaveText('660 ₽')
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
  await search.fill('192.0.2.96')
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
  await page.goto('/')
  const create = button(page, 'Создать ресурс')
  const gray = /^rgb\((\d+), \1, \1\)$/
  for (const theme of ['dark', 'light']) {
    if (theme === 'light') await button(page, 'Светлая тема').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const element of ['body', '.side', '.balance', '.resource-table th:first-child', '.create-btn']) {
      await expect(page.locator(element)).toHaveCSS('background-color', gray)
    }
    await expect(page.locator('.plot .dot')).toHaveCSS('background-color', gray)
    await expect(page.locator('.nav-item[aria-current]')).toHaveCSS('color', gray)
    await expect(page.locator('.brand')).toHaveCSS('color', gray)
    for (const stop of await page.locator('.plot stop').all()) {
      await expect(stop).toHaveCSS('stop-color', gray)
    }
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

test('Баланс: фон не перехватывает нажатия и реагирует на отключение анимации', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const card = page.locator('.balance')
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
  await button(page, 'Скрыть баланс').click()
  await expect(card.locator('.sum')).toHaveText('••••• ₽')
  await button(page, 'Показать баланс').click()
  await expect(card.locator('.sum')).toHaveText('12 480 ₽')
  await button(page, 'Пополнить').click()
  await expect(page.getByLabel('Сумма, ₽')).toBeFocused()
})

test('Боковое меню: наведение не залипает между группами, фокус виден с клавиатуры', async ({ page }) => {
  await page.goto('/')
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
  await page.goto('/')
  const nav = page.getByRole('navigation')
  const marker = nav.locator('.nav-indicator')
  const alignment = () =>
    marker.evaluate((el) => {
      const active = el.parentElement!.querySelector('[aria-current="page"]')!.closest('li')!
      const row = active.getBoundingClientRect()
      const mark = el.getBoundingClientRect()
      return Math.max(Math.abs(mark.top - row.top), Math.abs(mark.width - row.width))
    })
  await button(page, 'Биллинг').click()
  await expect(heading(page, 'Биллинг')).toBeVisible()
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
  await page.goto('/')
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
    await input.fill('192.0.2.96')
    await expect(results.locator('.selected')).toHaveText('dev-server')
    await expect(results.getByText('Ресурсы')).toBeInViewport()
    expect(await input.boundingBox()).toEqual(field)
    if (width < 768) await dialog.getByRole('button', { name: 'Закрыть поиск' }).click()
    else await input.press('Escape')
    await expect(trigger).toBeFocused()
  }
})

test('Мобильная навигация, смена темы, история и тариф S3', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await button(page, 'Светлая тема').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await button(page, 'Переключить меню').click()
  await button(page, 'История событий').click()
  await expect(heading(page, 'История событий')).toBeVisible()
  await button(page, 'Следующая страница').click()
  await expect(page.locator('.pagination')).toHaveText('2 / 7')
  await button(page, 'Переключить меню').click()
  await page.getByRole('button', { name: /Хранилища S3/ }).click()
  await page.getByRole('link', { name: 'Создать ресурс' }).click()
  await page.getByLabel('Название ресурса').fill('static-files')
  await expect(page.getByRole('radio', { name: /Start/ })).toBeChecked()
  await page.getByRole('radio', { name: /Standard/ }).check()
  await page.getByRole('button', { name: /Создать за 10/ }).click()
  await expect(heading(page, 'static-files')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.getByRole('link', { name: 'Хранилища S3' }).click()
  await expect(heading(page, 'Хранилища S3')).toBeVisible()
})

test('Приложение: доплата ровно 1 ₽ и отмена смены тарифа', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Проект: Мой проект').click()
  await menu(page, 'Новый проект').click()
  await page.getByLabel('Название проекта').fill('Сайт')
  await button(page, 'Создать проект').click()
  await expect(page.locator('.balance .sum')).toHaveText('0 ₽')
  await button(page, 'Пополнить').click()
  await page.getByLabel('Сумма, ₽').fill('4')
  await button(page, 'Пополнить на 4 ₽').click()
  await expect(page.locator('.balance .sum')).toHaveText('4 ₽')
  await page.getByRole('link', { name: /Приложение/ }).click()
  await page.getByLabel('Название ресурса').fill('frontend')
  await expect(page.getByLabel('Среда выполнения')).toHaveValue('Bun 1.4')
  await page.getByLabel('Среда выполнения').selectOption('Docker')
  await button(page, 'Пополнить баланс').click()
  await expect(page.getByLabel('Сумма, ₽')).toHaveValue('1')
  await button(page, 'Пополнить на 1 ₽').click()
  await button(page, 'Создать за 5 ₽').click()
  await expect(heading(page, 'frontend')).toBeVisible()
  await expect(page.getByText('Docker')).toBeVisible()
  await button(page, 'Действия: frontend').click()
  await menu(page, 'Сменить тариф').click()
  await page.getByRole('radio', { name: /Pro/ }).check()
  await button(page, 'Сменить тариф').click()
  await expect(page.getByText('Со следующего списания — Pro, 20 ₽ в сутки.')).toBeVisible()
  await button(page, 'Действия: frontend').click()
  await menu(page, 'Сменить тариф').click()
  await page.getByRole('radio', { name: /Start/ }).check()
  await button(page, 'Отменить смену тарифа').click()
  await expect(page.getByRole('table').getByText('Смена тарифа отменена')).toBeVisible()
  await page.reload()
  await expect(heading(page, 'frontend')).toBeVisible()
  await expect(page.getByText(/Со следующего списания/)).toHaveCount(0)
  await button(page, 'Биллинг').click()
  await expect(page.locator('.balance .sum')).toHaveText('0 ₽')
  await expect(page.locator('.expenses .sum')).toHaveText('5 ₽')
  await expect(page.locator('tbody tr')).toHaveCount(3)
})

test.describe('Сенсорный экран', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  test('Выбор даты на графике и переход из меню профиля', async ({ page }) => {
    await page.goto('/')
    await page.locator('.balance').tap({ position: { x: 265, y: 40 } })
    expect(await page.locator('.wave').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
    const graph = page.getByRole('slider', { name: 'Расходы за день' })
    await graph.tap({ position: { x: 2, y: 24 } })
    await expect(graph).toHaveAttribute('aria-valuenow', '0')
    await expect(page.locator('.chart-tip')).toContainText('35 ₽')
    await button(page, 'Переключить меню').tap()
    await page.getByRole('button', { name: /Серверы/ }).tap()
    await expect(heading(page, 'Серверы')).toBeVisible()
    await button(page, 'Переключить меню').tap()
    await expect(page.locator('[data-slot="hover-pill"]')).toHaveCount(0)
    await page.getByRole('link', { name: 'LuL Host' }).tap()
    await expect(button(page, 'Переключить меню')).toHaveAttribute('aria-expanded', 'false')
    await button(page, 'Переключить меню').tap()
    await page.getByRole('button', { name: /Меню профиля/ }).tap()
    await menu(page, 'Регистрация').tap()
    await expect(heading(page, 'Создать аккаунт')).toBeVisible()
  })
})

test('Сброс пароля: локальное письмо, завершение сеанса и одноразовая ссылка', async ({
  page,
  request,
  baseURL,
}) => {
  const email = 'recovery@example.com'
  const response = await request.post('/api/auth/sign-up/email', {
    headers: { Origin: baseURL! },
    data: { email, name: 'Анна', password: 'before-reset-password' },
  })
  expect(response.ok()).toBeTruthy()
  const { user } = await response.json()
  const file = Bun.file(`${backendDir}/data/mail/${user.id}.txt`)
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
    const first = await (await request.post('/api/demo', { headers })).json()
    const second = await (await guest.post('/api/demo', { headers })).json()
    expect(first.project.id).not.toBe(second.project.id)
    const path = '/api/projects/' + first.project.id
    const data = { type: 'delete', id: first.resources[0].id }
    expect((await guest.get(`/api/workspace?project=${first.project.id}`)).status()).toBe(404)
    expect((await guest.post(path, { headers, data })).status()).toBe(404)
    expect((await request.post(path, { headers: { Origin: 'https://other.invalid' }, data })).status()).toBe(
      403,
    )
    expect(
      (
        await request.post(path, { headers, data: { type: 'topup', amount: -20, key: crypto.randomUUID() } })
      ).status(),
    ).toBe(400)
    const state = await (await request.get('/api/workspace')).json()
    expect(state.resources).toHaveLength(5)
    expect(JSON.stringify(state)).not.toContain('demo:')
  } finally {
    await guest.dispose()
  }
})
