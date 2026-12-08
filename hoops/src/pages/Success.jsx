import { Link } from 'react-router-dom'
import { useLang } from '../LangContext'

export function Success() {
  const { t } = useLang()

  return (
    <main className="page">
      <div className="success-wrap">
        <div className="success-orb" aria-hidden>
          ✓
        </div>
        <h1 className="detail-title">{t.successTitle}</h1>
        <p className="muted">{t.successBody}</p>
        <p className="chip accent" style={{ justifyContent: 'center', margin: '8px auto' }}>
          {t.booked}
        </p>
        <Link className="btn btn-accent" to="/" style={{ marginTop: 12 }}>
          {t.navHome}
        </Link>
      </div>
    </main>
  )
}
