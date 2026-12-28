import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { allocated, catalog, excess, kinds, labels, location as site, type Kind } from '../../shared/cloud'
import { errorText, useCloud } from '@/api'
import { useResourceList } from '@/lib/resource-list'
import { TypeIcon } from './UI'
import { Meters } from './Limits'
import { Heading } from './Shell'

// Choose a Plan Field – Shadcn Space / 21st.dev
export function ChoosePlanField({
  kind,
  plan,
  onChange,
}: {
  kind: Kind
  plan: number
  onChange: (i: number) => void
}) {
  return (
    <fieldset className="plans">
      <legend>Размер</legend>
      {catalog[kind].plans.map((p, i) => (
        <label className="plan" key={p.title}>
          <input type="radio" name="plan" checked={plan === i} onChange={() => onChange(i)} />
          <span className="grow">
            <strong>{p.title}</strong>
            <small>{p.spec}</small>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export function Create() {
  const [params] = useSearchParams()
  const initial = params.get('type') as Kind
  const { project, resources, perform, usage, limits } = useCloud()
  const navigate = useNavigate()
  const list = useResourceList()
  const [kind, setKind] = useState<Kind>(kinds.includes(initial) ? initial : 'server')
  const [name, setName] = useState('')
  const [plan, setPlan] = useState(0)
  const [option, setOption] = useState<string>(catalog[kind].options[0])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const item = catalog[kind]
  const after = allocated(usage, item.plans[plan])
  const over = excess(after, limits)
  return (
    <>
      <Link className="back" to={list.to} replace>
        <ArrowLeft />
        {list.title}
      </Link>
      <Heading title="Создать ресурс" />
      <form
        className="config-layout"
        onSubmit={async (e) => {
          e.preventDefault()
          if (over.length || busy) return
          setBusy(true)
          try {
            const next = await perform({ type: 'create', config: { kind, name, plan, option } })
            const created = next.resources.find(
              (r) => !resources.some((old) => old.id === r.id) && r.name === name.trim(),
            )
            toast.success(`Ресурс «${name.trim()}» создан`)
            navigate(created ? '/resource/' + created.id : list.to, { replace: true, state: list.state })
          } catch (e) {
            setError(errorText(e))
            setBusy(false)
          }
        }}
      >
        <section className="panel form-panel stack">
          <fieldset>
            <legend>Тип ресурса</legend>
            <div className="kind-picker">
              {kinds.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k)
                    setPlan(0)
                    setOption(catalog[k].options[0])
                    setError('')
                  }}
                >
                  <TypeIcon kind={k} />
                  {catalog[k].title}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="field">
            Название ресурса
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={item.example}
              maxLength={40}
            />
          </label>
          {item.options.length > 1 && (
            <label className="field">
              {kind === 'server' ? 'Операционная система' : kind === 'database' ? 'СУБД' : 'Среда выполнения'}
              <span className="select">
                <select value={option} onChange={(e) => setOption(e.target.value)}>
                  {item.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                <ChevronDown />
              </span>
            </label>
          )}
          <ChoosePlanField
            kind={kind}
            plan={plan}
            onChange={(i) => {
              setPlan(i)
              setError('')
            }}
          />
        </section>
        <aside className="panel form-panel stack order mesh" data-kind={kind}>
          <h2>После создания</h2>
          <div className="order-line">
            Проект<strong>{project.name}</strong>
          </div>
          <div className="order-line">
            Локация<strong>{site.city}</strong>
          </div>
          <Meters limits={limits} usage={after} />
          {over.length > 0 && (
            <p role="alert">
              Не хватает лимита: {over.map((k) => labels[k]).join(', ')}. Уменьшите размер или обратитесь к
              владельцу.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="btn primary" disabled={busy || over.length > 0}>
            {busy ? 'Создаём…' : 'Создать ресурс'}
          </button>
        </aside>
      </form>
    </>
  )
}
