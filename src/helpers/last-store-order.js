const STORAGE_KEY = "petzo:lastStoreOrder";

export const saveLastStoreOrder = (order = {}) => {
  if (typeof window === "undefined" || !order?.orderId) return;
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...order,
        savedAt: Date.now(),
      })
    );
  } catch (_error) {
    // private mode / quota — ignore
  }
};

export const loadLastStoreOrder = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.orderId) return null;
    // Keep for the browsing session only — drop after 2 hours.
    if (Date.now() - Number(parsed.savedAt || 0) > 2 * 60 * 60 * 1000) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch (_error) {
    return null;
  }
};
