import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faMagic,
  faPlus,
  faTrash,
  faShareNodes,
} from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthProvider";
import {
  DOCUMENT_TYPES,
  getSexLabel,
  getSpeciesLabel,
  PET_DETAIL_TABS,
} from "@/data/my-pets";
import {
  addPetSubItem,
  deletePetSubItem,
  deleteUserPet,
  disablePetPublicCard,
  enablePetPublicCard,
  fileToDataUrl,
  getUserPet,
  listPetSubcollection,
  normalizeVaccinationDraft,
  sortWeightAsc,
  updateUserPet,
  uploadPetDocumentFile,
} from "@/helpers/my-pets";
import {
  calcAgeFromBirthDate,
  daysUntil,
  formatDateHe,
} from "@/helpers/my-pets-age";
import { scanVaccinationBookWithAi } from "@/helpers/pet-ai-client";
import Modal from "@components/utils/modal/Modal";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME, SITE_URL } from "@/data/site-config";
import "./MyPets.css";

const emptyVax = { name: "", date: "", nextDue: "", vetName: "", notes: "" };

const PetDetail = () => {
  const { petId } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [pet, setPet] = useState(null);
  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [vaccinations, setVaccinations] = useState([]);
  const [medical, setMedical] = useState([]);
  const [medications, setMedications] = useState([]);
  const [weights, setWeights] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [vaxForm, setVaxForm] = useState(emptyVax);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState("");
  const [scanDrafts, setScanDrafts] = useState([]);
  const [scanImageUrl, setScanImageUrl] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareFields, setShareFields] = useState({
    showMicrochip: true,
    showOwnerPhone: true,
    showOwnerName: true,
    showHealthNotes: true,
    showAllergies: true,
  });

  useSeo({
    title: `${pet?.name || "תיק חיה"} | My Pets | ${SITE_NAME}`,
  });

  const refreshLists = useCallback(async () => {
    if (!currentUser?.uid || !petId) return;
    const [v, m, meds, w, a, d] = await Promise.all([
      listPetSubcollection(currentUser.uid, petId, "vaccinations", "date"),
      listPetSubcollection(currentUser.uid, petId, "medical", "date"),
      listPetSubcollection(currentUser.uid, petId, "medications", "startDate"),
      listPetSubcollection(currentUser.uid, petId, "weight", "date"),
      listPetSubcollection(currentUser.uid, petId, "appointments", "at"),
      listPetSubcollection(currentUser.uid, petId, "documents", "uploadedAt"),
    ]);
    setVaccinations(v);
    setMedical(m);
    setMedications(meds);
    setWeights(w);
    setAppointments(a);
    setDocuments(d);
  }, [currentUser?.uid, petId]);

  const load = useCallback(async () => {
    if (!currentUser?.uid || !petId) return;
    setLoading(true);
    setError("");
    try {
      const row = await getUserPet(currentUser.uid, petId);
      if (!row) {
        setError("החיה לא נמצאה");
        setPet(null);
        return;
      }
      setPet(row);
      await refreshLists();
    } catch (err) {
      console.error(err);
      setError("טעינת התיק נכשלה");
    } finally {
      setLoading(false);
    }
  }, [currentUser?.uid, petId, refreshLists]);

  useEffect(() => {
    load();
  }, [load]);

  const age = useMemo(
    () => calcAgeFromBirthDate(pet?.birthDate),
    [pet?.birthDate]
  );

  const weightSeries = useMemo(() => sortWeightAsc(weights), [weights]);
  const maxWeight = useMemo(
    () =>
      Math.max(0, ...weightSeries.map((row) => Number(row.kg) || 0)) || 1,
    [weightSeries]
  );

  const upcoming = useMemo(() => {
    if (!pet) return [];
    return vaccinations
      .map((row) => ({ ...row, daysLeft: daysUntil(row.nextDue) }))
      .filter((row) => row.daysLeft != null && row.daysLeft >= 0)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 3);
  }, [pet, vaccinations]);

  const addSimpleItem = async (collectionName, data, resetForm) => {
    await addPetSubItem(currentUser.uid, petId, collectionName, data);
    if (resetForm) resetForm();
    await refreshLists();
  };

  const onAddVaccination = async (e) => {
    e.preventDefault();
    if (!vaxForm.name || !vaxForm.date) return;
    await addSimpleItem("vaccinations", { ...vaxForm }, () =>
      setVaxForm(emptyVax)
    );
  };

  const onScanFile = async (file) => {
    if (!file) return;
    setScanBusy(true);
    setScanError("");
    setScanDrafts([]);
    try {
      const dataUrl = await fileToDataUrl(file);
      setScanImageUrl(dataUrl);
      const uploaded = await uploadPetDocumentFile(
        currentUser.uid,
        petId,
        file
      );
      const result = await scanVaccinationBookWithAi({
        imageDataUrl: dataUrl,
        petId,
        petSpecies: pet?.species,
      });
      const drafts = (result.vaccinations || []).map((row) =>
        normalizeVaccinationDraft({
          ...row,
          sourceImageUrl: uploaded.url,
        })
      );
      if (!drafts.length) {
        setScanError(
          result.message ||
            "לא זוהו חיסונים ברורים בתמונה. הזינו ידנית או נסו תמונה חדה יותר."
        );
      }
      setScanDrafts(
        drafts.map((row) => ({
          ...row,
          sourceImageUrl: uploaded.url,
        }))
      );
      if (result.warnings?.length) {
        setScanError(result.warnings.join(" · "));
      }
    } catch (err) {
      console.error(err);
      setScanError(err.message || "הסריקה נכשלה");
    } finally {
      setScanBusy(false);
    }
  };

  const saveApprovedScans = async () => {
    const approved = scanDrafts.filter((row) => row.name && row.date);
    for (const row of approved) {
      await addPetSubItem(currentUser.uid, petId, "vaccinations", {
        name: row.name,
        date: row.date || null,
        nextDue: row.nextDue || null,
        vetName: row.vetName || "",
        notes: row.notes || "",
        sourceImageUrl: row.sourceImageUrl || scanImageUrl || "",
        source: "ai_scan_reviewed",
      });
    }
    setScanDrafts([]);
    setScanImageUrl("");
    await refreshLists();
    setTab("vaccinations");
  };

  const onDeletePet = async () => {
    await deleteUserPet(currentUser.uid, petId);
    navigate("/my-pets");
  };

  const onToggleShare = async () => {
    setShareBusy(true);
    try {
      if (pet.publicShareEnabled && pet.publicShareId) {
        await disablePetPublicCard(currentUser.uid, pet);
        setPet((prev) => ({ ...prev, publicShareEnabled: false }));
      } else {
        const shareId = await enablePetPublicCard(currentUser.uid, pet, {
          ...shareFields,
          ownerPhone: pet.ownerPhone,
          ownerName: pet.ownerName || currentUser.email,
          healthNotes: pet.notes,
          allergies: pet.allergies,
        });
        setPet((prev) => ({
          ...prev,
          publicShareId: shareId,
          publicShareEnabled: true,
        }));
      }
    } finally {
      setShareBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mypets-page" dir="rtl">
        <div className="mypets-empty">
          <h2>טוען תיק…</h2>
        </div>
      </div>
    );
  }

  if (!pet) {
    return (
      <div className="mypets-page" dir="rtl">
        <div className="mypets-empty">
          <h2>{error || "לא נמצא"}</h2>
          <Link to="/my-pets">חזרה לחיותיי</Link>
        </div>
      </div>
    );
  }

  const shareUrl = pet.publicShareId
    ? `${SITE_URL}/pet-card/${pet.publicShareId}`
    : "";

  return (
    <div className="mypets-page" dir="rtl">
      <div className="mypets-detail-top">
        <div className="mypets-detail-photo">
          <img src={pet.photoUrl || "/petzo-logo.jpg"} alt={pet.name} />
        </div>
        <div className="mypets-detail-copy">
          <p className="mypets-kicker">My Pets</p>
          <h1>{pet.name}</h1>
          <p className="mypets-card-meta">
            {getSpeciesLabel(pet.species)}
            {pet.breed ? ` · ${pet.breed}` : ""}
            {age?.label ? ` · ${age.label}` : ""}
            {` · ${getSexLabel(pet.sex)}`}
          </p>
          {upcoming.length > 0 && (
            <p className="mypets-card-meta">
              תזכורת קרובה: {upcoming[0].name} ·{" "}
              {formatDateHe(upcoming[0].nextDue)}
            </p>
          )}
          <div className="mypets-card-actions">
            <button
              type="button"
              className="mypets-btn-secondary"
              onClick={() => navigate(`/my-pets/${petId}/edit`)}
            >
              עריכת פרופיל
            </button>
            <button
              type="button"
              className="mypets-btn-secondary"
              onClick={() =>
                navigate(
                  `/lost-found/new?kind=lost&petId=${encodeURIComponent(petId)}`
                )
              }
            >
              דיווח אבידה
            </button>
            <button
              type="button"
              className="mypets-btn-secondary"
              onClick={() => navigate("/my-pets")}
            >
              כל החיות
            </button>
            <button
              type="button"
              className="mypets-btn-danger"
              onClick={() => setConfirmDelete(true)}
            >
              <FontAwesomeIcon icon={faTrash} />
              מחיקה
            </button>
          </div>
        </div>
      </div>

      <nav className="mypets-tabs" aria-label="חלקי התיק">
        {PET_DETAIL_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`mypets-tab${tab === item.id ? " is-active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "overview" && (
        <section className="mypets-panel">
          <h2>סקירה</h2>
          <div className="mypets-form-grid">
            <p>
              <strong>צבע:</strong> {pet.color || "—"}
            </p>
            <p>
              <strong>משקל:</strong>{" "}
              {pet.weightKg != null ? `${pet.weightKg} ק״ג` : "—"}
            </p>
            <p>
              <strong>שבב:</strong> {pet.microchipId || "—"}
            </p>
            <p>
              <strong>הצטרף למשפחה:</strong> {formatDateHe(pet.joinedAt) || "—"}
            </p>
            <p className="mypets-span-2">
              <strong>הערות:</strong> {pet.notes || "—"}
            </p>
          </div>
        </section>
      )}

      {tab === "vaccinations" && (
        <section className="mypets-panel">
          <h2>מחברת חיסונים דיגיטלית</h2>

          <div className="mypets-scan-box">
            <h3>
              <FontAwesomeIcon icon={faMagic} /> Scan Vaccination Book with AI
            </h3>
            <p className="mypets-card-meta">
              צלמו או העלו את מחברת החיסונים. ה־AI יחלץ רק מה שכתוב בבירור —
              ותאשרו לפני השמירה.
            </p>
            <div className="mypets-scan-actions">
              <label className="mypets-btn">
                {scanBusy ? "סורק…" : "העלאת / צילום מחברת"}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={scanBusy}
                  onChange={(e) => onScanFile(e.target.files?.[0])}
                />
              </label>
            </div>
            {scanError ? <p className="mypets-card-meta">{scanError}</p> : null}
            {scanDrafts.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <p>
                  <strong>לאישור לפני שמירה</strong> — תקנו כל שורה לא ברורה.
                </p>
                {scanDrafts.map((row, index) => (
                  <div
                    key={index}
                    className={`mypets-review-row${
                      row.needsReview || !row.name || !row.date ? " is-warn" : ""
                    }`}
                  >
                    <label>
                      שם חיסון
                      <input
                        value={row.name}
                        onChange={(e) => {
                          const next = [...scanDrafts];
                          next[index] = { ...row, name: e.target.value };
                          setScanDrafts(next);
                        }}
                      />
                    </label>
                    <label>
                      תאריך
                      <input
                        type="date"
                        value={row.date || ""}
                        onChange={(e) => {
                          const next = [...scanDrafts];
                          next[index] = { ...row, date: e.target.value };
                          setScanDrafts(next);
                        }}
                      />
                    </label>
                    <label>
                      מנה הבאה (רק אם כתוב במסמך)
                      <input
                        type="date"
                        value={row.nextDue || ""}
                        onChange={(e) => {
                          const next = [...scanDrafts];
                          next[index] = { ...row, nextDue: e.target.value };
                          setScanDrafts(next);
                        }}
                      />
                    </label>
                    <label>
                      וטרינר / מרפאה
                      <input
                        value={row.vetName}
                        onChange={(e) => {
                          const next = [...scanDrafts];
                          next[index] = { ...row, vetName: e.target.value };
                          setScanDrafts(next);
                        }}
                      />
                    </label>
                  </div>
                ))}
                <div className="mypets-scan-actions">
                  <button
                    type="button"
                    className="mypets-btn"
                    onClick={saveApprovedScans}
                  >
                    שמור רשומות מאושרות
                  </button>
                  <button
                    type="button"
                    className="mypets-btn-secondary"
                    onClick={() => {
                      setScanDrafts([]);
                      setScanImageUrl("");
                    }}
                  >
                    ביטול
                  </button>
                </div>
              </div>
            )}
          </div>

          <form className="mypets-stack" onSubmit={onAddVaccination}>
            <h3>הוספה ידנית</h3>
            <div className="mypets-form-grid">
              <label>
                שם החיסון
                <input
                  required
                  value={vaxForm.name}
                  onChange={(e) =>
                    setVaxForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                />
              </label>
              <label>
                תאריך לקיחה
                <input
                  type="date"
                  required
                  value={vaxForm.date}
                  onChange={(e) =>
                    setVaxForm((prev) => ({ ...prev, date: e.target.value }))
                  }
                />
              </label>
              <label>
                מנה הבאה
                <input
                  type="date"
                  value={vaxForm.nextDue}
                  onChange={(e) =>
                    setVaxForm((prev) => ({ ...prev, nextDue: e.target.value }))
                  }
                />
              </label>
              <label>
                וטרינר / מרפאה
                <input
                  value={vaxForm.vetName}
                  onChange={(e) =>
                    setVaxForm((prev) => ({ ...prev, vetName: e.target.value }))
                  }
                />
              </label>
              <label className="mypets-span-2">
                הערות
                <textarea
                  value={vaxForm.notes}
                  onChange={(e) =>
                    setVaxForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                />
              </label>
            </div>
            <button type="submit" className="mypets-btn" style={{ marginTop: 10 }}>
              <FontAwesomeIcon icon={faPlus} />
              הוסף חיסון
            </button>
          </form>

          <ul className="mypets-list" style={{ marginTop: 16 }}>
            {vaccinations.map((row) => (
              <li key={row.id} className="mypets-list-item">
                <header>
                  <div>
                    <h3>{row.name}</h3>
                    <p>
                      {formatDateHe(row.date)}
                      {row.nextDue
                        ? ` · הבא: ${formatDateHe(row.nextDue)}`
                        : ""}
                      {row.vetName ? ` · ${row.vetName}` : ""}
                    </p>
                    {row.notes ? <p>{row.notes}</p> : null}
                    {row.sourceImageUrl ? (
                      <p>
                        <a href={row.sourceImageUrl} target="_blank" rel="noreferrer">
                          תמונת מקור
                        </a>
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="mypets-btn-danger"
                    onClick={() =>
                      deletePetSubItem(
                        currentUser.uid,
                        petId,
                        "vaccinations",
                        row.id
                      ).then(refreshLists)
                    }
                  >
                    מחק
                  </button>
                </header>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "medical" && (
        <SubFormPanel
          title="רשומה רפואית"
          fields={[
            { name: "title", label: "כותרת / אבחנה", required: true },
            { name: "date", label: "תאריך", type: "date", required: true },
            { name: "vetName", label: "וטרינר" },
            { name: "notes", label: "הערות", type: "textarea" },
          ]}
          rows={medical}
          onAdd={(data) => addSimpleItem("medical", data)}
          onDelete={(id) =>
            deletePetSubItem(currentUser.uid, petId, "medical", id).then(
              refreshLists
            )
          }
        />
      )}

      {tab === "medications" && (
        <SubFormPanel
          title="תרופות וטיפולים"
          fields={[
            { name: "name", label: "שם התרופה", required: true },
            { name: "dose", label: "מינון" },
            { name: "frequency", label: "תדירות" },
            { name: "startDate", label: "התחלה", type: "date" },
            { name: "endDate", label: "סיום", type: "date" },
            { name: "notes", label: "הערות", type: "textarea" },
          ]}
          rows={medications}
          titleKey="name"
          onAdd={(data) => addSimpleItem("medications", data)}
          onDelete={(id) =>
            deletePetSubItem(currentUser.uid, petId, "medications", id).then(
              refreshLists
            )
          }
        />
      )}

      {tab === "weight" && (
        <section className="mypets-panel">
          <h2>מעקב משקל</h2>
          {weightSeries.length > 0 && (
            <div className="mypets-weight-chart" aria-hidden="true">
              {weightSeries.map((row) => (
                <div
                  key={row.id}
                  className="mypets-weight-bar"
                  style={{
                    height: `${Math.max(
                      8,
                      ((Number(row.kg) || 0) / maxWeight) * 100
                    )}%`,
                  }}
                >
                  <span>{row.kg}</span>
                </div>
              ))}
            </div>
          )}
          <SubFormPanel
            embedded
            title=""
            fields={[
              { name: "kg", label: "משקל (ק״ג)", type: "number", required: true },
              { name: "date", label: "תאריך", type: "date", required: true },
              { name: "notes", label: "הערות", type: "textarea" },
            ]}
            rows={weights}
            titleKey="kg"
            titleSuffix=" ק״ג"
            onAdd={async (data) => {
              await addSimpleItem("weight", {
                ...data,
                kg: Number(data.kg),
              });
              if (data.kg) {
                await updateUserPet(currentUser.uid, petId, {
                  weightKg: Number(data.kg),
                });
                setPet((prev) => ({ ...prev, weightKg: Number(data.kg) }));
              }
            }}
            onDelete={(id) =>
              deletePetSubItem(currentUser.uid, petId, "weight", id).then(
                refreshLists
              )
            }
          />
        </section>
      )}

      {tab === "appointments" && (
        <SubFormPanel
          title="תורים אצל הווטרינר"
          fields={[
            { name: "title", label: "סיבת הביקור", required: true },
            { name: "clinic", label: "מרפאה / רופא" },
            { name: "at", label: "תאריך ושעה", type: "datetime-local", required: true },
            { name: "notes", label: "הערות", type: "textarea" },
            { name: "outcome", label: "תוצאת הביקור", type: "textarea" },
          ]}
          rows={appointments}
          dateKey="at"
          onAdd={(data) => addSimpleItem("appointments", data)}
          onDelete={(id) =>
            deletePetSubItem(currentUser.uid, petId, "appointments", id).then(
              refreshLists
            )
          }
        />
      )}

      {tab === "documents" && (
        <section className="mypets-panel">
          <h2>מסמכים</h2>
          <form
            className="mypets-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const file = fd.get("file");
              if (!file || !file.name) return;
              const uploaded = await uploadPetDocumentFile(
                currentUser.uid,
                petId,
                file
              );
              await addPetSubItem(currentUser.uid, petId, "documents", {
                title: String(fd.get("title") || file.name),
                type: String(fd.get("type") || "other"),
                url: uploaded.url,
                storagePath: uploaded.storagePath,
                uploadedAt: new Date().toISOString(),
              });
              e.currentTarget.reset();
              await refreshLists();
            }}
          >
            <div className="mypets-form-grid">
              <label>
                כותרת
                <input name="title" placeholder="לדוגמה: תוצאות דם" />
              </label>
              <label>
                סוג
                <select name="type" defaultValue="other">
                  {DOCUMENT_TYPES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mypets-span-2">
                קובץ / תמונה
                <input name="file" type="file" required />
              </label>
            </div>
            <button type="submit" className="mypets-btn" style={{ marginTop: 10 }}>
              העלאת מסמך
            </button>
          </form>
          <ul className="mypets-list" style={{ marginTop: 16 }}>
            {documents.map((row) => (
              <li key={row.id} className="mypets-list-item">
                <header>
                  <div>
                    <h3>{row.title}</h3>
                    <p>
                      {DOCUMENT_TYPES.find((d) => d.id === row.type)?.label ||
                        row.type}
                      {row.uploadedAt
                        ? ` · ${formatDateHe(row.uploadedAt)}`
                        : ""}
                    </p>
                    {row.url ? (
                      <p>
                        <a href={row.url} target="_blank" rel="noreferrer">
                          פתיחה
                        </a>
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="mypets-btn-danger"
                    onClick={() =>
                      deletePetSubItem(
                        currentUser.uid,
                        petId,
                        "documents",
                        row.id
                      ).then(refreshLists)
                    }
                  >
                    מחק
                  </button>
                </header>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "emergency" && (
        <section className="mypets-panel">
          <h2>
            <FontAwesomeIcon icon={faShareNodes} /> כרטיס חירום
          </h2>
          <p className="mypets-card-meta">
            בחרו מה לשתף בקישור הציבורי. אפשר לכבות בכל רגע.
          </p>
          <div className="mypets-checkboxes">
            {[
              ["showMicrochip", "מספר שבב"],
              ["showOwnerName", "שם הבעלים"],
              ["showOwnerPhone", "טלפון ליצירת קשר"],
              ["showHealthNotes", "הערות בריאות"],
              ["showAllergies", "אלרגיות"],
            ].map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={Boolean(shareFields[key])}
                  onChange={(e) =>
                    setShareFields((prev) => ({
                      ...prev,
                      [key]: e.target.checked,
                    }))
                  }
                />
                {label}
              </label>
            ))}
          </div>
          <div className="mypets-card-actions">
            <button
              type="button"
              className="mypets-btn"
              disabled={shareBusy}
              onClick={onToggleShare}
            >
              {pet.publicShareEnabled ? "כיבוי שיתוף" : "הפעלת כרטיס חירום"}
            </button>
          </div>
          {pet.publicShareEnabled && shareUrl ? (
            <p className="mypets-share-link">{shareUrl}</p>
          ) : null}
        </section>
      )}

      <Modal
        isVisible={confirmDelete}
        title="מחיקת חיה"
        onClose={() => setConfirmDelete(false)}
      >
        <div className="modal-content-custom">
          <p>למחוק את {pet.name} ואת כל הנתונים הרפואיים?</p>
          <div className="modal-buttons-custom">
            <button
              className="cancel-button"
              onClick={() => setConfirmDelete(false)}
            >
              ביטול
            </button>
            <button className="confirm-delete-button" onClick={onDeletePet}>
              מחק
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

const SubFormPanel = ({
  title,
  fields,
  rows,
  onAdd,
  onDelete,
  titleKey = "title",
  titleSuffix = "",
  dateKey = "date",
  embedded = false,
}) => {
  const [form, setForm] = useState({});
  const Wrapper = embedded ? "div" : "section";
  return (
    <Wrapper className={embedded ? "" : "mypets-panel"}>
      {title ? <h2>{title}</h2> : null}
      <form
        className="mypets-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          await onAdd(form);
          setForm({});
        }}
      >
        <div className="mypets-form-grid">
          {fields.map((field) => (
            <label
              key={field.name}
              className={field.type === "textarea" ? "mypets-span-2" : ""}
            >
              {field.label}
              {field.type === "textarea" ? (
                <textarea
                  required={field.required}
                  value={form[field.name] || ""}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, [field.name]: e.target.value }))
                  }
                />
              ) : (
                <input
                  type={field.type || "text"}
                  required={field.required}
                  step={field.type === "number" ? "0.1" : undefined}
                  value={form[field.name] || ""}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, [field.name]: e.target.value }))
                  }
                />
              )}
            </label>
          ))}
        </div>
        <button type="submit" className="mypets-btn" style={{ marginTop: 10 }}>
          <FontAwesomeIcon icon={faPlus} />
          הוספה
        </button>
      </form>
      <ul className="mypets-list" style={{ marginTop: 16 }}>
        {rows.map((row) => (
          <li key={row.id} className="mypets-list-item">
            <header>
              <div>
                <h3>
                  {row[titleKey] || row.name || row.title || "רשומה"}
                  {titleSuffix}
                </h3>
                <p>
                  {row[dateKey] || row.date
                    ? formatDateHe(row[dateKey] || row.date)
                    : ""}
                  {row.clinic ? ` · ${row.clinic}` : ""}
                  {row.vetName ? ` · ${row.vetName}` : ""}
                  {row.dose ? ` · ${row.dose}` : ""}
                </p>
                {row.notes ? <p>{row.notes}</p> : null}
                {row.outcome ? <p>{row.outcome}</p> : null}
              </div>
              <button
                type="button"
                className="mypets-btn-danger"
                onClick={() => onDelete(row.id)}
              >
                מחק
              </button>
            </header>
          </li>
        ))}
      </ul>
    </Wrapper>
  );
};

export default PetDetail;
