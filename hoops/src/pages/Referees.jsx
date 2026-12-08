import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { referees } from '../data/mock'

export function Referees() {
  const { lang, t } = useLang()

  return (
    <main className="page">
      <TopBar />
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 14 }}>
        {t.referees}
      </h1>
      <div className="list">
        {referees.map((r) => (
          <div key={r.id} className="row-card">
            <div className="avatar">REF</div>
            <div className="row-main">
              <h3 className="row-title">{loc(r.name, lang)}</h3>
              <p className="row-sub">
                {loc(r.city, lang)} · {r.years} {t.years} · ★ {r.rating}
              </p>
            </div>
            <div className="row-side">
              <div className="price">
                {r.currency}
                {r.price}
              </div>
              {r.available ? (
                <Link className="chip accent" to={`/book/ref/${r.id}`}>
                  {t.book}
                </Link>
              ) : (
                <span className="chip warn">—</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}
