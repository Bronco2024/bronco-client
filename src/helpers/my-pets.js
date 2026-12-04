import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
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

const petsCol = (uid) => collection(db, "users", uid, "pets");
const petDoc = (uid, petId) => doc(db, "users", uid, "pets", petId);
const subCol = (uid, petId, name) =>
  collection(db, "users", uid, "pets", petId, name);

export const listUserPets = async (uid) => {
  if (!uid) return [];
  const snapshot = await getDocs(query(petsCol(uid), orderBy("createdAt", "desc")));
  return snapshot.docs.map((snap) => ({ id: snap.id, ...snap.data() }));
};

export const getUserPet = async (uid, petId) => {
  if (!uid || !petId) return null;
  const snap = await getDoc(petDoc(uid, petId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
};

export const createUserPet = async (uid, data = {}) => {
  const payload = omitUndefinedFields({
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const refDoc = await addDoc(petsCol(uid), payload);
  return refDoc.id;
};

export const updateUserPet = async (uid, petId, data = {}) => {
  await updateDoc(
    petDoc(uid, petId),
    omitUndefinedFields({
      ...data,
      updatedAt: serverTimestamp(),
    })
  );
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
  const subNames = [
    "vaccinations",
    "medical",
    "medications",
    "weight",
    "appointments",
    "documents",
  ];
  for (const name of subNames) {
    const snaps = await getDocs(subCol(uid, petId, name));
    await Promise.all(snaps.docs.map((d) => deleteDoc(d.ref)));
  }
  await deleteStorageFolder(`users/${uid}/pets/${petId}`);
  await deleteDoc(petDoc(uid, petId));
};

export const uploadPetPhoto = async (uid, petId, file) => {
  const compressed = await compressImageForUpload(file);
  const path = `users/${uid}/pets/${petId}/photos/${uuidv4()}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, compressed);
  return getDownloadURL(storageRef);
};

export const uploadPetDocumentFile = async (uid, petId, file) => {
  const isImage = file?.type?.startsWith("image/");
  const prepared = isImage ? await compressImageForUpload(file) : file;
  const path = `users/${uid}/pets/${petId}/documents/${uuidv4()}-${file.name || "file"}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, prepared);
  return { url: await getDownloadURL(storageRef), storagePath: path };
};

export const listPetSubcollection = async (uid, petId, name, orderField = "date") => {
  try {
    const snapshot = await getDocs(
      query(subCol(uid, petId, name), orderBy(orderField, "desc"))
    );
    return snapshot.docs.map((snap) => ({ id: snap.id, ...snap.data() }));
  } catch (_error) {
    const snapshot = await getDocs(subCol(uid, petId, name));
    return snapshot.docs.map((snap) => ({ id: snap.id, ...snap.data() }));
  }
};

export const addPetSubItem = async (uid, petId, name, data = {}) => {
  const refDoc = await addDoc(
    subCol(uid, petId, name),
    omitUndefinedFields({
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  return refDoc.id;
};

export const updatePetSubItem = async (uid, petId, name, itemId, data = {}) => {
  await updateDoc(
    doc(db, "users", uid, "pets", petId, name, itemId),
    omitUndefinedFields({
      ...data,
      updatedAt: serverTimestamp(),
    })
  );
};

export const deletePetSubItem = async (uid, petId, name, itemId) => {
  await deleteDoc(doc(db, "users", uid, "pets", petId, name, itemId));
};

export const collectUpcomingReminders = (pet, vaccinations = [], medications = [], appointments = []) => {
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
    updatedAt: serverTimestamp(),
    name: fields.name ?? pet.name,
    species: fields.species ?? pet.species,
    breed: fields.breed ?? pet.breed,
    photoUrl: fields.photoUrl ?? pet.photoUrl,
    birthDate: fields.birthDate ?? pet.birthDate,
    microchipId: fields.showMicrochip ? pet.microchipId : undefined,
    ownerPhone: fields.showOwnerPhone ? fields.ownerPhone || pet.ownerPhone : undefined,
    ownerName: fields.showOwnerName ? fields.ownerName || pet.ownerName : undefined,
    healthNotes: fields.showHealthNotes ? fields.healthNotes || pet.emergencyNotes : undefined,
    allergies: fields.showAllergies ? fields.allergies || pet.allergies : undefined,
  });
  await setDoc(doc(db, "petPublicCards", shareId), payload, { merge: true });
  await updateUserPet(uid, pet.id, { publicShareId: shareId, publicShareEnabled: true });
  return shareId;
};

export const disablePetPublicCard = async (uid, pet) => {
  if (pet.publicShareId) {
    await deleteDoc(doc(db, "petPublicCards", pet.publicShareId)).catch(() => null);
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
