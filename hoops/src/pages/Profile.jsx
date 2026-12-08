import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { players } from '../data/mock'

export function Profile() {
  const { lang, t } = useLang()
  const me = players[3]

  return (
    <main className="page">
      <TopBar />
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 14 }}>
        {t.profile}
      </h1>
      <div className="detail-hero">
        <div className="avatar lg">{me.position}</div>
        <div>
          <h2 className="detail-title">{loc(me.name, lang)}</h2>
          <p className="detail-sub">
            {loc(me.city, lang)} · {loc(me.level, lang)}
          </p>
        </div>
      </div>
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-box">
          <div className="stat-val">{me.points}</div>
          <div className="stat-label">{t.pts}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{me.threes}</div>
          <div className="stat-label">{t.thr}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{me.assists}</div>
          <div className="stat-label">{t.ast}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{me.rebounds}</div>
          <div className="stat-label">{t.reb}</div>
        </div>
      </div>
      <Link className="btn btn-ghost btn-block" to={`/player/${me.id}`}>
        {t.viewAll}
      </Link>
    </main>
  )
}
