import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, LogOut, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { APP_NAME } from '../../shared/brand'
import { errorText, logout, request, useCloud } from '@/api'
import { Heading, ProjectModal } from './Shell'
import { PasswordInput, ProjectMark } from './UI'

function EditAccount() {
  const { profile, refresh } = useCloud()
  const [name, setName] = useState(profile.name)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  return (
    <>
      <form
        className="panel form-panel stack mesh"
        onSubmit={async (e) => {
          e.preventDefault()
          setPending('name')
          try {
            await request('auth/update-user', { name: name.trim() })
            await refresh()
            toast.success('Имя сохранено')
          } catch (e) {
            toast.error(errorText(e))
          } finally {
            setPending('')
          }
        }}
      >
        <h2>Профиль</h2>
        <label className="field">
          Имя
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </label>
        <label className="field">
          Электронная почта
          <input disabled value={profile.email} />
        </label>
        <button
          className="btn primary self-start"
          disabled={!!pending || name.trim() === profile.name || !name.trim()}
        >
          Сохранить
        </button>
      </form>
      <form
        className="panel form-panel stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget,
            fields = new FormData(form)
          setPending('password')
          setError('')
          try {
            await request('auth/change-password', {
              currentPassword: fields.get('current'),
              newPassword: fields.get('new'),
              revokeOtherSessions: true,
            })
            form.reset()
            toast.success('Пароль изменён, другие сеансы завершены')
          } catch (e) {
            setError(errorText(e))
          } finally {
            setPending('')
          }
        }}
      >
        <h2>Безопасность</h2>
        <PasswordInput label="Текущий пароль" name="current" autoComplete="current-password" />
        <PasswordInput
          label="Новый пароль"
          name="new"
          placeholder="Минимум 8 символов"
          autoComplete="new-password"
        />
        {error && <p role="alert">{error}</p>}
        <button className="btn primary self-start" disabled={!!pending}>
          Изменить пароль
        </button>
      </form>
    </>
  )
}

export function Settings() {
  const { project, profile } = useCloud()
  const [rename, setRename] = useState(false)
  return (
    <>
      <Heading title="Настройки">
        {!profile.demo && (
          <button className="btn outline" onClick={logout}>
            <LogOut size={16} />
            Выйти
          </button>
        )}
      </Heading>
      <div className="settings-grid">
        {profile.demo ? (
          <section className="panel form-panel stack mesh">
            <h2>Демо-аккаунт</h2>
            <p className="muted">
              Демопроект доступен семь дней в этом браузере. В личный аккаунт его данные не переносятся.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link className="btn primary" to="/register">
                Создать аккаунт
              </Link>
              <Link className="btn outline" to="/login">
                Войти
              </Link>
            </div>
          </section>
        ) : (
          <EditAccount />
        )}
        <section className="panel form-panel stack">
          <h2 className="flex items-center gap-3">
            <ProjectMark id={project.id} />
            Текущий проект
          </h2>
          <p className="muted break-all">{project.name}</p>
          <button className="btn outline self-start" onClick={() => setRename(true)}>
            <Pencil size={15} />
            Переименовать
          </button>
        </section>
      </div>
      {rename && <ProjectModal rename onClose={() => setRename(false)} />}
    </>
  )
}

const faq = [
  [
    'Как создать первый ресурс?',
    'В разделе «Создать ресурс» выберите тип услуги. Укажите название, регион и тариф. Баланс можно пополнить прямо в форме — настройки сохранятся.',
  ],
  [
    'Почему я не могу подключиться к серверу?',
    `Сейчас ${APP_NAME} работает в тестовом режиме. Записи ресурсов и их состояния сохраняются в кабинете. Приведённые адреса служат примерами, реальная инфраструктура не подключена.`,
  ],
  [
    'Как считается стоимость?',
    'Первые сутки оплачиваются при создании, затем плата списывается каждые 24 часа. При нехватке средств ресурс останавливается. После пополнения запустите его вручную.',
  ],
  [
    'Как изменить тариф?',
    'В меню ресурса выберите «Сменить тариф». Изменения вступят в силу при следующем списании. До этого момента можно вернуться к текущему тарифу в том же меню.',
  ],
  [
    'Что происходит при остановке или удалении?',
    'При остановке новые списания прекращаются. Если снова запустить ресурс до конца оплаченных суток, повторного списания не будет. Удаление необратимо. В обоих случаях оплаченные сутки не возвращаются.',
  ],
  [
    'Как проверить расходы?',
    'В биллинге выберите период графика или найдите операцию по названию ресурса. Полная история платежей доступна в CSV. Все пополнения тестовые, настоящие деньги не используются.',
  ],
  [
    'Как разделить ресурсы по проектам?',
    'Откройте список проектов вверху страницы и выберите «Новый проект». У каждого проекта отдельный баланс и история. Чтобы сменить название, откройте «Настройки».',
  ],
  [
    'Как перейти из деморежима в свой аккаунт?',
    'Нажмите «Войти», затем «Зарегистрироваться». Данные примера останутся за пределами личного кабинета.',
  ],
]
export function Help() {
  return (
    <>
      <Heading title="Центр помощи" />
      <section className="panel faq">
        {faq.map(([title, text]) => (
          <details key={title}>
            <summary>
              {title}
              <ChevronDown size={18} />
            </summary>
            <p>{text}</p>
          </details>
        ))}
      </section>
      <p className="muted mt-6 text-sm">Быстрый поиск: Ctrl / ⌘ + K. Свернуть меню: Ctrl / ⌘ + B.</p>
    </>
  )
}
