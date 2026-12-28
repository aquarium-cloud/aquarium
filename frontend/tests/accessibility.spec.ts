import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { invitation, owner, project } from './accounts'

async function checkPage(page: Page) {
  // Measure the rendered colours after the dialog and backdrop have finished fading in.
  await page.evaluate(async () => {
    await document.fonts.ready
    const transitions = document.getAnimations().filter((animation) => {
      return animation.playState === 'running' && animation.effect?.getTiming().iterations !== Infinity
    })
    await Promise.allSettled(transitions.map((animation) => animation.finished))
  })
  const { violations } = await new AxeBuilder({ page }).analyze()
  const issues = violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))
  expect(issues, page.url()).toEqual([])
}

test('Доступность: обзор, поиск и выбор размера', async ({ page }) => {
  await project(page)
  await expect(page).toHaveTitle('Обзор · Aquasphere')
  await expect(page.getByRole('link', { name: 'Aquasphere' })).toHaveText('Aquasphere')
  await checkPage(page)
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('textbox', { name: 'Поиск' })).toBeFocused()
  await checkPage(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Действия: web-production' }).click()
  await page.getByRole('menuitem', { name: 'Изменить размер' }).click()
  await expect(page.getByRole('radio', { name: /2 vCPU/ })).toBeFocused()
  await checkPage(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Светлая тема' }).click()
  await page.getByRole('button', { name: 'История событий' }).click()
  await expect(page).toHaveTitle('История событий · Aquasphere')
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(page.getByRole('button', { name: 'Поиск', exact: true })).toBeVisible()
  await checkPage(page)
})

test('Доступность: пользователи, приглашение на узком экране', async ({ page }) => {
  await owner(page.request)
  await page.goto('/access')
  await expect(page.locator('.access-list').first()).toBeVisible()
  await checkPage(page)
  await page.setViewportSize({ width: 320, height: 640 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByRole('button', { name: 'Пригласить' }).click()
  await expect(page.getByLabel('Электронная почта')).toBeFocused()
  await checkPage(page)
})

test('Доступность: вход и регистрация', async ({ page }) => {
  await page.goto('/login')
  await expect(page).toHaveTitle('Вход в аккаунт · Aquasphere')
  await expect(page.getByRole('link', { name: 'Открыть демопроект' })).toHaveCount(0)
  await checkPage(page)
  await page.locator('.auth-footer').getByRole('link', { name: 'Ввести код' }).click()
  await expect(page).toHaveTitle('Приглашение · Aquasphere')
  await checkPage(page)
  await page.getByLabel('Ссылка или код приглашения').fill('z'.repeat(43))
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await expect(page.getByRole('alert')).toContainText('Ссылка не действует')
  await expect(page.locator('[name=password]')).toHaveCount(0)
  const code = await invitation('accessibility@example.com')
  await page.getByLabel('Ссылка или код приглашения').fill(`/register#${code}`)
  await page.getByRole('button', { name: 'Продолжить' }).click()
  await expect(page).toHaveTitle('Создать аккаунт · Aquasphere')
  await checkPage(page)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.getByRole('link', { name: 'Открыть демопроект' })).toHaveCount(0)
  const login = page.locator('.auth-footer').getByRole('link', { name: 'Войти' })
  await login.scrollIntoViewIfNeeded()
  await expect(login).toBeInViewport({ ratio: 1 })
  const reveal = page.getByRole('button', { name: 'Показать пароль' })
  await reveal.hover()
  await page.mouse.down()
  const offset = await reveal.evaluate((button) => {
    const eye = button.getBoundingClientRect()
    const field = button.parentElement!.getBoundingClientRect()
    return Math.abs(eye.top + eye.height / 2 - (field.top + field.height / 2))
  })
  await page.mouse.up()
  expect(offset).toBeLessThan(1)
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveAttribute('type', 'text')
  await login.click()
  await expect(page).toHaveTitle('Вход в аккаунт · Aquasphere')
})
