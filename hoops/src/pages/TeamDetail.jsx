import { Link, useParams } from 'react-router-dom'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { teams } from '../data/mock'

export function TeamDetail() {
  const { id } = useParams()
  const { lang, t } = useLang()
  const team = teams.find((x) => x.id === id)

  if (!team) {
    return (
      <main className="page">
        <Link to="/teams" className="back-link">
          ← {t.back}
        </Link>
        <p>Not found</p>
      </main>
    )
  }

  return (
    <main className="page">
      <Link to="/teams" className="back-link">
        ← {t.back}
      </Link>
      <div className="detail-hero">
        <div className="avatar lg">TM</div>
        <div>
          <h1 className="detail-title">{loc(team.name, lang)}</h1>
          <p className="detail-sub">
            {loc(team.city, lang)} · {t.nextGame}: {loc(team.nextGame, lang)}
          </p>
        </div>
      </div>
      <div className="stat-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 18 }}>
        <div className="stat-box">
          <div className="stat-val">{team.players}</div>
          <div className="stat-label">{t.teams}</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{team.looking ? '✓' : '—'}</div>
          <div className="stat-label">{team.looking ? t.looking : t.full}</div>
        </div>
      </div>
      {team.looking ? (
        <button type="button" className="btn btn-accent btn-block">
          {t.apply}
        </button>
      ) : null}
    </main>
  )
}
