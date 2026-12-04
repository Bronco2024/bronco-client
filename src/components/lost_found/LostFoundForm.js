import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSave } from "@fortawesome/free-solid-svg-icons";
import { useAuth } from "@/context/AuthProvider";
import CitySelect from "@/components/pets/CitySelect";
import {
  CONTACT_MODES,
  LOST_FOUND_SPECIES,
  PET_SIZES,
  REPORT_KINDS,
} from "@/data/lost-found";
import { getSpeciesLabel } from "@/data/my-pets";
import { listUserPets } from "@/helpers/my-pets";
import {
  createLostFoundReport,
  describeLostFoundError,
  listLostFoundReports,
  notifyMatchCandidates,
  notifyNearbyReports,
  updateLostFoundReport,
  uploadLostFoundPhotos,
} from "@/helpers/lost-found";
import useSeo from "@/hooks/useSeo";
import { SITE_NAME } from "@/data/site-config";
import LostFoundMap from "./LostFoundMap";
import "./LostFound.css";

const empty = {
  kind: REPORT_KINDS.LOST,
  petName: "",
  species: "dog",
  breed: "",
  color: "",
  size: "medium",
  marks: "",
  eventAt: "",
  city: "",
  location: null,
  description: "",
  contactMode: "in_app",
  contactPhone: "",
  linkedPetId: "",
};

