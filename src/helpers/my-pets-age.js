/** Age helpers for My Pets birth dates. */

export const toDateSafe = (value) => {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value?.toDate === "function") {
    try {
      return value.toDate();
    } catch (_error) {
      return null;
    }
  }
  if (typeof value === "object" && value.seconds != null) {
    return new Date(Number(value.seconds) * 1000);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const formatDateHe = (value) => {
  const date = toDateSafe(value);
  if (!date) return "";
  return date.toLocaleDateString("he-IL");
};

export const calcAgeFromBirthDate = (birthDate, now = new Date()) => {
  const birth = toDateSafe(birthDate);
  if (!birth || birth > now) return null;

  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return null;

  const totalMonths = years * 12 + months;
  let label = "";
  if (years <= 0) {
    label = months <= 0 ? "פחות מחודש" : `${months} חודשים`;
  } else if (months === 0) {
    label = years === 1 ? "שנה" : `${years} שנים`;
  } else {
    label = `${years} שנים ו-${months} חודשים`;
  }

  return { years, months, totalMonths, label };
};

export const daysUntil = (dateValue, now = new Date()) => {
  const date = toDateSafe(dateValue);
  if (!date) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
};
