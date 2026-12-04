import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { v4 as uuidv4 } from "uuid";
import { db, storage } from "@/firebase";
import { omitUndefinedFields } from "@/helpers/firestore-safe";
import { compressImagesForUpload } from "@/helpers/compress-image";
import { REPORT_KINDS, REPORT_STATUSES } from "@/data/lost-found";
import {
  findCandidateMatches,
  haversineKm,
} from "@/helpers/lost-found-match";

const reportsCol = () => collection(db, "lostFoundReports");
const reportDoc = (id) => doc(db, "lostFoundReports", id);
const inboxCol = (uid) => collection(db, "users", uid, "lostFoundInbox");

export const createLostFoundReport = async (payload = {}) => {
  const refDoc = await addDoc(
    reportsCol(),
    omitUndefinedFields({
      ...payload,
      status:
        payload.status ||
        (payload.kind === REPORT_KINDS.LOST
          ? REPORT_STATUSES.MISSING
          : REPORT_STATUSES.FOUND),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      flaggedCount: 0,
    })
  );
  return refDoc.id;
};

export const updateLostFoundReport = async (id, data = {}) => {
  await updateDoc(
    reportDoc(id),
    omitUndefinedFields({
      ...data,
      updatedAt: serverTimestamp(),
    })
  );
};

export const deleteLostFoundReport = async (id) => {
  await deleteDoc(reportDoc(id));
};

