import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { courts, teams, topPlayers } from '../data/mock'

export function Home() {
  const { lang, t } = useLang()
  const podium = [topPlayers[1], topPlayers[0], topPlayers[2]]
  const ranks = [2, 1, 3]
  const looking = teams.filter((x) => x.looking)

  return (
    <main className="page">
      <TopBar />
      <p className="demo-banner">{t.demoNote}</p>

      <section className="hero" aria-label={t.brand}>
        <div className="hero-court" aria-hidden>
          <svg viewBox="0 0 400 220" fill="none">
            <ellipse cx="200" cy="190" rx="160" ry="18" fill="rgba(255,106,0,0.12)" />
            <rect x="40" y="40" width="320" height="150" rx="8" stroke="rgba(244,246,248,0.25)" strokeWidth="2" />
            <line x1="200" y1="40" x2="200" y2="190" stroke="rgba(244,246,248,0.25)" strokeWidth="2" />
            <circle cx="200" cy="115" r="28" stroke="rgba(255,106,0,0.7)" strokeWidth="2" />
            <path d="M40 80h50a40 40 0 0 1 0 70H40M360 80h-50a40 40 0 0 0 0 70h50" stroke="rgba(244,246,248,0.2)" strokeWidth="2" />
          </svg>
        </div>
        <div className="hero-content">
          <p className="hero-kicker">Palestine · Israel · Region</p>
          <h1 className="hero-title">{t.brand}</h1>
          <p className="hero-lead">{t.tagline}</p>
          <div className="cta-row">
            <Link className="btn btn-accent" to="/discover">
              {t.ctaPlay}
            </Link>
            <Link className="btn btn-ghost" to="/courts">
              {t.ctaCourt}
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t.top3}</h2>
          <Link className="section-link" to="/boards">
            {t.boards}
          </Link>
        </div>
        <div className="podium">
          {podium.map((p, i) => (
            <Link key={p.id} to={`/player/${p.id}`} className={`podium-card rank-${ranks[i]}`}>
              <div className="rank-badge">{ranks[i]}</div>
              <div className="podium-name">{loc(p.name, lang)}</div>
              <div className="podium-meta">
                {p.position} · {loc(p.city, lang)}
              </div>
              <div className="podium-pts">
                {p.points} {t.pts}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t.nearbyCourts}</h2>
          <Link className="section-link" to="/courts">
            {t.viewAll}
          </Link>
        </div>
        <div className="list">
          {courts.slice(0, 2).map((c) => (
            <Link key={c.id} to={`/court/${c.id}`} className="row-card">
              <div className="avatar">{c.indoor ? 'IN' : 'OUT'}</div>
              <div className="row-main">
                <h3 className="row-title">{loc(c.name, lang)}</h3>
                <p className="row-sub">
                  {loc(c.city, lang)} · ★ {c.rating}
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
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t.needPlayers}</h2>
          <Link className="section-link" to="/teams">
            {t.viewAll}
          </Link>
        </div>
        <div className="list">
          {looking.map((team) => (
            <Link key={team.id} to={`/team/${team.id}`} className="row-card">
              <div className="avatar">TM</div>
              <div className="row-main">
                <h3 className="row-title">{loc(team.name, lang)}</h3>
                <p className="row-sub">
                  {loc(team.city, lang)} · {loc(team.nextGame, lang)}
                </p>
              </div>
              <span className="chip ok">{t.looking}</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}
