import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { teams } from '../data/mock'

export function Teams() {
  const { lang, t } = useLang()

  return (
    <main className="page">
      <TopBar />
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 14 }}>
        {t.teams}
      </h1>
      <div className="list">
        {teams.map((team) => (
          <Link key={team.id} to={`/team/${team.id}`} className="row-card">
            <div className="avatar">TM</div>
            <div className="row-main">
              <h3 className="row-title">{loc(team.name, lang)}</h3>
              <p className="row-sub">
                {loc(team.city, lang)} · {team.players} · {loc(team.nextGame, lang)}
              </p>
            </div>
            <span className={`chip ${team.looking ? 'ok' : 'warn'}`}>
              {team.looking ? t.looking : t.full}
            </span>
          </Link>
        ))}
      </div>
    </main>
  )
}
