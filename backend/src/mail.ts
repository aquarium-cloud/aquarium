import { mkdir } from 'node:fs/promises'
import { createTransport } from 'nodemailer'
import { APP_NAME } from '../shared/brand'

type ResetMessage = { user: { id: string; email: string }; token: string }

export function passwordRecovery(appURL: URL) {
  const { SMTP_URL, MAIL_FROM } = Bun.env
  if (Boolean(SMTP_URL) !== Boolean(MAIL_FROM)) {
    throw new Error('Set both SMTP_URL and MAIL_FROM to enable email delivery.')
  }
  const transport = SMTP_URL ? createTransport(SMTP_URL) : null
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(appURL.hostname)
  const delivery = transport ? 'email' : local ? 'local' : 'disabled'

  async function send({ user, token }: ResetMessage) {
    // Keep the one-time token out of HTTP request URLs and access logs.
    const link = new URL('/reset-password', appURL)
    link.hash = token
    const subject = `Новый пароль для ${APP_NAME}`
    const text = `Задайте новый пароль по ссылке в течение 30 минут:\n${link.href}\n\nЕсли вы не запрашивали смену пароля, ничего делать не нужно.`
    if (transport) {
      // The public response must not wait for SMTP or reveal delivery status.
      void transport
        .sendMail({ from: MAIL_FROM, to: user.email, subject, text })
        .catch(() => console.error('Не удалось отправить письмо для восстановления пароля. Проверьте SMTP.'))
    } else if (local) {
      // Only Better Auth's server-generated user ID may determine the file name.
      if (!/^[\w-]+$/.test(user.id)) throw new Error('Invalid local mailbox ID')
      await mkdir('data/mail', { recursive: true, mode: 0o700 })
      await Bun.write(`data/mail/${user.id}.txt`, `Кому: ${user.email}\nТема: ${subject}\n\n${text}\n`, {
        mode: 0o600,
      })
    }
  }
  return { delivery, send: delivery === 'disabled' ? undefined : send }
}
