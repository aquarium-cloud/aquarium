import { dimensions, labels, quantity, type Allocation } from '../../shared/cloud'
import { useCloud } from '@/api'

export function Meters({ usage, limits }: Allocation) {
  return (
    <dl className="meters">
      {dimensions.map((key) => {
        const used = usage[key],
          limit = limits[key]
        return (
          <div key={key} className={used > limit ? 'over' : ''}>
            <dt>{labels[key]}</dt>
            <dd>
              <strong>{used.toLocaleString('ru-RU')}</strong> / {quantity(limit, key)}
              <span className="meter" aria-hidden="true">
                <i style={{ width: `${limit ? Math.min(100, (used / limit) * 100) : used ? 100 : 0}%` }} />
              </span>
              <small>
                {limit >= used
                  ? `Свободно: ${quantity(limit - used, key)}`
                  : `Не хватает: ${quantity(used - limit, key)}`}
              </small>
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

export function Summary() {
  const { usage, limits } = useCloud()
  return (
    <section className="panel account-usage">
      <h2>
        Лимиты аккаунта <span>Все проекты</span>
      </h2>
      <Meters limits={limits} usage={usage} />
    </section>
  )
}
