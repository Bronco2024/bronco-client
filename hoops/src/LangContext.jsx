import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { LANGS, t as dict } from './i18n'

const LangContext = createContext(null)

export function LangProvider({ children }) {
  const [lang, setLang] = useState('ar')

  useEffect(() => {
    const meta = LANGS.find((l) => l.id === lang) || LANGS[0]
    document.documentElement.lang = meta.id
    document.documentElement.dir = meta.dir
  }, [lang])

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t: dict[lang] || dict.ar,
      langs: LANGS,
    }),
    [lang],
  )

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useLang() {
  const ctx = useContext(LangContext)
  if (!ctx) throw new Error('useLang outside provider')
  return ctx
}
