import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faFlag,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthProvider";
import {
  CONTACT_MODES,
  REPORT_KINDS,
  REPORT_STATUSES,
  getKindLabel,
  getStatusLabel,
} from "@/data/lost-found";
import { getSpeciesLabel } from "@/data/my-pets";
import {
  deleteLostFoundReport,
  describeLostFoundError,
  getLostFoundReport,
  listLostFoundReports,
  reportSuspiciousLostFound,
  sendLostFoundInbox,
  updateLostFoundReport,
} from "@/helpers/lost-found";
import { scoreLostFoundMatch } from "@/helpers/lost-found-match";
import { matchLostFoundWithAi } from "@/helpers/pet-ai-client";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME } from "@/data/site-config";
import LostFoundMap from "./LostFoundMap";
import "./LostFound.css";

const LostFoundDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [report, setReport] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useSeo({
    title: report
      ? `${report.petName || getKindLabel(report.kind)} | Lost & Found | ${SITE_NAME}`
      : `דיווח | Lost & Found | ${SITE_NAME}`,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const row = await getLostFoundReport(id);
        if (cancelled) return;
        if (!row) {
          setError("הדיווח לא נמצא");
          setReport(null);
          return;
        }
        setReport(row);
        const pool = await listLostFoundReports({ max: 80 });
        if (cancelled) return;
        const opposite =
          row.kind === REPORT_KINDS.LOST
            ? REPORT_KINDS.FOUND
            : REPORT_KINDS.LOST;
        const scored = pool
          .filter(
            (item) =>
              item.id !== row.id &&
              item.kind === opposite &&
              item.status !== REPORT_STATUSES.CLOSED &&
              item.status !== REPORT_STATUSES.REUNITED
          )
          .map((item) => ({
            item,
            ...scoreLostFoundMatch(row, item),
          }))
          .filter((rowScore) => rowScore.score >= 42)
          .sort((a, b) => b.score - a.score)
          .slice(0, 6);

        // Optionally refine top candidates with AI (falls back silently).
        const refined = [];
        for (const candidate of scored.slice(0, 3)) {
          try {
            const ai = await matchLostFoundWithAi({
              lost: row.kind === REPORT_KINDS.LOST ? row : candidate.item,
              found: row.kind === REPORT_KINDS.FOUND ? row : candidate.item,
              heuristicScore: candidate.score,
            });
            refined.push({
              ...candidate,
              score: ai.score || candidate.score,
              reasons:
                ai.reasons?.length > 0 ? ai.reasons : candidate.reasons,
              source: ai.source,
            });
          } catch (_err) {
            refined.push(candidate);
          }
        }
        const rest = scored.slice(3);
        setMatches(
          [...refined, ...rest].sort((a, b) => b.score - a.score).slice(0, 6)
        );
      } catch (err) {
        if (!cancelled) setError(describeLostFoundError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const isOwner = Boolean(
    currentUser?.uid && report?.userId && currentUser.uid === report.userId
  );

  const onStatus = async (status) => {
    if (!isOwner || !report) return;
    setBusy(true);
    try {
      await updateLostFoundReport(report.id, { status });
      setReport((prev) => ({ ...prev, status }));
      if (currentUser?.uid) {
        await sendLostFoundInbox({
          reportId: report.id,
          toUserId: currentUser.uid,
          fromUserId: currentUser.uid,
          text: `סטטוס הדיווח עודכן ל־${getStatusLabel(status)}`,
          type: "status",
        });
      }
    } catch (err) {
      setError(describeLostFoundError(err));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    if (!isOwner || !report) return;
    if (!window.confirm("למחוק את הדיווח?")) return;
    setBusy(true);
    try {
      await deleteLostFoundReport(report.id);
      navigate("/lost-found");
    } catch (err) {
      setError(describeLostFoundError(err));
      setBusy(false);
    }
  };

  const onFlag = async () => {
    if (!currentUser?.uid || !report) {
      navigate(`/login?next=${encodeURIComponent(`/lost-found/${id}`)}`);
      return;
    }
    const reason = window.prompt("תארו בקצרה למה הדיווח חשוד:");
    if (!reason) return;
    setBusy(true);
    try {
      await reportSuspiciousLostFound(report.id, {
        reporterId: currentUser.uid,
        reason,
      });
      alert("תודה — הדיווח נשלח לבדיקה.");
    } catch (err) {
      setError(describeLostFoundError(err));
    } finally {
      setBusy(false);
    }
  };

  const onSendMessage = async (e) => {
    e.preventDefault();
    if (!currentUser?.uid || !report) {
      navigate(`/login?next=${encodeURIComponent(`/lost-found/${id}`)}`);
      return;
    }
    if (!message.trim()) return;
    setBusy(true);
    try {
      await sendLostFoundInbox({
        reportId: report.id,
        toUserId: report.userId,
        fromUserId: currentUser.uid,
        text: message.trim(),
        type: "contact",
      });
      setMessage("");
      alert("ההודעה נשלחה דרך המערכת (יצירת קשר מאובטחת).");
    } catch (err) {
      setError(describeLostFoundError(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="lf-page" dir="rtl">
        <p className="lf-meta">טוען דיווח…</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="lf-page" dir="rtl">
        <p className="lf-meta">{error || "הדיווח לא נמצא"}</p>
        <Link to="/lost-found" className="lf-btn-secondary">
          חזרה ללוח
        </Link>
      </div>
    );
  }

  const contactLabel =
    CONTACT_MODES.find((item) => item.id === report.contactMode)?.label ||
    "באפליקציה";

  return (
    <div className="lf-page" dir="rtl">
      <header className="lf-hero">
        <p className="lf-kicker">
          <Link to="/lost-found">
            <FontAwesomeIcon icon={faArrowRight} /> חזרה
          </Link>
        </p>
        <h1>
          {report.petName || getKindLabel(report.kind)}{" "}
          <span
            className={`lf-badge lf-badge--${
              report.kind === "lost" ? "lost" : "found"
            }`}
          >
            {getKindLabel(report.kind)}
          </span>
        </h1>
        <p>
          סטטוס: <strong>{getStatusLabel(report.status)}</strong> ·{" "}
          {getSpeciesLabel(report.species)}
          {report.breed ? ` · ${report.breed}` : ""}
          {report.city ? ` · ${report.city}` : ""}
        </p>
      </header>

      {error ? <p className="lf-meta">{error}</p> : null}

      <div className="lf-detail-grid">
        <section className="lf-panel">
          {(report.photos || []).length > 0 ? (
            <div className="lf-photo-preview" style={{ marginBottom: 14 }}>
              {report.photos.map((src) => (
                <img key={src} src={src} alt={report.petName || "חיה"} />
              ))}
            </div>
          ) : (
            <p className="lf-meta">אין תמונות לדיווח זה.</p>
          )}

          <dl className="lf-dl">
            <div>
              <dt>צבע</dt>
              <dd>{report.color || "—"}</dd>
            </div>
            <div>
              <dt>גודל</dt>
              <dd>{report.size || "—"}</dd>
            </div>
            <div>
              <dt>סימנים</dt>
              <dd>{report.marks || "—"}</dd>
            </div>
            <div>
              <dt>תאריך אירוע</dt>
              <dd>
                {report.eventAt
                  ? new Date(report.eventAt).toLocaleString("he-IL")
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>יצירת קשר</dt>
              <dd>{contactLabel}</dd>
            </div>
          </dl>

          {report.description ? (
            <p style={{ marginTop: 12, whiteSpace: "pre-wrap" }}>
              {report.description}
            </p>
          ) : null}

          <p className="lf-safe-note">
            אל תמסרו חיה לפני אימות בעלות (תמונות ישנות, שבב, מסמכים). התאמות AI
            הן הסתברותיות בלבד.
          </p>

          {isOwner ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              {Object.values(REPORT_STATUSES).map((status) => (
                <button
                  key={status}
                  type="button"
                  className="lf-btn-secondary"
                  disabled={busy || report.status === status}
                  onClick={() => onStatus(status)}
                >
                  {getStatusLabel(status)}
                </button>
              ))}
              <button
                type="button"
                className="lf-btn-secondary"
                disabled={busy}
                onClick={onDelete}
              >
                <FontAwesomeIcon icon={faTrash} /> מחיקה
              </button>
            </div>
          ) : (
            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                className="lf-btn-secondary"
                disabled={busy}
                onClick={onFlag}
              >
                <FontAwesomeIcon icon={faFlag} /> דיווח על תוכן חשוד
              </button>
            </div>
          )}
        </section>

        <aside>
          <div className="lf-panel" style={{ marginBottom: 14 }}>
            <h3>מיקום משוער</h3>
            <LostFoundMap reports={[report]} height={280} />
            <p className="lf-meta">
              המיקום משוער בלבד — לא כתובת בית או פרטים פרטיים.
            </p>
          </div>

          {!isOwner && report.userId ? (
            <form className="lf-panel" onSubmit={onSendMessage}>
              <h3>יצירת קשר מאובטחת</h3>
              <p className="lf-meta">
                ההודעה נשלחת דרך Petzo לבעל הדיווח. מספר טלפון לא מוצג בפומבי
                אלא אם בחר לפרסם.
              </p>
              {report.contactMode === "phone" && report.contactPhone ? (
                <p>
                  טלפון שפורסם:{" "}
                  <a href={`tel:${report.contactPhone}`}>{report.contactPhone}</a>
                </p>
              ) : null}
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="כתבו הודעה קצרה…"
                required
              />
              <button type="submit" className="lf-btn" disabled={busy} style={{ marginTop: 10 }}>
                שליחת הודעה
              </button>
            </form>
          ) : null}

          <div className="lf-panel" style={{ marginTop: 14 }}>
            <h3>התאמות אפשריות (AI הסתברותי)</h3>
            <p className="lf-meta">
              לא אימות זהות — בדקו תמיד ידנית.
            </p>
            {matches.length === 0 ? (
              <p className="lf-meta">אין התאמות חזקות כרגע.</p>
            ) : (
              <div className="lf-list">
                {matches.map(({ item, score, reasons }) => (
                  <Link
                    key={item.id}
                    to={`/lost-found/${item.id}`}
                    className="lf-card"
                  >
                    <div className="lf-card-body">
                      <div className="lf-card-top">
                        <span
                          className={`lf-badge lf-badge--${
                            item.kind === "lost" ? "lost" : "found"
                          }`}
                        >
                          {getKindLabel(item.kind)}
                        </span>
                        <span className="lf-meta">
                          {Math.round(score * 100)}% דמיון
                        </span>
                      </div>
                      <h3>{item.petName || getSpeciesLabel(item.species)}</h3>
                      <p className="lf-meta">
                        {(reasons || []).slice(0, 3).join(" · ") || item.city}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default LostFoundDetail;