const LostFoundForm = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { currentUser } = useAuth();
  const kindFromQuery = searchParams.get("kind");
  const petIdFromQuery = searchParams.get("petId") || "";
  const [form, setForm] = useState({
    ...empty,
    kind:
      kindFromQuery === REPORT_KINDS.FOUND
        ? REPORT_KINDS.FOUND
        : REPORT_KINDS.LOST,
    linkedPetId: petIdFromQuery,
  });
  const [myPets, setMyPets] = useState([]);
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isLost = form.kind === REPORT_KINDS.LOST;

  useSeo({
    title: `${isLost ? "דיווח אבידה" : "דיווח מציאה"} | ${SITE_NAME}`,
  });

  useEffect(() => {
    if (!currentUser?.uid || !isLost) return undefined;
    listUserPets(currentUser.uid)
      .then((pets) => {
        setMyPets(pets);
        const linkedId = petIdFromQuery || form.linkedPetId;
        if (!linkedId) return;
        const pet = pets.find((row) => row.id === linkedId);
        if (!pet) return;
        setForm((prev) => ({
          ...prev,
          linkedPetId: pet.id,
          petName: prev.petName || pet.name || "",
          species: pet.species || prev.species,
          breed: prev.breed || pet.breed || "",
          color: prev.color || pet.color || "",
          description: prev.description || pet.notes || "",
        }));
      })
      .catch(() => setMyPets([]));
    return undefined;
  }, [currentUser?.uid, isLost, petIdFromQuery]);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const applyMyPet = (petId) => {
    const pet = myPets.find((row) => row.id === petId);
    setForm((prev) => ({
      ...prev,
      linkedPetId: petId,
      petName: pet?.name || prev.petName,
      species: pet?.species || prev.species,
      breed: pet?.breed || prev.breed,
      color: pet?.color || prev.color,
      description: pet?.notes || prev.description,
    }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.uid) {
      navigate(`/login?next=${encodeURIComponent("/lost-found/new")}`);
      return;
    }
    if (!form.city) {
      setError("נא לבחור עיר / אזור");
      return;
    }
    if (!form.location?.lat) {
      setError("נא לסמן מיקום על המפה");
      return;
    }
    if (isLost && !form.petName.trim()) {
      setError("נא למלא שם לחיה");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        kind: form.kind,
        petName: String(form.petName || "").trim(),
        species: form.species,
        breed: String(form.breed || "").trim(),
        color: String(form.color || "").trim(),
        size: form.size,
        marks: String(form.marks || "").trim(),
        eventAt: form.eventAt || new Date().toISOString(),
        city: form.city,
        location: form.location,
        description: String(form.description || "").trim(),
        contactMode: form.contactMode,
        contactPhone:
          form.contactMode === "in_app"
            ? ""
            : String(form.contactPhone || "").trim(),
        linkedPetId: form.linkedPetId || "",
        userId: currentUser.uid,
        ownerEmail: currentUser.email || "",
        photos: [],
      };

      const id = await createLostFoundReport(payload);

      if (files.length) {
        try {
          const urls = await uploadLostFoundPhotos(id, files);
          await updateLostFoundReport(id, { photos: urls });
        } catch (photoError) {
          console.warn(photoError);
          setError(describeLostFoundError(photoError));
        }
      }

      // Matching + nearby alerts (probabilistic; never identity proof).
      try {
        const pool = await listLostFoundReports({ max: 100 });
        const saved = { id, ...payload };
        await notifyMatchCandidates(saved, pool);
        await notifyNearbyReports(saved, pool);
      } catch (matchError) {
        console.warn("match notify failed", matchError);
      }

      navigate(`/lost-found/${id}`);
    } catch (err) {
      console.error(err);
      setError(describeLostFoundError(err));
    } finally {
      setSaving(false);
    }
  };

  const title = useMemo(
    () => (isLost ? "דיווח על חיה אבודה" : "דיווח על חיה שנמצאה"),
    [isLost]
  );

  return (
    <div className="lf-page" dir="rtl">
      <header className="lf-hero">
        <p className="lf-kicker">Lost &amp; Found</p>
        <h1>{title}</h1>
        <p>
          אל תפרסמו כתובת בית מדויקת. סמנו אזור על המפה ובחרו יצירת קשר מאובטחת.
        </p>
      </header>

      <form className="lf-panel lf-form" onSubmit={onSubmit}>
        <div className="lf-form-grid">
          <label>
            סוג דיווח
            <select name="kind" value={form.kind} onChange={onChange}>
              <option value={REPORT_KINDS.LOST}>Lost Pet — אבידה</option>
              <option value={REPORT_KINDS.FOUND}>Found Pet — מציאה</option>
            </select>
          </label>

          {isLost && myPets.length > 0 ? (
            <label>
              בחירה מ־My Pets
              <select
                value={form.linkedPetId}
                onChange={(e) => applyMyPet(e.target.value)}
              >
                <option value="">ללא — מילוי ידני</option>
                {myPets.map((pet) => (
                  <option key={pet.id} value={pet.id}>
                    {pet.name} ({getSpeciesLabel(pet.species)})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div />
          )}

          {isLost ? (
            <label>
              שם החיה *
              <input
                name="petName"
                value={form.petName}
                onChange={onChange}
                required
              />
            </label>
          ) : (
            <label>
              שם זמני (אופציונלי)
              <input name="petName" value={form.petName} onChange={onChange} />
            </label>
          )}

          <label>
            סוג חיה
            <select name="species" value={form.species} onChange={onChange}>
              {LOST_FOUND_SPECIES.map((item) => (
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
            צבע
            <input name="color" value={form.color} onChange={onChange} />
          </label>
          <label>
            גודל
            <select name="size" value={form.size} onChange={onChange}>
              {PET_SIZES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            {isLost ? "תאריך ושעת האובדן" : "תאריך ושעת המציאה"}
            <input
              type="datetime-local"
              name="eventAt"
              value={form.eventAt}
              onChange={onChange}
            />
          </label>
          <label className="lf-span-2">
            סימנים מזהים
            <input
              name="marks"
              value={form.marks}
              onChange={onChange}
              placeholder="קולר, כתם, צליעה…"
            />
          </label>
          <div className="lf-span-2">
            <CitySelect
              id="lf-city"
              name="city"
              label={isLost ? "עיר / אזור אחרון" : "עיר / אזור מציאה"}
              value={form.city}
              onChange={onChange}
              required
              searchable
              emptyLabel="חיפוש עיר…"
            />
          </div>
          <label className="lf-span-2">
            תיאור ומلاحظات
            <textarea
              name="description"
              value={form.description}
              onChange={onChange}
            />
          </label>
          <label>
            יצירת קשר מאובטחת
            <select
              name="contactMode"
              value={form.contactMode}
              onChange={onChange}
            >
              {CONTACT_MODES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {form.contactMode !== "in_app" ? (
            <label>
              טלפון ליצירת קשר
              <input
                name="contactPhone"
                value={form.contactPhone}
                onChange={onChange}
                required
              />
            </label>
          ) : (
            <div />
          )}
          <label className="lf-span-2">
            תמונות (עד 6) — גלריה או מצלמה
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) =>
                setFiles(Array.from(e.target.files || []).slice(0, 6))
              }
            />
          </label>
          {previews.length > 0 && (
            <div className="lf-photo-preview lf-span-2">
              {previews.map((src) => (
                <img key={src} src={src} alt="" />
              ))}
            </div>
          )}
        </div>

        <div className="lf-span-2" style={{ marginTop: 16 }}>
          <h3>{isLost ? "מיקום אחרון במפה" : "מיקום המציאה במפה"}</h3>
          <p className="lf-meta">לחצו על המפה כדי לסמן נקודה (לא כתובת בית).</p>
          <LostFoundMap
            pickMode
            value={form.location}
            onChange={(location) =>
              setForm((prev) => ({ ...prev, location }))
            }
            height={320}
          />
          {form.location ? (
            <p className="lf-meta">
              נבחר: {form.location.lat}, {form.location.lng}
            </p>
          ) : null}
          <button
            type="button"
            className="lf-btn-secondary"
            style={{ marginTop: 8 }}
            onClick={() => {
              if (!navigator.geolocation) return;
              navigator.geolocation.getCurrentPosition((pos) => {
                setForm((prev) => ({
                  ...prev,
                  location: {
                    lat: Number(pos.coords.latitude.toFixed(5)),
                    lng: Number(pos.coords.longitude.toFixed(5)),
                  },
                }));
              });
            }}
          >
            השתמש במיקום הנוכחי
          </button>
        </div>

        <p className="lf-safe-note">
          Petzo לא מציגה כתובת בית. התאמות AI הן הסתברותיות בלבד — תמיד בדקו
          ידנית לפני מסירה, ואל תמסרו חיה בלי אימות בעלות.
        </p>

        {error ? <p className="lf-meta">{error}</p> : null}

        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <button type="submit" className="lf-btn" disabled={saving}>
            <FontAwesomeIcon icon={faSave} />
            {saving ? "שומר…" : "פרסום דיווח"}
          </button>
          <button
            type="button"
            className="lf-btn-secondary"
            onClick={() => navigate("/lost-found")}
          >
            ביטול
          </button>
        </div>
      </form>
    </div>
  );
};

export default LostFoundForm;
