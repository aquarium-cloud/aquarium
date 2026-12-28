import { useId, useMemo, useState, type PointerEvent } from 'react'
import { Eye, EyeOff, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { dailyCost, MAX_BALANCE, MAX_TOPUP, rub, type EventItem } from '../../shared/cloud'
import { errorText, useCloud } from '@/api'
import { Choice, Modal } from './UI'
import { Wave } from './Wave'

export function TopUp({ onClose, minimum: shortfall }: { onClose: () => void; minimum?: number }) {
  const { project, perform } = useCloud()
  const maxAmount = Math.min(MAX_TOPUP, MAX_BALANCE - project.balance)
  const minimum = Math.max(1, shortfall ?? 1)
  const [amount, setAmount] = useState(String(shortfall ?? Math.min(1000, maxAmount)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [key] = useState(() => crypto.randomUUID())
  const valid = Number.isInteger(+amount) && +amount >= minimum && +amount <= maxAmount
  const presets = [500, 1000, 2000, 5000].filter((n) => n <= maxAmount)
  return (
    <Modal
      title="Пополнить баланс"
      description={`Проект «${project.name}» · ${rub(project.balance)}`}
      busy={busy}
      onClose={onClose}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy || !valid) return
          setBusy(true)
          try {
            await perform({ type: 'topup', amount: +amount, key })
            toast.success(`Баланс пополнен на ${rub(+amount)}`)
            onClose()
          } catch (e) {
            setError(errorText(e))
            setBusy(false)
          }
        }}
      >
        <label className="field">
          Сумма, ₽
          <input
            min={minimum}
            max={maxAmount}
            type="number"
            inputMode="numeric"
            step={1}
            required
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value)
              setError('')
            }}
          />
        </label>
        {presets.length > 0 && (
          <div className="preset-row">
            {presets.map((n) => (
              <button
                key={n}
                className="btn outline compact"
                aria-pressed={+amount === n}
                type="button"
                onClick={() => setAmount(String(n))}
              >
                {rub(n)}
              </button>
            ))}
          </div>
        )}
        {!valid && amount && (
          <p role="alert">
            Укажите целую сумму от {rub(minimum)} до {rub(maxAmount)}.
          </p>
        )}
        <p className="note">Тестовое пополнение без списания денег.</p>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary" disabled={busy || !valid}>
          {busy ? 'Пополняем…' : `Пополнить${valid ? ' на ' + rub(+amount) : ''}`}
        </button>
      </form>
    </Modal>
  )
}

function daysLeft(n: number) {
  const form = new Intl.PluralRules('ru').select(n)
  return `${n} ${form === 'one' ? 'день' : form === 'few' ? 'дня' : 'дней'}`
}
function Balance() {
  const { project, resources } = useCloud()
  const [showTopUp, setShowTopUp] = useState(false)
  const [privateMode, setPrivateMode] = useState(false)
  const cost = dailyCost(resources)
  const days = cost ? Math.floor(project.balance / cost) : 0
  return (
    <section className="balance panel">
      <Wave />
      <div className="summary-label">
        Баланс
        <button
          className="icon-btn"
          onClick={() => setPrivateMode((v) => !v)}
          aria-label={privateMode ? 'Показать баланс' : 'Скрыть баланс'}
        >
          {privateMode ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      <div className="sum">{privateMode ? '••••• ₽' : rub(project.balance)}</div>
      {!!cost && (
        <p className="balance-info">
          {rub(cost)} в сутки
          {!privateMode && <> · {days ? `хватит на ${daysLeft(days)}` : 'не хватит на следующие сутки'}</>}
        </p>
      )}
      {project.balance < MAX_BALANCE ? (
        <button className="btn primary" onClick={() => setShowTopUp(true)}>
          <Plus size={16} />
          Пополнить
        </button>
      ) : (
        <span className="balance-limit muted text-sm">Лимит баланса</span>
      )}
      {showTopUp && <TopUp onClose={() => setShowTopUp(false)} />}
    </section>
  )
}

// Summit Chart by @elmehdisekrare, adapted for daily debits, a date dropdown
// and a keyboard-accessible scrubber. Monotone cubic interpolation avoids overshoot.
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
function monotone(ys: number[]) {
  const n = ys.length
  const d = ys.slice(1).map((y, i) => y - ys[i])
  const m = ys.map((_, i) =>
    i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2,
  )
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    const a = m[i] / d[i],
      b = m[i + 1] / d[i],
      s = a * a + b * b
    if (s > 9) {
      const k = 3 / Math.sqrt(s)
      m[i] = k * a * d[i]
      m[i + 1] = k * b * d[i]
    }
  }
  return (x: number) => {
    const i = clamp(Math.floor(x), 0, n - 2),
      t = x - i,
      t2 = t * t,
      t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * m[i + 1]
    )
  }
}
function series(events: EventItem[], now: number, count: number) {
  const totals = new Map<string, number>()
  for (const item of events)
    if (item.amount < 0) {
      const key = new Date(item.createdAt).toDateString()
      totals.set(key, (totals.get(key) ?? 0) - item.amount)
    }
  const points = Array.from({ length: count }, (_, i) => {
    const d = new Date(now)
    d.setDate(d.getDate() - count + 1 + i)
    return {
      value: totals.get(d.toDateString()) ?? 0,
      label: d.toLocaleString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', ''),
    }
  })
  const ys = points.map((p) => p.value)
  const total = ys.reduce((sum, n) => sum + n, 0)
  const min = Math.min(...ys),
    max = Math.max(...ys),
    span = max - min || max || 1
  const lo = min - span * 0.14,
    hi = max + span * 0.07
  const y = (v: number) => (100 * (hi - v)) / (hi - lo)
  const f = monotone(ys)
  const path = Array.from(
    { length: 301 },
    (_, i) => `${i ? 'L' : 'M'}${2 * i},${y(f((i / 300) * (count - 1))).toFixed(2)}`,
  ).join(' ')
  return { points, path, total, y }
}

