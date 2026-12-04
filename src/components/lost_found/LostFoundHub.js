import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faLocationDot,
  faPaw,
  faSearch,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthProvider";
import {
  getKindLabel,
  getStatusLabel,
  LOST_FOUND_SPECIES,
  REPORT_KINDS,
} from "@/data/lost-found";
import {
  listLostFoundInbox,
  listLostFoundReports,
  markInboxRead,
} from "@/helpers/lost-found";
import { getSpeciesLabel } from "@/data/my-pets";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME } from "@/data/site-config";
import LostFoundMap from "./LostFoundMap";
import "./LostFound.css";

const LostFoundHub = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [reports, setReports] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [loading, setLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState("all");
  const [speciesFilter, setSpeciesFilter] = useState("all");
  const [queryText, setQueryText] = useState("");
  const [fromDate, setFromDate] = useState("");

  useSeo({
    title: `אבידות ומציאות | ${SITE_NAME}`,
    description:
      "דיווח על חיה אבודה או שנמצאה, מפה חיה, והתאמות הסתברותיות ב־Petzo.",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listLostFoundReports({ max: 120 });
      setReports(rows);
      if (currentUser?.uid) {
        const notes = await listLostFoundInbox(currentUser.uid);
        setInbox(notes.filter((n) => !n.read).slice(0, 8));
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    return reports.filter((row) => {
      if (kindFilter !== "all" && row.kind !== kindFilter) return false;
      if (speciesFilter !== "all" && row.species !== speciesFilter) return false;
      if (row.status === "closed") return false;
      if (fromMs != null && !Number.isNaN(fromMs)) {
        const eventMs = new Date(row.eventAt || row.createdAt?.toDate?.() || row.createdAt || 0).getTime();
        if (!Number.isNaN(eventMs) && eventMs < fromMs) return false;
      }
      if (!q) return true;
      const hay = [
        row.petName,
        row.breed,
        row.color,
        row.city,
        row.description,
        row.marks,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [reports, kindFilter, speciesFilter, queryText, fromDate]);

  return (
    <div className="lf-page" dir="rtl">
      <header className="lf-hero">
        <p className="lf-kicker">Lost &amp; Found</p>
        <h1>אבידות ומציאות</h1>
        <p>
          דיווח על חיה אבודה או שנמצאה, מפה חיה, והתראות על התאמות אפשריות —
          בלי לחשוף כתובת בית.
        </p>
      </header>

      <div className="lf-actions">
        <button
          type="button"
          className="lf-action-card lf-action-card--lost"
          onClick={() =>
            navigate(
              currentUser
                ? `/lost-found/new?kind=${REPORT_KINDS.LOST}`
                : `/login?next=${encodeURIComponent("/lost-found/new?kind=lost")}`
            )
          }
        >
          <FontAwesomeIcon icon={faSearch} />
          <strong>Lost Pet — דיווח על חיה אבודה</strong>
          <span>פרסמו תמונות, מיקום אחרון ופרטי קשר מאובטחים.</span>
        </button>
        <button
          type="button"
          className="lf-action-card lf-action-card--found"
          onClick={() =>
            navigate(
              currentUser
                ? `/lost-found/new?kind=${REPORT_KINDS.FOUND}`
                : `/login?next=${encodeURIComponent("/lost-found/new?kind=found")}`
            )
          }
        >
          <FontAwesomeIcon icon={faPaw} />
          <strong>Found Pet — דיווח על חיה שנמצאה</strong>
          <span>עזרו להחזיר חיה למשפחה — בלי לחשוף כתובת פרטית.</span>
        </button>
      </div>

      {inbox.length > 0 && (
        <section className="lf-inbox" aria-label="התראות">
          <h2>
            <FontAwesomeIcon icon={faBell} /> התראות התאמה
          </h2>
          <ul>
            {inbox.map((item) => (
              <li key={item.id}>
                <strong>{item.title}</strong>
                <p className="lf-meta">{item.body}</p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {item.reportId ? (
                    <Link to={`/lost-found/${item.reportId}`}>לדיווח שלי</Link>
                  ) : null}
                  {item.matchReportId ? (
                    <Link to={`/lost-found/${item.matchReportId}`}>
                      לדיווח הדומה
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    className="lf-btn-secondary"
                    onClick={() =>
                      markInboxRead(currentUser.uid, item.id).then(load)
                    }
                  >
                    סמן כנקרא
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="lf-panel">
        <h2>
          <FontAwesomeIcon icon={faLocationDot} /> מפה חיה
        </h2>
        <p className="lf-meta">
          סיכות כתומות = אבודות · ירוקות = נמצאו. לחצו לפרטים.
        </p>
        <LostFoundMap
          reports={filtered}
          onSelectReport={(report) => navigate(`/lost-found/${report.id}`)}
          height={380}
        />
      </section>

      <section className="lf-panel">
        <div className="lf-toolbar">
          <label>
            סוג דיווח
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
            >
              <option value="all">הכול</option>
              <option value="lost">אבודות</option>
              <option value="found">נמצאו</option>
            </select>
          </label>
          <label>
            סוג חיה
            <select
              value={speciesFilter}
              onChange={(e) => setSpeciesFilter(e.target.value)}
            >
              <option value="all">הכול</option>
              {LOST_FOUND_SPECIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            מתאריך
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </label>
          <label style={{ flex: 1, minWidth: 160 }}>
            חיפוש אזור / פרטים
            <input
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="עיר, צבע, גזע…"
            />
          </label>
        </div>

        {loading ? (
          <div className="lf-empty">
            <h3>טוען דיווחים…</h3>
          </div>
        ) : filtered.length === 0 ? (
          <div className="lf-empty">
            <h3>אין דיווחים להצגה</h3>
            <p>היו הראשונים לפרסם באזור שלכם.</p>
          </div>
        ) : (
          <div className="lf-grid">
            {filtered.map((report) => (
              <article key={report.id} className="lf-card">
                <button
                  type="button"
                  className="lf-card-media"
                  onClick={() => navigate(`/lost-found/${report.id}`)}
                >
                  <img
                    src={report.photos?.[0] || "/petzo-logo.jpg"}
                    alt={report.petName || "חיה"}
                  />
                </button>
                <div className="lf-card-body">
                  <span
                    className={`lf-badge lf-badge--${
                      report.kind === "lost" ? "lost" : "found"
                    }`}
                  >
                    {getKindLabel(report.kind)}
                  </span>
                  <h3>{report.petName || getSpeciesLabel(report.species)}</h3>
                  <p className="lf-meta">
                    {getSpeciesLabel(report.species)}
                    {report.city ? ` · ${report.city}` : ""}
                  </p>
                  <span className="lf-badge lf-badge--status">
                    {getStatusLabel(report.status)}
                  </span>
                  <button
                    type="button"
                    className="lf-btn"
                    onClick={() => navigate(`/lost-found/${report.id}`)}
                  >
                    פרטים
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default LostFoundHub;