export const getLostFoundReport = async (id) => {
  const snap = await getDoc(reportDoc(id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
};

export const listLostFoundReports = async ({
  kind,
  species,
  max = 120,
} = {}) => {
  try {
    let q = query(reportsCol(), orderBy("createdAt", "desc"), limit(max));
    if (kind) {
      q = query(
        reportsCol(),
        where("kind", "==", kind),
        orderBy("createdAt", "desc"),
        limit(max)
      );
    }
    const snap = await getDocs(q);
    let rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (species) rows = rows.filter((row) => row.species === species);
    return rows;
  } catch (_error) {
    const snap = await getDocs(query(reportsCol(), limit(max)));
    let rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (kind) rows = rows.filter((row) => row.kind === kind);
    if (species) rows = rows.filter((row) => row.species === species);
    return rows.sort((a, b) =>
      String(b.createdAt?.seconds || b.createdAt || "").localeCompare(
        String(a.createdAt?.seconds || a.createdAt || "")
      )
    );
  }
};

export const listMyLostFoundReports = async (uid) => {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(
        reportsCol(),
        where("userId", "==", uid),
        orderBy("createdAt", "desc"),
        limit(80)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (_error) {
    const all = await listLostFoundReports({ max: 120 });
    return all.filter((row) => row.userId === uid);
  }
};

export const uploadLostFoundPhotos = async (reportId, files = []) => {
  const list = Array.from(files || []).filter(Boolean).slice(0, 6);
  if (!list.length) return [];
  const compressed = await compressImagesForUpload(list);
  const urls = [];
  for (const file of compressed) {
    const path = `lost-found/${reportId}/${uuidv4()}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file, {
      contentType: file.type || "image/jpeg",
    });
    urls.push(await getDownloadURL(storageRef));
  }
  return urls;
};

export const pushLostFoundInbox = async (uid, item = {}) => {
  if (!uid) return;
  try {
    await addDoc(inboxCol(uid), {
      ...omitUndefinedFields(item),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn("lostFoundInbox write failed", error);
  }
};

export const listLostFoundInbox = async (uid, max = 40) => {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(inboxCol(uid), orderBy("createdAt", "desc"), limit(max))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (_error) {
    return [];
  }
};

export const markInboxRead = async (uid, id) => {
  await updateDoc(doc(db, "users", uid, "lostFoundInbox", id), {
    read: true,
  }).catch(() => null);
};

export const notifyMatchCandidates = async (report, pool) => {
  const matches = findCandidateMatches(report, pool, { minScore: 50 }).slice(
    0,
    5
  );
  for (const match of matches) {
    const other = match.report;
    if (!other.userId || other.userId === report.userId) continue;
    await pushLostFoundInbox(other.userId, {
      type: "possible_match",
      title: "ייתכן התאמה לדיווח שלך",
      body: `ציון התאמה משוער ${match.score}% — יש לבדוק ידנית.`,
      reportId: other.id,
      matchReportId: report.id,
      score: match.score,
      reasons: match.reasons,
    });
    if (report.userId) {
      await pushLostFoundInbox(report.userId, {
        type: "possible_match",
        title: "ייתכן התאמה לדיווח חדש",
        body: `ציון התאמה משוער ${match.score}% — יש לבדוק ידנית.`,
        reportId: report.id,
        matchReportId: other.id,
        score: match.score,
        reasons: match.reasons,
      });
    }
  }
  return matches;
};

export const flagLostFoundReport = async (id) => {
  const report = await getLostFoundReport(id);
  if (!report) return;
  await updateLostFoundReport(id, {
    flaggedCount: Number(report.flaggedCount || 0) + 1,
    lastFlaggedAt: serverTimestamp(),
  });
};

/** Safe in-app contact message for a report owner. */
export const sendLostFoundInbox = async ({
  reportId,
  toUserId,
  fromUserId,
  text,
  type = "contact",
} = {}) => {
  if (!toUserId || !text) return;
  await pushLostFoundInbox(toUserId, {
    type,
    title: "הודעה חדשה על דיווח",
    body: String(text).slice(0, 2000),
    reportId: reportId || "",
    fromUserId: fromUserId || "",
  });
};

/** Flag a suspicious report and leave an audit trail on the report. */
export const reportSuspiciousLostFound = async (
  id,
  { reporterId, reason } = {}
) => {
  await flagLostFoundReport(id);
  const report = await getLostFoundReport(id);
  if (!report) return;
  const flags = Array.isArray(report.flags) ? report.flags.slice(-19) : [];
  flags.push({
    reporterId: reporterId || "",
    reason: String(reason || "").slice(0, 500),
    at: new Date().toISOString(),
  });
  await updateLostFoundReport(id, { flags });
  if (report.userId && report.userId !== reporterId) {
    await pushLostFoundInbox(report.userId, {
      type: "status",
      title: "עודכן דיווח שלך",
      body: "התקבל דיווח לבדיקה על התוכן. הצוות יבחן במידת הצורך.",
      reportId: id,
    });
  }
};

/** Notify owners when a nearby report is published (species + distance). */
export const notifyNearbyReports = async (report, pool = [], maxKm = 12) => {
  if (!report?.location?.lat || !report.species) return [];
  const notified = [];
  for (const other of pool) {
    if (!other?.userId || other.userId === report.userId) continue;
    if (other.id === report.id) continue;
    if (other.species && other.species !== report.species) continue;
    if (other.status === "closed" || other.status === "reunited") continue;
    const km = haversineKm(report.location, other.location);
    if (km == null || km > maxKm) continue;
    await pushLostFoundInbox(other.userId, {
      type: "nearby",
      title: "דיווח חדש באזור שלכם",
      body: `פורסם דיווח ${report.kind === "lost" ? "אבידה" : "מציאה"} במרחק משוער של ${Math.round(km)} ק״מ.`,
      reportId: other.id,
      matchReportId: report.id,
    });
    notified.push(other.id);
  }
  return notified;
};

export const describeLostFoundError = (error) => {
  const code = error?.code || "";
  if (code === "permission-denied") {
    return "אין הרשאה לשמור את הדיווח. ודאו שאתם מחוברים.";
  }
  if (code === "storage/unauthorized") {
    return "אין הרשאה להעלות תמונות. הדיווח נשמר בלי תמונות.";
  }
  return error?.message || "שמירת הדיווח נכשלה. נסו שוב.";
};
