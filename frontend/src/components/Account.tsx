import { useState } from 'react'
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
  const { project } = useCloud()
  const [rename, setRename] = useState(false)
  return (
    <>
      <Heading title="Настройки">
        <button className="btn outline" onClick={logout}>
          <LogOut size={16} />
          Выйти
        </button>
      </Heading>
      <div className="settings-grid">
        <EditAccount />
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
    'В обзоре выберите тип ресурса. Укажите название, платформу и размер. Справа видно, сколько места и памяти будет занято после создания.',
  ],
  [
    'Почему я не могу подключиться к серверу?',
    `Сейчас ${APP_NAME} работает в тестовом режиме. Записи ресурсов и их состояния сохраняются в кабинете. Приведённые адреса служат примерами, реальная инфраструктура не подключена.`,
  ],
  [
    'Как устроены лимиты?',
    'Хостинг бесплатный. Владелец выделяет каждому участнику ядра, память, место на диске и количество ресурсов. В обзоре показана сумма по всем проектам. Место в S3 учитывается вместе с дисками серверов и баз данных.',
  ],
  [
    'Как изменить размер?',
    'Откройте меню ресурса и выберите «Изменить размер». Изменения применятся сразу. Если свободных ресурсов не хватает, попросите владельца увеличить лимиты.',
  ],
  [
    'Что происходит при остановке или удалении?',
    'Остановленный ресурс сохраняет выделенные ему мощности. Чтобы освободить их, уменьшите размер или удалите ресурс. Отменить удаление нельзя.',
  ],
  [
    'Как разделить ресурсы по проектам?',
    'Откройте список проектов вверху страницы и выберите «Новый проект». У каждого проекта отдельная история. Чтобы сменить название, откройте «Настройки».',
  ],
  [
    'Как пригласить друга?',
    'Владелец хостинга создаёт ссылку в разделе «Пользователи» для конкретной почты. Ссылка действует семь дней и только для одной регистрации.',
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
