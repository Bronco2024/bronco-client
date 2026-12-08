import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { players } from '../data/mock'

const POSITIONS = ['ALL', 'PG', 'SG', 'SF', 'PF', 'C']

export function Discover() {
  const { lang, t } = useLang()
  const [pos, setPos] = useState('ALL')
  const [onlyAvailable, setOnlyAvailable] = useState(false)

  const list = useMemo(() => {
    return players.filter((p) => {
      if (pos !== 'ALL' && p.position !== pos) return false
      if (onlyAvailable && !p.available) return false
      return true
    })
  }, [pos, onlyAvailable])

  return (
    <main className="page">
      <TopBar />
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 14 }}>
        {t.discover}
      </h1>

      <div className="filters" aria-label={t.filters}>
        {POSITIONS.map((p) => (
          <button
            key={p}
            type="button"
            className={`filter-pill${pos === p ? ' active' : ''}`}
            onClick={() => setPos(p)}
          >
            {p === 'ALL' ? t.viewAll : p}
          </button>
        ))}
        <button
          type="button"
          className={`filter-pill${onlyAvailable ? ' active' : ''}`}
          onClick={() => setOnlyAvailable((v) => !v)}
        >
          {t.available}
        </button>
      </div>

      <div className="list">
        {list.map((p) => (
          <Link key={p.id} to={`/player/${p.id}`} className="row-card">
            <div className="avatar">{p.position}</div>
            <div className="row-main">
              <h3 className="row-title">{loc(p.name, lang)}</h3>
              <p className="row-sub">
                {loc(p.city, lang)} · {loc(p.level, lang)} · {p.age}
              </p>
            </div>
            <div className="row-side">
              <div className="price">{p.points}</div>
              <div className="muted" style={{ fontSize: '0.72rem' }}>
                {t.pts}
              </div>
              {p.available ? <span className="chip ok">{t.available}</span> : null}
            </div>
          </Link>
        ))}
      </div>
    </main>
  )
}
