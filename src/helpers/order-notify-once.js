const STORAGE_KEY = "petzo:orderNotifyClaimed";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const readMap = () => {
  if (typeof window === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_error) {
    return {};
  }
};

const writeMap = (map) => {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch (_error) {
    // private mode / quota — ignore
  }
};

const pruneMap = (map) => {
  const now = Date.now();
  const next = {};
  Object.entries(map || {}).forEach(([orderId, savedAt]) => {
    if (now - Number(savedAt || 0) <= MAX_AGE_MS) {
      next[orderId] = savedAt;
    }
  });
  return next;
};

/** True if this tab/session already claimed notify for the order. */
export const hasOrderNotifyClaim = (orderId) => {
  if (!orderId) return false;
  const map = pruneMap(readMap());
  return Boolean(map[String(orderId)]);
};

/**
 * Claim the right to send order emails/notifications once per orderId.
 * Returns true only for the first caller in this browser session.
 */
export const claimOrderNotify = (orderId) => {
  if (!orderId) return false;
  const key = String(orderId);
  const map = pruneMap(readMap());
  if (map[key]) return false;
  map[key] = Date.now();
  writeMap(map);
  return true;
};
