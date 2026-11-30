import { useEffect, useMemo, useState } from 'react'
import './App.css'
import {
  calcPourStart,
  defaultUnloadInput,
  formatDateTime,
  formatDrip,
} from './lib/calc'
import {
  loadProducts,
  loadTanks,
  newProduct,
  newTank,
  saveProducts,
  saveTanks,
} from './lib/storage'

const TABS = [
  { id: 'calc', label: 'חישוב מהיר' },
  { id: 'tanks', label: 'סדר מיכלים' },
  { id: 'products', label: 'מוצרים' },
]

export default function App() {
  const [tab, setTab] = useState('calc')
  const [products, setProducts] = useState(() => loadProducts())
  const [tanks, setTanks] = useState(() => loadTanks())

  const [quickProductId, setQuickProductId] = useState('')
  const [quickUnload, setQuickUnload] = useState(() => defaultUnloadInput())

  useEffect(() => {
    saveProducts(products)
  }, [products])

  useEffect(() => {
    saveTanks(tanks)
  }, [tanks])

  useEffect(() => {
    if (!quickProductId && products[0]) {
      setQuickProductId(products[0].id)
    }
  }, [products, quickProductId])

  const quickProduct = products.find((p) => p.id === quickProductId)
  const quickPour = useMemo(() => {
    if (!quickProduct) return null
    return calcPourStart(quickUnload, quickProduct.dripHours)
  }, [quickProduct, quickUnload])

  function updateProduct(id, patch) {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }

  function removeProduct(id) {
    setProducts((prev) => prev.filter((p) => p.id !== id))
    setTanks((prev) =>
      prev.map((t) => (t.productId === id ? { ...t, productId: '' } : t)),
    )
    if (quickProductId === id) {
      setQuickProductId('')
    }
  }

  function addProduct() {
    const p = newProduct({ name: 'מוצר חדש', dripHours: 10 })
    setProducts((prev) => [...prev, p])
  }

  function updateTank(id, patch) {
    setTanks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  function removeTank(id) {
    setTanks((prev) => prev.filter((t) => t.id !== id))
  }

  function moveTank(id, dir) {
    setTanks((prev) => {
      const idx = prev.findIndex((t) => t.id === id)
      if (idx < 0) return prev
      const next = idx + dir
      if (next < 0 || next >= prev.length) return prev
      const copy = [...prev]
      const [row] = copy.splice(idx, 1)
      copy.splice(next, 0, row)
      return copy
    })
  }

  function addTank() {
    const n = tanks.length + 1
    setTanks((prev) => [
      ...prev,
      newTank({
        label: `מיכל ${n}`,
        productId: products[0]?.id || '',
        unloadAt: defaultUnloadInput(),
      }),
    ])
  }

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="brand-kicker">תנובה · קו ייצור</p>
          <h1 className="brand-title">מחשבון מזיגה אוטומט</h1>
          <p className="brand-sub">
            מזין מוצר ושעת פריקה רצויה — מקבל מתי להתחיל מזיגה לפי זמן טפטוף.
            הנתונים נשמרים במכשיר שלך בלבד.
          </p>
        </div>
        <nav className="tabs" aria-label="ניווט">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab${tab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'calc' && (
        <section className="panel">
          <h2>חישוב מהיר</h2>
          <p className="panel-lead">
            דוגמה: פריקה ב־05:00 למוצר עם טפטוף 10 שעות → מזיגה ב־19:00 ביום שלפני.
          </p>
          <div className="form-grid">
            <label className="field">
              מוצר
              <select
                value={quickProductId}
                onChange={(e) => setQuickProductId(e.target.value)}
              >
                {products.length === 0 && <option value="">אין מוצרים</option>}
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatDrip(p.dripHours)})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              שעת פריקה רצויה
              <input
                type="datetime-local"
                value={quickUnload}
                onChange={(e) => setQuickUnload(e.target.value)}
              />
            </label>
          </div>

          {quickProduct && quickPour ? (
            <div className="result-card">
              <p className="label">להתחיל מזיגה ב־</p>
              <p className="value">{formatDateTime(quickPour)}</p>
              <p className="meta">
                {quickProduct.name} · טפטוף {formatDrip(quickProduct.dripHours)} ·
                פריקה ב־{formatDateTime(new Date(quickUnload))}
              </p>
            </div>
          ) : (
            <p className="hint">בחר מוצר והזן שעת פריקה כדי לראות תוצאה.</p>
          )}
        </section>
      )}

      {tab === 'tanks' && (
        <section className="panel">
          <h2>סדר מיכלי החמצה</h2>
          <p className="panel-lead">
            הוסף מיכלים לפי הסדר באולם, בחר מוצר לכל מיכל ושעת פריקה — והמערכת
            תחשב מתי להתחיל מזיגה לכל אחד.
          </p>

          <div className="tank-list">
            {tanks.length === 0 && (
              <p className="empty">עדיין אין מיכלים. לחץ «הוסף מיכל» להתחלה.</p>
            )}
            {tanks.map((tank, index) => {
              const product = products.find((p) => p.id === tank.productId)
              const pour = product
                ? calcPourStart(tank.unloadAt, product.dripHours)
                : null
              return (
                <article key={tank.id} className="tank-row">
                  <div className="tank-ord" aria-hidden>
                    {index + 1}
                  </div>
                  <div className="tank-fields">
                    <label className="field">
                      שם / מספר מיכל
                      <input
                        value={tank.label}
                        onChange={(e) =>
                          updateTank(tank.id, { label: e.target.value })
                        }
                        placeholder={`מיכל ${index + 1}`}
                      />
                    </label>
                    <label className="field">
                      מוצר
                      <select
                        value={tank.productId}
                        onChange={(e) =>
                          updateTank(tank.id, { productId: e.target.value })
                        }
                      >
                        <option value="">בחר מוצר…</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      שעת פריקה
                      <input
                        type="datetime-local"
                        value={tank.unloadAt}
                        onChange={(e) =>
                          updateTank(tank.id, { unloadAt: e.target.value })
                        }
                      />
                    </label>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => moveTank(tank.id, -1)}
                        disabled={index === 0}
                        aria-label="הזז למעלה"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => moveTank(tank.id, 1)}
                        disabled={index === tanks.length - 1}
                        aria-label="הזז למטה"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => removeTank(tank.id)}
                      >
                        מחק
                      </button>
                    </div>

                    {pour ? (
                      <div className="tank-result">
                        התחלת מזיגה:{' '}
                        <strong>{formatDateTime(pour)}</strong>
                        {product ? ` · טפטוף ${formatDrip(product.dripHours)}` : ''}
                      </div>
                    ) : (
                      <div className="tank-result missing">
                        חסר מוצר או שעת פריקה לחישוב.
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>

          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={addTank}>
              הוסף מיכל
            </button>
            {tanks.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setTanks([])}
              >
                נקה רשימה
              </button>
            )}
          </div>
        </section>
      )}

      {tab === 'products' && (
        <section className="panel">
          <h2>הגדרת מוצרים</h2>
          <p className="panel-lead">
            לכל מוצר מגדירים זמן טפטוף בשעות. אפשר להוסיף ולעדכן בהמשך בלי לגעת
            בחישובים.
          </p>

          <div className="product-list">
            {products.length === 0 && (
              <p className="empty">אין מוצרים. הוסף את הראשון.</p>
            )}
            {products.map((p) => (
              <div key={p.id} className="product-row">
                <label className="field">
                  שם מוצר
                  <input
                    value={p.name}
                    onChange={(e) => updateProduct(p.id, { name: e.target.value })}
                  />
                </label>
                <label className="field">
                  זמן טפטוף (שעות)
                  <input
                    type="number"
                    min="0"
                    step="0.25"
                    value={p.dripHours}
                    onChange={(e) =>
                      updateProduct(p.id, {
                        dripHours: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => removeProduct(p.id)}
                  >
                    מחק
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={addProduct}>
              הוסף מוצר
            </button>
          </div>
          <p className="hint">
            כרגע מוגדר לדוגמה «טבעי 25%» עם 10 שעות טפטוף — תעדכן את שאר המוצרים
            כשיהיו לך המספרים.
          </p>
        </section>
      )}
    </div>
  )
}
