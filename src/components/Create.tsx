import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { catalog, kinds, locations, regions, rub, type Kind, type Region } from '../../shared/cloud'
import { errorText, useCloud } from '@/api'
import { useResourceList } from '@/lib/resource-list'
import { TypeIcon } from './UI'
import { TopUp } from './Billing'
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
      <legend>Тариф</legend>
      {catalog[kind].plans.map((p, i) => (
        <label className="plan" key={p.title}>
          <input type="radio" name="plan" checked={plan === i} onChange={() => onChange(i)} />
          <span className="grow">
            <strong>{p.title}</strong>
            <small>{p.spec}</small>
          </span>
          <span className="price">
            {rub(p.daily)} <span>/ сутки</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export function Create() {
  const [params] = useSearchParams()
  const initial = params.get('type') as Kind
  const { project, resources, perform } = useCloud()
  const navigate = useNavigate()
  const list = useResourceList()
  const [kind, setKind] = useState<Kind>(kinds.includes(initial) ? initial : 'server')
  const [name, setName] = useState('')
  const [region, setRegion] = useState<Region>('msk')
  const [plan, setPlan] = useState(0)
  const [option, setOption] = useState<string>(catalog[kind].options[0])
  const [topup, setTopup] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const item = catalog[kind],
    cost = item.plans[plan].daily
  const enough = project.balance >= cost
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
          if (!enough || busy) return
          setBusy(true)
          try {
            const next = await perform({ type: 'create', config: { kind, region, name, plan, option } })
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
          <div className="fields-row">
            <label className="field">
              Регион
              <span className="select">
                <select value={region} onChange={(e) => setRegion(e.target.value as Region)}>
                  {locations.map((k) => (
                    <option key={k} value={k}>
                      {regions[k].city}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </span>
            </label>
            {item.options.length > 1 && (
              <label className="field">
                {kind === 'server'
                  ? 'Операционная система'
                  : kind === 'database'
                    ? 'СУБД'
                    : 'Среда выполнения'}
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
          </div>
          <ChoosePlanField kind={kind} plan={plan} onChange={setPlan} />
        </section>
        <aside className="panel form-panel stack order mesh" data-kind={kind}>
          <h2>Итого</h2>
          <div className="order-line">
            Проект<strong>{project.name}</strong>
          </div>
          <div className="order-line">
            Баланс<strong>{rub(project.balance)}</strong>
          </div>
          <div className="order-line">
            За 30 дней<strong>{rub(cost * 30)}</strong>
          </div>
          <div className="order-total">
            За сутки<span>{rub(cost)}</span>
          </div>
          <p className="muted text-sm">Первое списание при создании, затем каждые 24 часа.</p>
          {!enough && <p className="warning">Для запуска не хватает {rub(cost - project.balance)}.</p>}
          {error && <p role="alert">{error}</p>}
          {enough ? (
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? 'Создаём…' : `Создать за ${rub(cost)}`}
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={() => setTopup(true)}>
              <Plus size={16} />
              Пополнить баланс
            </button>
          )}
        </aside>
      </form>
      {topup && <TopUp minimum={cost - project.balance} onClose={() => setTopup(false)} />}
    </>
  )
}
