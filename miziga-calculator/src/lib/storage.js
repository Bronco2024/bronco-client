const PRODUCTS_KEY = 'miziga.products.v1';
const TANKS_KEY = 'miziga.tanks.v1';

export const SEED_PRODUCTS = [
  { id: 'p-tivoni-25', name: 'טבעי 25%', dripHours: 10 },
  { id: 'p-placeholder-1', name: 'מוצר לדוגמה א׳', dripHours: 8 },
  { id: 'p-placeholder-2', name: 'מוצר לדוגמה ב׳', dripHours: 12 },
];

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadProducts() {
  try {
    const raw = localStorage.getItem(PRODUCTS_KEY);
    if (!raw) return SEED_PRODUCTS.map((p) => ({ ...p }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return SEED_PRODUCTS.map((p) => ({ ...p }));
    }
    return parsed;
  } catch {
    return SEED_PRODUCTS.map((p) => ({ ...p }));
  }
}

export function saveProducts(products) {
  localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
}

export function loadTanks() {
  try {
    const raw = localStorage.getItem(TANKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTanks(tanks) {
  localStorage.setItem(TANKS_KEY, JSON.stringify(tanks));
}

export function newProduct(partial = {}) {
  return {
    id: uid('p'),
    name: '',
    dripHours: 10,
    ...partial,
  };
}

export function newTank(partial = {}) {
  return {
    id: uid('t'),
    label: '',
    productId: '',
    unloadAt: '',
    ...partial,
  };
}
