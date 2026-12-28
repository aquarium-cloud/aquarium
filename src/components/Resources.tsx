import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DropdownMenu as Menu } from 'radix-ui'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  LayoutGrid,
  List,
  Pencil,
  Play,
  Plus,
  SlidersHorizontal,
  Square,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  allocated,
  capacity,
  catalog,
  date,
  excess,
  kinds,
  labels as limitLabels,
  location as site,
  type Kind,
  type Resource,
} from '../../shared/cloud'
import { errorText, useCloud } from '@/api'
import { useResourceList } from '@/lib/resource-list'
import { Address, Choice, Dropdown, Modal, ResourceName, Status, TypeIcon } from './UI'
import { Heading } from './Shell'
import { Summary } from './Limits'
import { HistoryTable } from './HistoryTable'
import { ChoosePlanField } from './Create'

type Action = 'stop' | 'start' | 'delete' | 'rename' | 'changePlan'
const labels = {
  start: 'Запустить',
  stop: 'Остановить',
  delete: 'Удалить',
  rename: 'Переименовать',
  changePlan: 'Изменить размер',
}
function ActionDialog({ action, r, onClose }: { action: Action; r: Resource; onClose: () => void }) {
  const { perform, usage, limits } = useCloud()
  const list = useResourceList()
  const navigate = useNavigate()
  const [name, setName] = useState(r.name)
  const [plan, setPlan] = useState(r.plan)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const over =
    action === 'changePlan'
      ? excess(allocated(usage, capacity({ kind: r.kind, plan }), capacity(r)), limits)
      : []
  const description = {
    start: 'Ресурс запустится с текущими настройками.',
    stop: 'Выделенные мощности останутся за ресурсом.',
    delete: 'Ресурс освободит место в лимитах. Восстановить его нельзя.',
    rename: undefined,
    changePlan: `Сейчас размер ${capacity(r).title}. Изменения применятся сразу.`,
  }
  const title =
    action === 'changePlan'
      ? `Размер · ${r.name}`
      : `${labels[action]} «${r.name}»${action === 'rename' ? '' : '?'}`
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      description={description[action]}
      className={action === 'changePlan' ? 'plan-dialog' : undefined}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (over.length || busy) return
          setBusy(true)
          try {
            if (action === 'changePlan') await perform({ type: action, id: r.id, plan })
            else if (action === 'rename') await perform({ type: action, id: r.id, name })
            else await perform({ type: action, id: r.id })
            toast.success(
              {
                start: 'Ресурс запущен',
                stop: 'Ресурс остановлен',
                delete: 'Ресурс удалён',
                rename: 'Имя изменено',
                changePlan: 'Размер изменён',
              }[action],
            )
            if (action === 'delete' && location.pathname.startsWith('/resource/'))
              navigate(list.to, { replace: true })
            onClose()
          } catch (e) {
            setError(errorText(e))
            setBusy(false)
          }
        }}
      >
        {action === 'rename' && (
          <label className="field">
            Новое имя
            <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        {action === 'changePlan' && (
          <ChoosePlanField
            plan={plan}
            onChange={(i) => {
              setPlan(i)
              setError('')
            }}
            kind={r.kind}
          />
        )}
        {over.length > 0 && (
          <p role="alert">Не хватает лимита: {over.map((k) => limitLabels[k]).join(', ')}.</p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn outline" disabled={busy} onClick={onClose}>
            Отмена
          </button>
          <button
            className={`btn ${action === 'delete' ? 'danger' : 'primary'}`}
            disabled={busy || !name.trim() || over.length > 0 || (action === 'changePlan' && plan === r.plan)}
          >
            {labels[action]}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function Actions({ r, extended = false }: { r: Resource; extended?: boolean }) {
  const [action, setAction] = useState<Action>()
  const list = useResourceList()
  const toggle = r.running ? 'stop' : 'start'
  const toggleLabel = (
    <>
      {r.running ? <Square size={15} /> : <Play size={15} />}
      {labels[toggle]}
    </>
  )
  return (
    <div className="flex items-center gap-2">
      {extended && (
        <button className="btn outline" onClick={() => setAction(toggle)}>
          {toggleLabel}
        </button>
      )}
      <Dropdown
        trigger={
          <button className={`icon-btn ${extended ? 'outline-btn' : ''}`} aria-label={`Действия: ${r.name}`}>
            <Ellipsis size={20} />
          </button>
        }
      >
        {!extended && (
          <Menu.Item className="menu-item" asChild>
            <Link state={list.state} to={'/resource/' + r.id}>
              <Box />
              Подробнее
            </Link>
          </Menu.Item>
        )}
        <Menu.Item className="menu-item" onSelect={() => setAction('changePlan')}>
          <SlidersHorizontal />
          Изменить размер
        </Menu.Item>
        <Menu.Item className="menu-item" onSelect={() => setAction('rename')}>
          <Pencil />
          Переименовать
        </Menu.Item>
        {!extended && (
          <Menu.Item className="menu-item" onSelect={() => setAction(toggle)}>
            {toggleLabel}
          </Menu.Item>
        )}
        <Menu.Separator className="menu-separator" />
        <Menu.Item className="menu-item danger-text" onSelect={() => setAction('delete')}>
          <Trash2 />
          Удалить
        </Menu.Item>
      </Dropdown>
      {action && <ActionDialog action={action} r={r} onClose={() => setAction(undefined)} />}
    </div>
  )
}

function ResourceList({ kind }: { kind?: Kind }) {
  const { resources } = useCloud()
  const navigate = useNavigate()
  const list = useResourceList()
  const [params, setParams] = useSearchParams()
  const options = [
    { key: 'all', title: kind ? 'Все статусы' : 'Все типы' },
    ...(kind ? [] : kinds.map((k) => ({ key: k, title: catalog[k].plural }))),
    { key: 'active', title: 'Активные' },
    { key: 'off', title: 'Остановленные' },
  ]
  const filter = options.find((option) => option.key === params.get('filter'))?.key ?? 'all'
  const sort = params.get('sort') === 'asc' ? 1 : params.get('sort') === 'desc' ? -1 : 0
  const page = Math.max(0, (parseInt(params.get('page') ?? '', 10) || 1) - 1)
  function change(key: 'sort' | 'filter' | 'page', value?: string) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const setFilter = (key: string) => change('filter', key === 'all' ? undefined : key)
  const setPage = (index: number) => change('page', index ? String(index + 1) : undefined)
  const [grid, setGrid] = useState(localStorage.getItem('view') === 'grid')
  const all = resources.filter((r) => !kind || r.kind === kind)
  const results = all.filter(
    (r) =>
      filter === 'all' ||
      filter === r.kind ||
      (filter === 'active' && r.running) ||
      (filter === 'off' && !r.running),
  )
  if (sort) results.sort((a, b) => a.name.localeCompare(b.name, 'ru') * sort)
  const index = Math.min(page, Math.max(0, Math.ceil(results.length / 10) - 1))
  const rows = results.slice(index * 10, index * 10 + 10)
  if (!all.length) {
    if (kind)
      return (
        <div className="empty panel mesh" data-kind={kind}>
          <TypeIcon kind={kind} />
          Здесь пока нет ресурсов
        </div>
      )
    return (
      <section>
        <h2 className="section-heading">Создать ресурс</h2>
        <div className="service-picker">
          {kinds.map((k) => (
            <Link className="panel mesh" data-kind={k} to={`/create?type=${k}`} key={k}>
              <TypeIcon kind={k} />
              <div>
                <h3>{catalog[k].title}</h3>
                <p className="muted">{k === 'storage' ? 'Файлы и копии' : catalog[k].options[0]}</p>
              </div>
              <ArrowRight size={20} />
            </Link>
          ))}
        </div>
      </section>
    )
  }
  return (
    <section className="resource-list">
      <div className="section-heading">
        <h2>
          {kind ? 'Ресурсы' : 'Мои ресурсы'} <span className="count">{results.length}</span>
        </h2>
        <div className="toolbar">
          <Choice
            label="Фильтр"
            value={filter}
            onChange={setFilter}
            icon={<SlidersHorizontal size={15} />}
            options={options}
          />
          <div className="segmented">
            {[List, LayoutGrid].map((Icon, i) => (
              <button
                key={i}
                aria-pressed={grid === !!i}
                aria-label={i ? 'Плитка' : 'Список'}
                onClick={() => {
                  setGrid(!!i)
                  localStorage.setItem('view', i ? 'grid' : 'list')
                }}
              >
                <Icon size={16} />
              </button>
            ))}
          </div>
        </div>
      </div>
      {!rows.length ? (
        <div className="empty panel">
          <h3>Ничего не найдено</h3>
          <button className="btn subtle" onClick={() => setFilter('all')}>
            Сбросить фильтр
          </button>
        </div>
      ) : grid ? (
        <div className="resource-grid">
          {rows.map((r) => (
            <article key={r.id} className="panel service-card mesh" data-kind={r.kind}>
              <div className="flex justify-between gap-2">
                <Link className="min-w-0" to={'/resource/' + r.id} state={list.state}>
                  <ResourceName {...r} />
                </Link>
                <Actions r={r} />
              </div>
              <div className="flex justify-between gap-2 flex-wrap">
                <span className="muted">{r.option}</span>
                <Status running={r.running} />
              </div>
              <div className="flex justify-between gap-2 flex-wrap">
                <Address value={r.address} />
                <span className="muted">{capacity(r).spec}</span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel table-panel">
          <table className="resource-table">
            <thead>
              <tr>
                <th aria-sort={!sort ? 'none' : sort > 0 ? 'ascending' : 'descending'}>
                  <button
                    onClick={() => change('sort', sort === 1 ? 'desc' : sort === -1 ? undefined : 'asc')}
                  >
                    Название{' '}
                    {sort === 1 ? (
                      <ArrowUp size={13} />
                    ) : sort === -1 ? (
                      <ArrowDown size={13} />
                    ) : (
                      <ArrowUpDown size={13} />
                    )}
                  </button>
                </th>
                <th>Статус</th>
                <th className="platform-col">Платформа</th>
                <th className="address-col">Адрес</th>
                <th className="size-col">Размер</th>
                <th>
                  <span className="sr-only">Действия</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={(e) => {
                    const target = e.target as Element
                    if (e.currentTarget.contains(target) && !target.closest('button,a'))
                      navigate('/resource/' + r.id, { state: list.state })
                  }}
                >
                  <td>
                    <Link to={'/resource/' + r.id} state={list.state}>
                      <ResourceName {...r} />
                    </Link>
                  </td>
                  <td>
                    <Status running={r.running} />
                  </td>
                  <td className="platform-col">{r.option}</td>
                  <td className="address-col">
                    <Address value={r.address} />
                  </td>
                  <td className="size-col">{capacity(r).title}</td>
                  <td>
                    <Actions r={r} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {results.length > 10 && (
        <div className="pagination">
          <button
            className="icon-btn"
            disabled={index === 0}
            onClick={() => setPage(index - 1)}
            aria-label="Предыдущая страница"
          >
            <ChevronLeft />
          </button>
          {index + 1} / {Math.ceil(results.length / 10)}
          <button
            className="icon-btn"
            disabled={(index + 1) * 10 >= results.length}
            onClick={() => setPage(index + 1)}
            aria-label="Следующая страница"
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}

export function Overview() {
  const { kind } = useParams() as { kind?: Kind }
  const { resources } = useCloud()
  const list = useResourceList()
  if (kind && !kinds.includes(kind)) return <Navigate to="/" replace />
  return (
    <>
      <Heading title={kind ? catalog[kind].plural : 'Обзор'}>
        {kind ? (
          <Link to={'/create?type=' + kind} state={list.state} className="btn primary">
            <Plus size={18} />
            Создать ресурс
          </Link>
        ) : (
          resources.length > 0 && (
            <Dropdown
              trigger={
                <button className="btn primary create-btn">
                  <Plus size={18} />
                  Создать ресурс
                  <ChevronDown size={15} />
                </button>
              }
            >
              {kinds.map((k) => (
                <Menu.Item className="menu-item" key={k} asChild>
                  <Link to={'/create?type=' + k} state={list.state}>
                    <TypeIcon kind={k} />
                    {catalog[k].title}
                  </Link>
                </Menu.Item>
              ))}
            </Dropdown>
          )
        )}
      </Heading>
      {!kind && <Summary />}
      <ResourceList key={kind ?? 'home'} kind={kind} />
    </>
  )
}

export function Details() {
  const { id } = useParams()
  const list = useResourceList()
  const { resources, events } = useCloud()
  const r = resources.find((r) => r.id === id)
  if (!r)
    return (
      <div className="empty">
        <Heading title="Ресурс не найден" />
        <Link className="btn primary" to="/">
          К обзору
        </Link>
      </div>
    )
  return (
    <>
      <Link className="back" to={list.to} replace>
        <ArrowLeft />
        {list.title}
      </Link>
      <Heading title={r.name}>
        <Actions r={r} extended />
      </Heading>
      <section className="panel form-panel resource-details mesh" data-kind={r.kind}>
        <div className="flex justify-between items-center flex-wrap gap-3">
          <h2 className="flex items-center gap-3">
            <TypeIcon kind={r.kind} running={r.running} />
            {catalog[r.kind].title}
          </h2>
          <Status running={r.running} />
        </div>
        <dl className="detail-grid">
          <div>
            <dt>Локация</dt>
            <dd>{site.city}</dd>
          </div>
          <div>
            <dt>Адрес</dt>
            <dd>
              <Address value={r.address} />
            </dd>
          </div>
          <div>
            <dt>Платформа</dt>
            <dd>{r.option}</dd>
          </div>
          <div>
            <dt>Размер {capacity(r).title}</dt>
            <dd>{capacity(r).spec}</dd>
          </div>
          <div>
            <dt>Создан</dt>
            <dd>{date(r.createdAt, true)}</dd>
          </div>
          <div>
            <dt>Режим</dt>
            <dd>Тестовый</dd>
          </div>
        </dl>
      </section>
      <HistoryTable
        key={r.id}
        events={events.filter((e) => e.resourceId === id)}
        title="История ресурса"
        resourceName={r.name}
      />
    </>
  )
}
