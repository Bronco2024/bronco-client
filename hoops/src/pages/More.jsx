import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { useLang } from '../LangContext'

export function More() {
  const { t } = useLang()

  return (
    <main className="page">
      <TopBar />
      <h1 className="section-title" style={{ fontSize: '1.4rem', marginBottom: 14 }}>
        {t.more}
      </h1>
      <p className="demo-banner">{t.demoNote}</p>
      <div className="list">
        <Link to="/referees" className="row-card">
          <div className="avatar">REF</div>
          <div className="row-main">
            <h3 className="row-title">{t.referees}</h3>
            <p className="row-sub">{t.bookRef}</p>
          </div>
        </Link>
        <Link to="/boards" className="row-card">
          <div className="avatar">TOP</div>
          <div className="row-main">
            <h3 className="row-title">{t.boards}</h3>
            <p className="row-sub">{t.top3}</p>
          </div>
        </Link>
        <Link to="/profile" className="row-card">
          <div className="avatar">ME</div>
          <div className="row-main">
            <h3 className="row-title">{t.profile}</h3>
            <p className="row-sub">Demo player</p>
          </div>
        </Link>
      </div>
    </main>
  )
}
