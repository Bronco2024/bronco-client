import { Link, useParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { players } from '../data/mock'

export function PlayerDetail() {
  const { id } = useParams()
  const { lang, t } = useLang()
  const player = players.find((p) => p.id === id)

  if (!player) {
    return (
      <main className="page">
        <Link to="/discover" className="back-link">
          ← {t.back}
        </Link>
        <p>Not found</p>
      </main>
    )
  }

  return (
    <main className="page">
      <Link to="/discover" className="back-link">
        ← {t.back}
      </Link>
      <div className="detail-hero">
        <div className="avatar lg">{player.position}</div>
        <div>
          <h1 className="detail-title">{loc(player.name, lang)}</h1>
          <p className="detail-sub">
            {loc(player.city, lang)} · {loc(player.level, lang)} · {player.age}
          </p>
          <p className="detail-sub" style={{ marginTop: 4 }}>
            {player.team ? loc(player.team, lang) : t.freeAgent}
          </p>
        </div>
      </div>

      <h2 className="section-title" style={{ marginBottom: 10 }}>
        {t.stats}
      </h2>
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-box">
          <div className="stat-val">{player.points}</div>
          <div className="stat-label">{t.pts}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{player.threes}</div>
          <div className="stat-label">{t.thr}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{player.assists}</div>
          <div className="stat-label">{t.ast}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{player.rebounds}</div>
          <div className="stat-label">{t.reb}</div>
        </div>
      </div>

      {player.available ? <span className="chip ok">{t.available}</span> : null}
    </main>
  )
}
