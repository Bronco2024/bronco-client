import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBell, faPaw, faPlus } from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthProvider";
import {
  collectUpcomingReminders,
  listPetSubcollection,
  listUserPets,
} from "@/helpers/my-pets";
import { calcAgeFromBirthDate, formatDateHe } from "@/helpers/my-pets-age";
import { getSpeciesLabel } from "@/data/my-pets";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME } from "@/data/site-config";
import "./MyPets.css";

const MyPets = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [pets, setPets] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useSeo({
    title: `My Pets – חיותיי | ${SITE_NAME}`,
    description: "קבצים דיגיטליים לחיות המחמד — חיסונים, תורים ומסמכים במקום אחד.",
  });

  const load = useCallback(async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    setError("");
    try {
      const rows = await listUserPets(currentUser.uid);
      setPets(rows);
      const allReminders = [];
      await Promise.all(
        rows.map(async (pet) => {
          const [vaccinations, medications, appointments] = await Promise.all([
            listPetSubcollection(currentUser.uid, pet.id, "vaccinations", "nextDue"),
            listPetSubcollection(currentUser.uid, pet.id, "medications", "endDate"),
            listPetSubcollection(currentUser.uid, pet.id, "appointments", "at"),
          ]);
          allReminders.push(
            ...collectUpcomingReminders(pet, vaccinations, medications, appointments)
          );
        })
      );
      setReminders(allReminders.sort((a, b) => a.daysLeft - b.daysLeft));
    } catch (err) {
      console.error(err);
      setError("לא הצלחנו לטעון את חיותיי. נסו שוב.");
    } finally {
      setLoading(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    load();
  }, [load]);

  const empty = useMemo(() => !loading && pets.length === 0, [loading, pets.length]);

  return (
    <div className="mypets-page" dir="rtl">
      <header className="mypets-hero">
        <div>
          <p className="mypets-kicker">My Pets</p>
          <h1>חיותיי</h1>
          <p>
            תיקייה דיגיטלית לכל חיה — פרופיל, חיסונים, תורים ומסמכים, עם תזכורות
            חכמות.
          </p>
        </div>
        <div className="mypets-hero-actions">
          <button
            type="button"
            className="mypets-btn"
            onClick={() => navigate("/my-pets/new")}
          >
            <FontAwesomeIcon icon={faPlus} />
            הוסף חיה
          </button>
          <button
            type="button"
            className="mypets-btn-secondary"
            onClick={() => navigate("/lost-found")}
          >
            אבידות ומציאות
          </button>
        </div>
      </header>

      {reminders.length > 0 && (
        <section className="mypets-reminders" aria-label="תזכורות קרובות">
          <h2>
            <FontAwesomeIcon icon={faBell} /> תזכורות קרובות
          </h2>
          <ul>
            {reminders.slice(0, 6).map((item, index) => (
              <li key={`${item.petId}-${item.kind}-${index}`}>
                <Link to={`/my-pets/${item.petId}`}>{item.petName}</Link>
                <strong>{item.title}</strong>
                <span>
                  {item.daysLeft === 0
                    ? "היום"
                    : item.daysLeft === 1
                      ? "מחר"
                      : `בעוד ${item.daysLeft} ימים`}
                  {item.date ? ` · ${formatDateHe(item.date)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {loading ? (
        <div className="mypets-empty">
          <h2>טוען את חיותיי…</h2>
        </div>
      ) : error ? (
        <div className="mypets-empty">
          <h2>שגיאה</h2>
          <p>{error}</p>
          <button type="button" className="mypets-btn" onClick={load}>
            נסו שוב
          </button>
        </div>
      ) : empty ? (
        <div className="mypets-empty">
          <FontAwesomeIcon icon={faPaw} size="2x" />
          <h2>עדיין אין חיות בחשבון</h2>
          <p>צרו את התיק הראשון — ותוכלו לשמור חיסונים, תורים ומסמכים במקום אחד.</p>
          <button
            type="button"
            className="mypets-btn"
            onClick={() => navigate("/my-pets/new")}
          >
            <FontAwesomeIcon icon={faPlus} />
            הוסף חיה ראשונה
          </button>
        </div>
      ) : (
        <div className="mypets-grid">
          {pets.map((pet) => {
            const age = calcAgeFromBirthDate(pet.birthDate);
            return (
              <article key={pet.id} className="mypets-card">
                <button
                  type="button"
                  className="mypets-card-media"
                  onClick={() => navigate(`/my-pets/${pet.id}`)}
                >
                  <img
                    src={pet.photoUrl || "/petzo-logo.jpg"}
                    alt={pet.name || "חיה"}
                  />
                </button>
                <div className="mypets-card-body">
                  <h2>{pet.name || "ללא שם"}</h2>
                  <p className="mypets-card-meta">
                    {getSpeciesLabel(pet.species)}
                    {pet.breed ? ` · ${pet.breed}` : ""}
                    {age?.label ? ` · ${age.label}` : ""}
                  </p>
                  <div className="mypets-card-actions">
                    <button
                      type="button"
                      className="mypets-btn"
                      onClick={() => navigate(`/my-pets/${pet.id}`)}
                    >
                      פתח תיק
                    </button>
                    <button
                      type="button"
                      className="mypets-btn-secondary"
                      onClick={() => navigate(`/my-pets/${pet.id}/edit`)}
                    >
                      עריכה
                    </button>
                    <button
                      type="button"
                      className="mypets-btn-secondary"
                      onClick={() =>
                        navigate(
                          `/lost-found/new?kind=lost&petId=${encodeURIComponent(
                            pet.id
                          )}`
                        )
                      }
                    >
                      דיווח אבידה
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyPets;
