import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { courts } from '../data/mock'

export function CourtDetail() {
  const { id } = useParams()
  const { lang, t } = useLang()
  const nav = useNavigate()
  const court = courts.find((c) => c.id === id)
  const [slot, setSlot] = useState(court?.slots?.[0] || '')

  if (!court) {
    return (
      <main className="page">
        <Link to="/courts" className="back-link">
          ← {t.back}
        </Link>
        <p>Not found</p>
      </main>
    )
  }

  return (
    <main className="page">
      <Link to="/courts" className="back-link">
        ← {t.back}
      </Link>

      <div className="detail-hero">
        <div className="avatar lg">{court.indoor ? 'IN' : 'OUT'}</div>
        <div>
          <h1 className="detail-title">{loc(court.name, lang)}</h1>
          <p className="detail-sub">
            {loc(court.city, lang)} · {court.indoor ? t.indoor : t.outdoor} · ★ {court.rating}
          </p>
        </div>
      </div>

      <div className="stat-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 18 }}>
        <div className="stat-box">
          <div className="stat-val">
            {court.currency}
            {court.price}
          </div>
          <div className="stat-label">{t.perHour}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{court.slots.length}</div>
          <div className="stat-label">{t.slot}</div>
        </div>
      </div>

      <p className="muted" style={{ marginBottom: 8 }}>
        {loc(court.amenities, lang).join(' · ')}
      </p>

      <h2 className="section-title">{t.slot}</h2>
      <div className="slots">
        {court.slots.map((s) => (
          <button
            key={s}
            type="button"
            className={`slot${slot === s ? ' active' : ''}`}
            onClick={() => setSlot(s)}
          >
            {s}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="btn btn-accent btn-block"
        onClick={() => nav(`/book/court/${court.id}?slot=${encodeURIComponent(slot)}`)}
      >
        {t.bookCourt}
      </button>
    </main>
  )
}
