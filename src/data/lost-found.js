import { PET_SPECIES } from "./my-pets";

export const LOST_FOUND_PATH = "/lost-found";

export const REPORT_KINDS = {
  LOST: "lost",
  FOUND: "found",
};

export const REPORT_KIND_LABELS = {
  lost: "חיה אבודה",
  found: "חיה שנמצאה",
};

export const REPORT_STATUSES = {
  MISSING: "missing",
  FOUND: "found",
  REUNITED: "reunited",
  CLOSED: "closed",
};

export const REPORT_STATUS_LABELS = {
  missing: "אבוד/ה",
  found: "נמצא/ה",
  reunited: "חזר/ה לבעלים",
  closed: "נסגר",
};

export const PET_SIZES = [
  { id: "small", label: "קטן/ה" },
  { id: "medium", label: "בינוני/ת" },
  { id: "large", label: "גדול/ה" },
  { id: "unknown", label: "לא ידוע" },
];

export const CONTACT_MODES = [
  { id: "in_app", label: "הודעה מאובטחת באתר בלבד" },
  { id: "phone", label: "טלפון (מוצג למשתמשים מחוברים)" },
  { id: "both", label: "הודעה באתר + טלפון" },
];

export const LOST_FOUND_SPECIES = PET_SPECIES;

export const DEFAULT_MAP_CENTER = { lat: 32.0853, lng: 34.7818 }; // Tel Aviv
export const ISRAEL_MAP_BOUNDS = {
  minLat: 29.4,
  maxLat: 33.4,
  minLng: 34.2,
  maxLng: 35.9,
};

export const getStatusLabel = (status) =>
  REPORT_STATUS_LABELS[status] || status || "—";

export const getKindLabel = (kind) => REPORT_KIND_LABELS[kind] || kind || "—";

export const getSizeLabel = (size) =>
  PET_SIZES.find((item) => item.id === size)?.label || size || "—";
