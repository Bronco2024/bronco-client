import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSave } from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthProvider";
import {
  PET_SEX_OPTIONS,
  PET_SPECIES,
  REMINDER_OFFSET_OPTIONS,
} from "@/data/my-pets";
import {
  createUserPet,
  describePetsError,
  getUserPet,
  updateUserPet,
  uploadPetPhoto,
} from "@/helpers/my-pets";
import { calcAgeFromBirthDate } from "@/helpers/my-pets-age";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME } from "@/data/site-config";
import "./MyPets.css";

const emptyForm = {
  name: "",
  species: "dog",
  breed: "",
  birthDate: "",
  sex: "unknown",
  color: "",
  weightKg: "",
  microchipId: "",
  joinedAt: "",
  notes: "",
  ownerPhone: "",
  ownerName: "",
  reminderDaysBefore: 7,
  photoUrl: "",
};

const PetEditor = () => {
  const { petId } = useParams();
  const isNew = !petId || petId === "new";
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [form, setForm] = useState(emptyForm);
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!isNew);

  useSeo({
    title: `${isNew ? "הוספת חיה" : "עריכת חיה"} | My Pets | ${SITE_NAME}`,
  });

  useEffect(() => {
    if (isNew || !currentUser?.uid) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const pet = await getUserPet(currentUser.uid, petId);
        if (!pet) {
          setError("החיה לא נמצאה");
          return;
        }
        if (cancelled) return;
        setForm({
          ...emptyForm,
          ...pet,
          birthDate: pet.birthDate || "",
          joinedAt: pet.joinedAt || "",
          weightKg: pet.weightKg ?? "",
          reminderDaysBefore: pet.reminderDaysBefore ?? 7,
        });
      } catch (err) {
        console.error(err);
        if (!cancelled) setError("טעינת החיה נכשלה");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isNew, petId, currentUser?.uid]);

  const age = calcAgeFromBirthDate(form.birthDate);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.uid) return;
    if (!String(form.name || "").trim()) {
      setError("נא למלא שם לחיה");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = {
        name: String(form.name).trim(),
        species: form.species,
        breed: String(form.breed || "").trim(),
        birthDate: form.birthDate || null,
        sex: form.sex,
        color: String(form.color || "").trim(),
        weightKg: form.weightKg === "" ? null : Number(form.weightKg),
        microchipId: String(form.microchipId || "").trim(),
        joinedAt: form.joinedAt || null,
        notes: String(form.notes || "").trim(),
        ownerPhone: String(form.ownerPhone || "").trim(),
        ownerName: String(form.ownerName || "").trim(),
        reminderDaysBefore: Number(form.reminderDaysBefore) || 7,
        photoUrl: form.photoUrl || "",
      };

      let id = petId;
      if (isNew) {
        id = await createUserPet(currentUser.uid, payload);
      } else {
        await updateUserPet(currentUser.uid, petId, payload);
      }

      if (photoFile) {
        try {
          const url = await uploadPetPhoto(currentUser.uid, id, photoFile);
          await updateUserPet(currentUser.uid, id, { photoUrl: url });
        } catch (photoError) {
          console.warn("Pet photo upload failed", photoError);
          // Profile is already saved — don't block the user on Storage rules.
          setError(describePetsError(photoError));
          navigate(`/my-pets/${id}`);
          return;
        }
      }

      navigate(`/my-pets/${id}`);
    } catch (err) {
      console.error(err);
      setError(describePetsError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mypets-page" dir="rtl">
        <div className="mypets-empty">
          <h2>טוען…</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="mypets-page" dir="rtl">
      <header className="mypets-hero">
        <div>
          <p className="mypets-kicker">My Pets</p>
          <h1>{isNew ? "הוספת חיה" : `עריכת ${form.name || "חיה"}`}</h1>
          <p>מלאו את הפרטים האישיים — הגיל יחושב אוטומטית מתאריך הלידה.</p>
        </div>
        <button
          type="button"
          className="mypets-btn-secondary"
          onClick={() => navigate(isNew ? "/my-pets" : `/my-pets/${petId}`)}
        >
          חזרה
        </button>
      </header>

      <form className="mypets-panel" onSubmit={onSubmit}>
        <div className="mypets-form-grid">
          <label>
            שם החיה *
            <input name="name" value={form.name} onChange={onChange} required />
          </label>
          <label>
            סוג
            <select name="species" value={form.species} onChange={onChange}>
              {PET_SPECIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            גזע
            <input name="breed" value={form.breed} onChange={onChange} />
          </label>
          <label>
            מין
            <select name="sex" value={form.sex} onChange={onChange}>
              {PET_SEX_OPTIONS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            תאריך לידה
            <input
              type="date"
              name="birthDate"
              value={form.birthDate || ""}
              onChange={onChange}
            />
          </label>
          <label>
            גיל (מחושב)
            <input value={age?.label || "—"} readOnly />
          </label>
          <label>
            צבע
            <input name="color" value={form.color} onChange={onChange} />
          </label>
          <label>
            משקל נוכחי (ק״ג)
            <input
              type="number"
              step="0.1"
              min="0"
              name="weightKg"
              value={form.weightKg}
              onChange={onChange}
            />
          </label>
          <label>
            מספר שבב
            <input
              name="microchipId"
              value={form.microchipId}
              onChange={onChange}
            />
          </label>
          <label>
            הצטרף למשפחה ב־
            <input
              type="date"
              name="joinedAt"
              value={form.joinedAt || ""}
              onChange={onChange}
            />
          </label>
          <label>
            תזכורות לפני מועד
            <select
              name="reminderDaysBefore"
              value={form.reminderDaysBefore}
              onChange={onChange}
            >
              {REMINDER_OFFSET_OPTIONS.map((item) => (
                <option key={item.days} value={item.days}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            טלפון לבעלים (לחירום)
            <input
              name="ownerPhone"
              value={form.ownerPhone}
              onChange={onChange}
            />
          </label>
          <label className="mypets-span-2">
            תמונת פרופיל (גלריה או מצלמה)
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
            />
            {photoFile ? (
              <span className="mypets-card-meta">נבחר: {photoFile.name}</span>
            ) : null}
          </label>
          <label className="mypets-span-2">
            הערות
            <textarea name="notes" value={form.notes} onChange={onChange} />
          </label>
        </div>

        {error ? <p className="mypets-card-meta">{error}</p> : null}

        <div className="mypets-card-actions" style={{ marginTop: 16 }}>
          <button type="submit" className="mypets-btn" disabled={saving}>
            <FontAwesomeIcon icon={faSave} />
            {saving ? "שומר…" : "שמירה"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default PetEditor;
