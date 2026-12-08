import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { courts, referees } from '../data/mock'

export function Booking() {
  const { type, id } = useParams()
  const [params] = useSearchParams()
  const { lang, t } = useLang()
  const nav = useNavigate()

  const court = type === 'court' ? courts.find((c) => c.id === id) : null
  const ref = type === 'ref' ? referees.find((r) => r.id === id) : null
  const slot = params.get('slot') || (court?.slots?.[0] ?? '18:00')
  const title = court ? loc(court.name, lang) : ref ? loc(ref.name, lang) : ''
  const price = court ? court.price : ref ? ref.price : 0
  const currency = court?.currency || ref?.currency || '₪'

  return (
    <main className="page">
      <button type="button" className="back-link" onClick={() => nav(-1)}>
        ← {t.back}
      </button>
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 8 }}>
        {type === 'ref' ? t.bookRef : t.bookCourt}
      </h1>
      <p className="demo-banner">{t.demoNote}</p>

      <div className="row-card" style={{ marginBottom: 16 }}>
        <div className="avatar">{type === 'ref' ? 'REF' : 'CRT'}</div>
        <div className="row-main">
          <h3 className="row-title">{title}</h3>
          <p className="row-sub">
            {t.slot}: {slot}
          </p>
        </div>
        <div className="row-side">
          <div className="price">
            {currency}
            {price}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="btn btn-accent btn-block"
        onClick={() => nav('/success')}
      >
        {t.confirm}
      </button>
      <Link to="/" className="btn btn-ghost btn-block" style={{ marginTop: 10 }}>
        {t.back}
      </Link>
    </main>
  )
}
