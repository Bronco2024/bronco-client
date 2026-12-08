import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'
import { loc } from '../i18n'
import { leaderboards, players } from '../data/mock'

const TABS = [
  { id: 'scorers', labelKey: 'boardScorers', unitKey: 'pts' },
  { id: 'threes', labelKey: 'boardThrees', unitKey: 'thr' },
  { id: 'assists', labelKey: 'boardAssists', unitKey: 'ast' },
  { id: 'rebounds', labelKey: 'boardRebounds', unitKey: 'reb' },
]

export function Boards() {
  const { lang, t } = useLang()
  const [tab, setTab] = useState('scorers')

  const rows = useMemo(() => {
    const board = leaderboards[tab] || []
    return board.map((row, i) => {
      const player = players.find((p) => p.id === row.id)
      return { rank: i + 1, player, value: row.value }
    })
  }, [tab])

  const active = TABS.find((x) => x.id === tab)

  return (
    <main className="page">
      <TopBar />
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 14 }}>
        {t.boards}
      </h1>
      <div className="board-tabs">
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            className={`filter-pill${tab === x.id ? ' active' : ''}`}
            onClick={() => setTab(x.id)}
          >
            {t[x.labelKey]}
          </button>
        ))}
      </div>
      <div className="list">
        {rows.map(({ rank, player, value }) =>
          player ? (
            <Link key={player.id} to={`/player/${player.id}`} className="row-card">
              <div className="avatar">{rank}</div>
              <div className="row-main">
                <h3 className="row-title">{loc(player.name, lang)}</h3>
                <p className="row-sub">
                  {player.position} · {loc(player.city, lang)}
                </p>
              </div>
              <div className="row-side">
                <div className="price">{value}</div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>
                  {t[active.unitKey]}
                </div>
              </div>
            </Link>
          ) : null,
        )}
      </div>
    </main>
  )
}
