import {
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  deleteObject,
  getDownloadURL,
  listAll,
  ref,
  uploadBytes,
} from "firebase/storage";
import { v4 as uuidv4 } from "uuid";
import { db, storage } from "@/firebase";
import { omitUndefinedFields } from "@/helpers/firestore-safe";
import { compressImageForUpload } from "@/helpers/compress-image";
import { daysUntil, toDateSafe } from "@/helpers/my-pets-age";

/**
 * Pets live on users/{uid}.petProfiles so saves work with typical
 * "owner can write own user doc" Firestore rules (subcollections often blocked).
 */
const userRef = (uid) => doc(db, "users", uid);

const readProfiles = async (uid) => {
  const snap = await getDoc(userRef(uid));
  if (!snap.exists()) return {};
  const data = snap.data() || {};
  return data.petProfiles && typeof data.petProfiles === "object"
    ? data.petProfiles
    : {};
};

const writeProfile = async (uid, petId, profile) => {
  const cleaned = omitUndefinedFields(profile);
  try {
    await updateDoc(userRef(uid), {
      [`petProfiles.${petId}`]: cleaned,
    });
  } catch (error) {
    // First pet / missing user fields — merge via setDoc.
    if (
      error?.code === "not-found" ||
      /No document to update/i.test(String(error?.message || ""))
    ) {
      await setDoc(
        userRef(uid),
        { petProfiles: { [petId]: cleaned } },
        { merge: true }
      );
      return;
    }
    throw error;
  }
};

export const listUserPets = async (uid) => {
  if (!uid) return [];
  const map = await readProfiles(uid);
  return Object.entries(map)
    .map(([id, data]) => ({ id, ...(data || {}) }))
    .sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
    );
};

export const getUserPet = async (uid, petId) => {
  if (!uid || !petId) return null;
  const map = await readProfiles(uid);
  const row = map[petId];
  if (!row) return null;
  return { id: petId, ...row };
};

