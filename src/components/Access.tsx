import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Copy, Plus } from 'lucide-react'
import {
  date,
  defaults,
  dimensions,
  labels,
  maximum,
  quantity,
  type Directory,
  type Invitation,
  type Limits,
  type Member,
} from '../../shared/cloud'
import { errorText, request, useCloud } from '@/api'
import { Heading } from './Shell'
import { Modal } from './UI'

type Dialog =
  { action: 'invite' } | { action: 'edit'; member: Member } | { action: 'revoke'; invitation: Invitation }
function AccessDialog({ dialog, close, reload }: { dialog: Dialog; close: () => void; reload: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ link: string; expiresAt: number }>()
  const member = dialog.action === 'edit' ? dialog.member : undefined
  const current = member?.limits ?? defaults
  const revoking = dialog.action === 'revoke'
  const title = result
    ? 'Ссылка готова'
    : revoking
      ? 'Отозвать приглашение?'
      : member
        ? 'Изменить лимиты'
        : 'Пригласить друга'
  const description = result
    ? `Передайте ссылку лично. Она действует до ${date(result.expiresAt, true)} и показывается только сейчас.`
    : revoking
      ? `По ссылке для ${dialog.invitation.email} больше нельзя будет зарегистрироваться.`
      : member
        ? `${member.name} · ${member.email}`
        : 'Ссылка подойдёт только для указанной почты. Лимиты можно изменить после регистрации.'
  return (
    <Modal title={title} description={description} busy={busy} onClose={close}>
      {result ? (
        <div className="stack">
          <label className="field">
            Ссылка приглашения
            <input readOnly value={result.link} onFocus={(e) => e.target.select()} />
          </label>
          <button
            className="btn primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(result.link)
                toast.success('Ссылка скопирована')
              } catch {
                setError('Выделите ссылку и скопируйте её вручную.')
              }
            }}
          >
            <Copy size={16} />
            Копировать ссылку
          </button>
          {error && <p role="alert">{error}</p>}
          <button className="btn outline" onClick={close}>
            Готово
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const form = new FormData(e.currentTarget)
            setBusy(true)
            setError('')
            try {
              if (revoking) {
                await request('access/revoke', { id: dialog.invitation.id })
                toast.success('Приглашение отозвано')
              } else {
                const limits = Object.fromEntries(
                  dimensions.map((key) => [key, Number(form.get(key))]),
                ) as Limits
                if (member) {
                  await request('access/limits', { id: member.id, limits })
                  toast.success('Лимиты обновлены')
                } else {
                  const invite = await request<{ link: string; expiresAt: number }>('access/invite', {
                    email: String(form.get('email')).trim(),
                    limits,
                  })
                  setResult(invite)
                }
              }
              reload()
              if (dialog.action !== 'invite') close()
            } catch (e) {
              setError(errorText(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {dialog.action === 'invite' && (
            <label className="field">
              Электронная почта
              <input
                type="email"
                name="email"
                required
                maxLength={254}
                autoComplete="off"
                placeholder="friend@example.com"
              />
            </label>
          )}
          {!revoking && (
            <div className="limit-fields">
              {dimensions.map((key) => (
                <label key={key} className="field">
                  {{ cpu: 'Ядра vCPU', ram: 'Память, ГБ', disk: 'Диск и S3, ГБ', count: 'Ресурсы' }[key]}
                  <input
                    type="number"
                    name={key}
                    required
                    min={member?.usage[key] ?? 0}
                    max={maximum[key]}
                    step={key === 'ram' ? 0.5 : 1}
                    defaultValue={current[key]}
                  />
                  {member && <small className="muted">Занято: {quantity(member.usage[key], key)}</small>}
                </label>
              ))}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn outline" disabled={busy} onClick={close}>
              Отмена
            </button>
            <button className={`btn ${revoking ? 'danger' : 'primary'}`} disabled={busy}>
              {revoking ? 'Отозвать' : member ? 'Сохранить' : 'Создать ссылку'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export function Access() {
  const { profile, refresh } = useCloud()
  const [data, setData] = useState<Directory>()
  const [dialog, setDialog] = useState<Dialog>()
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    if (!profile.owner) return
    try {
      setData(await request<Directory>('access'))
      setError('')
    } catch (e) {
      setError(errorText(e))
    }
  }, [profile.owner])
  useEffect(() => {
    void load()
    const reload = () => {
      if (!document.hidden) void load()
    }
    document.addEventListener('visibilitychange', reload)
    return () => document.removeEventListener('visibilitychange', reload)
  }, [load])
  if (!profile.owner) return <Navigate to="/" replace />
  return (
    <>
      <Heading title="Пользователи">
        <button className="btn primary" onClick={() => setDialog({ action: 'invite' })}>
          <Plus size={16} />
          Пригласить
        </button>
      </Heading>
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="inline-link" onClick={load}>
            Обновить
          </button>
        </p>
      )}
      {!data && !error && <p role="status">Загрузка…</p>}
      {data && (
        <>
          <section className="panel access-list">
            {data.members.map((member) => (
              <article key={member.id}>
                <div className="person">
                  <h2>{member.name}</h2>
                  <p>
                    {member.email}
                    {member.owner ? ' · Владелец' : ''}
                  </p>
                </div>
                <dl>
                  {dimensions.map((key) => (
                    <div key={key}>
                      <dt>{labels[key]}</dt>
                      <dd>
                        {member.usage[key].toLocaleString('ru-RU')} / {quantity(member.limits[key], key)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <button
                  className="btn outline compact"
                  aria-label={`Лимиты: ${member.email}`}
                  onClick={() => setDialog({ action: 'edit', member })}
                >
                  Лимиты
                </button>
              </article>
            ))}
          </section>
          {data.invitations.length > 0 && (
            <section className="pending">
              <h2 className="section-heading">Приглашения</h2>
              <div className="panel access-list">
                {data.invitations.map((invitation) => (
                  <article key={invitation.id}>
                    <div className="person">
                      <strong>{invitation.email}</strong>
                      <p>До {date(invitation.expiresAt, true)}</p>
                    </div>
                    <dl>
                      {dimensions.map((key) => (
                        <div key={key}>
                          <dt>{labels[key]}</dt>
                          <dd>{quantity(invitation.limits[key], key)}</dd>
                        </div>
                      ))}
                    </dl>
                    <button
                      className="btn outline compact"
                      aria-label={`Отозвать: ${invitation.email}`}
                      onClick={() => setDialog({ action: 'revoke', invitation })}
                    >
                      Отозвать
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {dialog && (
        <AccessDialog
          dialog={dialog}
          close={() => setDialog(undefined)}
          reload={() => {
            void load()
            void refresh().catch((e) => toast.error(errorText(e)))
          }}
        />
      )}
    </>
  )
}
