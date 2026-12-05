/** My Pets — species & UI constants (Hebrew). */

export const PET_SPECIES = [
  { id: "dog", label: "כלב" },
  { id: "cat", label: "חתול" },
  { id: "bird", label: "ציפור" },
  { id: "rabbit", label: "ארנב" },
  { id: "fish", label: "דג" },
  { id: "turtle", label: "צב" },
  { id: "reptile", label: "זוחל" },
  { id: "horse", label: "סוס" },
  { id: "rodent", label: "מכרסם" },
  { id: "other", label: "אחר" },
];

export const PET_SEX_OPTIONS = [
  { id: "male", label: "זכר" },
  { id: "female", label: "נקבה" },
  { id: "unknown", label: "לא ידוע" },
];

export const PET_DETAIL_TABS = [
  { id: "overview", label: "סקירה" },
  { id: "vaccinations", label: "חיסונים" },
  { id: "medical", label: "רפואי" },
  { id: "medications", label: "תרופות" },
  { id: "weight", label: "משקל" },
  { id: "appointments", label: "תורים" },
  { id: "documents", label: "מסמכים" },
  { id: "emergency", label: "חירום" },
];

export const REMINDER_OFFSET_OPTIONS = [
  { days: 7, label: "שבוע לפני" },
  { days: 3, label: "3 ימים לפני" },
  { days: 1, label: "יום לפני" },
  { days: 0, label: "ביום האירוע" },
];

export const DOCUMENT_TYPES = [
  { id: "vaccination", label: "תעודת חיסון" },
  { id: "lab", label: "תוצאות מעבדה" },
  { id: "prescription", label: "מרשם" },
  { id: "invoice", label: "חשבונית" },
  { id: "report", label: "דוח רפואי" },
  { id: "other", label: "אחר" },
];

export const getSpeciesLabel = (id) =>
  PET_SPECIES.find((item) => item.id === id)?.label || id || "—";

export const getSexLabel = (id) =>
  PET_SEX_OPTIONS.find((item) => item.id === id)?.label || id || "—";