export const createUserPet = async (uid, data = {}) => {
  const id = uuidv4();
  const payload = omitUndefinedFields({
    ...data,
    vaccinations: [],
    medical: [],
    medications: [],
    weight: [],
    appointments: [],
    documents: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await writeProfile(uid, id, payload);
  return id;
};

export const updateUserPet = async (uid, petId, data = {}) => {
  const existing = await getUserPet(uid, petId);
  if (!existing) throw new Error("pet_not_found");
  const { id: _id, ...rest } = existing;
  await writeProfile(uid, petId, {
    ...rest,
    ...data,
    updatedAt: new Date().toISOString(),
  });
};

const deleteStorageFolder = async (path) => {
  try {
    const folder = ref(storage, path);
    const listed = await listAll(folder);
    await Promise.all(listed.items.map((item) => deleteObject(item)));
    await Promise.all(
      listed.prefixes.map((prefix) => deleteStorageFolder(prefix.fullPath))
    );
  } catch (_error) {
    // folder may not exist
  }
};

export const deleteUserPet = async (uid, petId) => {
  const pet = await getUserPet(uid, petId);
  if (pet?.publicShareId) {
    await deleteDoc(doc(db, "petPublicCards", pet.publicShareId)).catch(
      () => null
    );
  }
  await deleteStorageFolder(`pets/${petId}`);
  try {
    await updateDoc(userRef(uid), {
      [`petProfiles.${petId}`]: deleteField(),
    });
  } catch (_error) {
    const map = await readProfiles(uid);
    delete map[petId];
    await setDoc(userRef(uid), { petProfiles: map }, { merge: true });
  }
};

export const uploadPetPhoto = async (uid, petId, file) => {
  const compressed = await compressImageForUpload(file);
  // Same style as ads/{id}/… — more likely allowed by existing Storage rules.
  const path = `pets/${petId}/photos/${uuidv4()}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, compressed, {
    contentType: compressed.type || file.type || "image/jpeg",
  });
  return getDownloadURL(storageRef);
};

export const uploadPetDocumentFile = async (uid, petId, file) => {
  const isImage = file?.type?.startsWith("image/");
  const prepared = isImage ? await compressImageForUpload(file) : file;
  const safeName = String(file.name || "file").replace(/[^\w.\-]+/g, "_");
  const path = `pets/${petId}/documents/${uuidv4()}-${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, prepared, {
    contentType: prepared.type || file.type || "application/octet-stream",
  });
  return { url: await getDownloadURL(storageRef), storagePath: path };
};

const SUB_KEYS = {
  vaccinations: "vaccinations",
  medical: "medical",
  medications: "medications",
  weight: "weight",
  appointments: "appointments",
  documents: "documents",
};

export const listPetSubcollection = async (
  uid,
  petId,
  name,
  orderField = "date"
) => {
  const pet = await getUserPet(uid, petId);
  if (!pet) return [];
  const key = SUB_KEYS[name] || name;
  const rows = Array.isArray(pet[key]) ? pet[key] : [];
  return [...rows].sort((a, b) => {
    const da = toDateSafe(a[orderField] || a.date || a.at || a.uploadedAt);
    const db_ = toDateSafe(b[orderField] || b.date || b.at || b.uploadedAt);
    return (db_?.getTime() || 0) - (da?.getTime() || 0);
  });
};

export const addPetSubItem = async (uid, petId, name, data = {}) => {
  const pet = await getUserPet(uid, petId);
  if (!pet) throw new Error("pet_not_found");
  const key = SUB_KEYS[name] || name;
  const itemId = uuidv4();
  const row = omitUndefinedFields({
    id: itemId,
    ...data,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const list = Array.isArray(pet[key]) ? [...pet[key], row] : [row];
  const { id: _id, ...rest } = pet;
  await writeProfile(uid, petId, {
    ...rest,
    [key]: list,
    updatedAt: new Date().toISOString(),
  });
  return itemId;
};

export const updatePetSubItem = async (uid, petId, name, itemId, data = {}) => {
  const pet = await getUserPet(uid, petId);
  if (!pet) throw new Error("pet_not_found");
  const key = SUB_KEYS[name] || name;
  const list = (Array.isArray(pet[key]) ? pet[key] : []).map((row) =>
    row.id === itemId
      ? omitUndefinedFields({
          ...row,
          ...data,
          updatedAt: new Date().toISOString(),
        })
      : row
  );
  const { id: _id, ...rest } = pet;
  await writeProfile(uid, petId, {
    ...rest,
    [key]: list,
    updatedAt: new Date().toISOString(),
  });
};

export const deletePetSubItem = async (uid, petId, name, itemId) => {
  const pet = await getUserPet(uid, petId);
  if (!pet) return;
  const key = SUB_KEYS[name] || name;
  const list = (Array.isArray(pet[key]) ? pet[key] : []).filter(
    (row) => row.id !== itemId
  );
  const { id: _id, ...rest } = pet;
  await writeProfile(uid, petId, {
    ...rest,
    [key]: list,
    updatedAt: new Date().toISOString(),
  });
};

export const collectUpcomingReminders = (
  pet,
  vaccinations = [],
  medications = [],
  appointments = []
) => {
  const offset = Number(pet?.reminderDaysBefore ?? 7);
  const items = [];

  vaccinations.forEach((row) => {
    const due = daysUntil(row.nextDue);
    if (due == null || due < 0 || due > offset) return;
    items.push({
      kind: "vaccination",
      petId: pet.id,
      petName: pet.name,
      title: row.name || "חיסון",
      date: row.nextDue,
      daysLeft: due,
    });
  });

  medications.forEach((row) => {
    const due = daysUntil(row.endDate);
    if (due == null || due < 0 || due > offset) return;
    items.push({
      kind: "medication",
      petId: pet.id,
      petName: pet.name,
      title: row.name || "תרופה",
      date: row.endDate,
      daysLeft: due,
    });
  });

  appointments.forEach((row) => {
    const due = daysUntil(row.at || row.date);
    if (due == null || due < 0 || due > offset) return;
    items.push({
      kind: "appointment",
      petId: pet.id,
      petName: pet.name,
      title: row.title || row.reason || "תור וטרינר",
      date: row.at || row.date,
      daysLeft: due,
    });
  });

  return items.sort((a, b) => a.daysLeft - b.daysLeft);
};

export const enablePetPublicCard = async (uid, pet, fields = {}) => {
  const shareId = pet.publicShareId || uuidv4().replace(/-/g, "").slice(0, 16);
  const payload = omitUndefinedFields({
    shareId,
    ownerUid: uid,
    petId: pet.id,
    updatedAt: new Date().toISOString(),
    name: fields.name ?? pet.name,
    species: fields.species ?? pet.species,
    breed: fields.breed ?? pet.breed,
    photoUrl: fields.photoUrl ?? pet.photoUrl,
    birthDate: fields.birthDate ?? pet.birthDate,
    microchipId: fields.showMicrochip ? pet.microchipId : undefined,
    ownerPhone: fields.showOwnerPhone
      ? fields.ownerPhone || pet.ownerPhone
      : undefined,
    ownerName: fields.showOwnerName
      ? fields.ownerName || pet.ownerName
      : undefined,
    healthNotes: fields.showHealthNotes
      ? fields.healthNotes || pet.emergencyNotes
      : undefined,
    allergies: fields.showAllergies
      ? fields.allergies || pet.allergies
      : undefined,
  });
  try {
    await setDoc(doc(db, "petPublicCards", shareId), payload, { merge: true });
  } catch (error) {
    // Public card collection may be locked — still mark share id locally.
    console.warn("petPublicCards write failed", error);
  }
  await updateUserPet(uid, pet.id, {
    publicShareId: shareId,
    publicShareEnabled: true,
  });
  return shareId;
};

export const disablePetPublicCard = async (uid, pet) => {
  if (pet.publicShareId) {
    await deleteDoc(doc(db, "petPublicCards", pet.publicShareId)).catch(
      () => null
    );
  }
  await updateUserPet(uid, pet.id, {
    publicShareEnabled: false,
  });
};

export const getPublicPetCard = async (shareId) => {
  if (!shareId) return null;
  const snap = await getDoc(doc(db, "petPublicCards", shareId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
};

export const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const normalizeVaccinationDraft = (row = {}) => ({
  name: String(row.name || "").trim(),
  date: row.date ? String(row.date).slice(0, 10) : "",
  nextDue: row.nextDue ? String(row.nextDue).slice(0, 10) : "",
  vetName: String(row.vetName || row.clinic || "").trim(),
  notes: String(row.notes || "").trim(),
  confidence: row.confidence || "medium",
  needsReview: Boolean(row.needsReview) || !row.name || !row.date,
});

export const sortWeightAsc = (rows = []) =>
  [...rows].sort((a, b) => {
    const da = toDateSafe(a.date)?.getTime() || 0;
    const db_ = toDateSafe(b.date)?.getTime() || 0;
    return da - db_;
  });

export const describePetsError = (error) => {
  const code = error?.code || "";
  if (code === "permission-denied") {
    return "אין הרשאה לשמור. ודאו שאתם מחוברים, או עדכנו כללי Firestore ל־users/{uid}.";
  }
  if (code === "storage/unauthorized") {
    return "אין הרשאה להעלות תמונה. הפרטים נשמרו בלי התמונה — נסו שוב מאוחר יותר.";
  }
  return error?.message || "שמירת החיה נכשלה. נסו שוב.";
};
