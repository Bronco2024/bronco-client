/** Subtract drip duration from unload datetime. */
export function calcPourStart(unloadIso, dripHours) {
  if (!unloadIso || dripHours == null || Number.isNaN(Number(dripHours))) {
    return null;
  }
  const unload = new Date(unloadIso);
  if (Number.isNaN(unload.getTime())) return null;
  const ms = Number(dripHours) * 60 * 60 * 1000;
  return new Date(unload.getTime() - ms);
}

export function formatDateTime(date) {
  if (!date || Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('he-IL', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function toLocalInputValue(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Build tomorrow 05:00 local as a sensible default for morning unload. */
export function defaultUnloadInput() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(5, 0, 0, 0);
  return toLocalInputValue(d);
}

export function formatDrip(hours) {
  const h = Number(hours);
  if (Number.isNaN(h)) return '—';
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  if (mins === 0) return `${whole} שעות`;
  if (whole === 0) return `${mins} דקות`;
  return `${whole} שעות ו-${mins} דקות`;
}