function SummitChart() {
  const { events, now } = useCloud()
  const [period, choose] = useState('30')
  const [hover, setHover] = useState<number>()
  const uid = useId()
  const { points, total, path, y } = useMemo(() => series(events, now, +period), [events, now, period])
  const end = points.length - 1
  const index = clamp(hover ?? end, 0, end)
  const point = points[index]
  const x = (index / end) * 100
  const inspectDay = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setHover(Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * end))
  }
  return (
    <section className="expenses panel">
      <div className="flex items-start justify-between">
        <div>
          <div className="summary-label">Расходы</div>
          <div className="sum">{rub(total)}</div>
        </div>
        <Choice
          label="Период"
          value={period}
          onChange={(value) => {
            choose(value)
            setHover(undefined)
          }}
          options={['7', '30', '90'].map((key) => ({ key, title: `За ${key} дней` }))}
        />
      </div>
      {!total ? (
        <div className="no-expenses">Нет списаний</div>
      ) : (
        <>
          <div
            role="slider"
            aria-label="Расходы за день"
            tabIndex={0}
            aria-valuemin={0}
            aria-valuemax={end}
            aria-valuenow={index}
            aria-valuetext={`${point.label}, ${rub(point.value)}`}
            className="plot"
            onPointerDown={(e) => {
              e.currentTarget.focus({ preventScroll: true })
              inspectDay(e)
            }}
            onPointerMove={inspectDay}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') setHover(undefined)
            }}
            onBlur={() => setHover(undefined)}
            onFocus={() => setHover(index)}
            onKeyDown={(e) => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
              e.preventDefault()
              setHover(
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? end
                    : clamp(index + (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 1), 0, end),
              )
            }}
          >
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 600 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={uid} x2="0" y2="1">
                  <stop stopColor="var(--plot-line)" stopOpacity=".45" />
                  <stop offset=".6" stopColor="var(--plot-start)" stopOpacity=".18" />
                  <stop offset="1" stopColor="var(--plot-start)" stopOpacity="0" />
                </linearGradient>
                <linearGradient id={`${uid}-line`} gradientUnits="userSpaceOnUse" x2="600">
                  <stop stopColor="var(--plot-start)" />
                  <stop offset="1" stopColor="var(--plot-line)" />
                </linearGradient>
                <pattern id={`${uid}-pixels`} width="5" height="7" patternUnits="userSpaceOnUse">
                  <rect width="2" height="2.5" fill="var(--plot-line)" opacity=".36" />
                </pattern>
              </defs>
              {[10, 45, 80].map((n) => (
                <path
                  key={n}
                  d={`M0 ${n}H600`}
                  stroke="var(--grid)"
                  strokeDasharray="4 5"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path d={`${path} L600 100H0Z`} fill={`url(#${uid})`} />
              <path d={`${path} L600 100H0Z`} fill={`url(#${uid}-pixels)`} />
              <path
                d={path}
                fill="none"
                stroke={`url(#${uid}-line)`}
                strokeWidth="2"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {hover !== undefined && <span className="crosshair" style={{ left: `${x}%` }} />}
            <i className="dot" style={{ left: `${x}%`, top: `${y(point.value)}%` }} />
            {hover !== undefined && (
              <div
                className="chart-tip"
                style={{ left: `clamp(62px, ${x}%, 100% - 62px)`, top: `${y(point.value)}%` }}
              >
                {point.label} · {rub(point.value)}
              </div>
            )}
          </div>
          <div className="x-labels">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i}>{points[Math.round((end * i) / 6)].label}</span>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
export function Summary() {
  const { events } = useCloud()
  const hasExpenses = events.some((e) => e.amount < 0)
  return (
    <div className={hasExpenses ? 'summary' : 'summary single'}>
      <Balance />
      {hasExpenses && <SummitChart />}
    </div>
  )
}
