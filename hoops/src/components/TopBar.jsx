import { Link } from 'react-router-dom'
import { useLang } from '../LangContext'

export function TopBar() {
  const { lang, setLang, langs, t } = useLang()

  return (
    <header className="topbar">
      <Link to="/" className="brand-mark" aria-label={t.brand}>
        <span className="brand-ball" aria-hidden />
        <span className="brand-text">{t.brand}</span>
      </Link>
      <div className="lang-switch" role="group" aria-label={t.language}>
        {langs.map((l) => (
          <button
            key={l.id}
            type="button"
            className={lang === l.id ? 'active' : ''}
            onClick={() => setLang(l.id)}
          >
            {l.label}
          </button>
        ))}
      </div>
    </header>
  )
}
