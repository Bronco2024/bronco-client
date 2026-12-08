import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { courts } from '../data/mock'

export function Courts() {
  const { lang, t } = useLang()

  return (
    <main className="page">
      <TopBar />
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 14 }}>
        {t.navCourts}
      </h1>
      <div className="list">
        {courts.map((c) => (
          <Link key={c.id} to={`/court/${c.id}`} className="row-card">
            <div className="avatar">{c.indoor ? 'IN' : 'OUT'}</div>
            <div className="row-main">
              <h3 className="row-title">{loc(c.name, lang)}</h3>
              <p className="row-sub">
                {loc(c.city, lang)} · {c.indoor ? t.indoor : t.outdoor} · ★ {c.rating}
              </p>
            </div>
            <div className="row-side">
              <div className="price">
                {c.currency}
                {c.price}
              </div>
              <div className="muted" style={{ fontSize: '0.72rem' }}>
                {t.perHour}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  )
}
