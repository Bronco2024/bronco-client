/** Heuristic matching between lost & found reports (probability, not identity). */

const toRad = (deg) => (Number(deg) * Math.PI) / 180;

export const haversineKm = (a, b) => {
  if (
    a?.lat == null ||
    a?.lng == null ||
    b?.lat == null ||
    b?.lng == null ||
    Number.isNaN(Number(a.lat)) ||
    Number.isNaN(Number(b.lat))
  ) {
    return null;
  }
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const daysBetween = (a, b) => {
  if (!a || !b) return null;
  const da = new Date(a);
  const db = new Date(b);
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return null;
  return Math.abs(da.getTime() - db.getTime()) / (24 * 60 * 60 * 1000);
};

const norm = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

/**
 * Score 0–100. Explicitly probabilistic — never claims identity.
 */
export const scoreLostFoundMatch = (lost, found) => {
  if (!lost || !found) return { score: 0, reasons: ["חסרים נתונים"] };
  if (lost.kind === found.kind) {
    return { score: 0, reasons: ["אותו סוג דיווח"] };
  }

  const lostReport = lost.kind === "lost" ? lost : found;
  const foundReport = lost.kind === "found" ? lost : found;
  if (lostReport.kind !== "lost" || foundReport.kind !== "found") {
    // normalize if callers passed unordered
  }

  const a = lost.kind === "lost" ? lost : found;
  const b = lost.kind === "found" ? lost : found;
  const L = a.kind === "lost" ? a : b;
  const F = a.kind === "found" ? a : b;

  let score = 0;
  const reasons = [];

  if (L.species && F.species && L.species === F.species) {
    score += 28;
    reasons.push("אותו סוג חיה");
  } else if (L.species && F.species) {
    return { score: 0, reasons: ["סוג חיה שונה"] };
  }

  if (norm(L.breed) && norm(F.breed) && norm(L.breed) === norm(F.breed)) {
    score += 14;
    reasons.push("אותו גזע");
  }

  if (norm(L.color) && norm(F.color)) {
    if (norm(L.color) === norm(F.color)) {
      score += 12;
      reasons.push("צבע תואם");
    } else if (
      norm(L.color).includes(norm(F.color)) ||
      norm(F.color).includes(norm(L.color))
    ) {
      score += 6;
      reasons.push("צבע דומה");
    }
  }

  if (L.size && F.size && L.size === F.size && L.size !== "unknown") {
    score += 8;
    reasons.push("גודל דומה");
  }

  const marksL = norm(L.marks);
  const marksF = norm(F.marks);
  if (marksL && marksF) {
    const shared = marksL
      .split(/[,\s]+/)
      .filter((token) => token.length > 2 && marksF.includes(token));
    if (shared.length) {
      score += Math.min(12, shared.length * 4);
      reasons.push("סימנים מזהים דומים");
    }
  }

  const km = haversineKm(L.location, F.location);
  if (km != null) {
    if (km <= 3) {
      score += 18;
      reasons.push("קרוב מאוד גאוגרפית");
    } else if (km <= 10) {
      score += 12;
      reasons.push("באותו אזור");
    } else if (km <= 25) {
      score += 6;
      reasons.push("באזור סמוך");
    }
  } else if (norm(L.city) && norm(F.city) && norm(L.city) === norm(F.city)) {
    score += 10;
    reasons.push("אותה עיר");
  }

  const gap = daysBetween(L.eventAt || L.createdAt, F.eventAt || F.createdAt);
  if (gap != null) {
    if (gap <= 2) {
      score += 10;
      reasons.push("תאריכים קרובים");
    } else if (gap <= 7) {
      score += 6;
      reasons.push("בתוך שבוע");
    } else if (gap <= 21) {
      score += 3;
      reasons.push("בתוך שלושה שבועות");
    }
  }

  score = Math.max(0, Math.min(95, Math.round(score)));
  return {
    score,
    reasons,
    distanceKm: km != null ? Math.round(km * 10) / 10 : null,
    disclaimer: "התאמה הסתברותית בלבד — לא אישור זהות.",
  };
};

export const findCandidateMatches = (report, pool = [], { minScore = 45 } = {}) => {
  const opposite = report.kind === "lost" ? "found" : "lost";
  return pool
    .filter(
      (row) =>
        row.id !== report.id &&
        row.kind === opposite &&
        row.status !== "closed" &&
        row.status !== "reunited"
    )
    .map((row) => ({
      report: row,
      ...scoreLostFoundMatch(report, row),
    }))
    .filter((row) => row.score >= minScore)
    .sort((a, b) => b.score - a.score);
};
