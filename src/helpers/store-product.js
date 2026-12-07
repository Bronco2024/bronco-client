import { isStoreProduct } from "./cart-helpers";
import { addMonthsToDate } from "./ad-listing-duration";
import { PET_CATEGORIES } from "../data/pets";

export const STORE_CATEGORY_NAME = "חנות";
export const STORE_LISTING_KIND = "store";
/** Store inventory stays listed much longer than marketplace ads. */
export const STORE_LISTING_DURATION_MONTHS = 24;

export const STORE_GENERAL_SECTION = {
  slug: "general",
  name: "מוצרים כלליים",
  image: "/accessories-hero.jpg",
  subtitle: "מזון ואביזרים לכל סוגי החיות",
};

/** Retail shelf lines — not marketplace/adoption copy from PET_CATEGORIES. */
export const STORE_ANIMAL_SUBTITLES = {
  כלבים: "מזון, צעצועים ואביזרים לכלבים",
  חתולים: "מזון ואביזרים לחתולים",
  סוסים: "ציוד ואביזרים לסוסים",
  ציפורים: "מזון וציוד לציפורים",
  דגים: "מזון ואביזרי אקווריום",
  ארנבים: "מזון ואביזרים לארנבים",
  זוחלים: "מזון וציוד לזוחלים",
  תרנגולות: "מזון וציוד לתרנגולות",
  "חיות משק": "מזון וציוד לחיות משק",
  "חיות קטנות": "מזון ואביזרים לחיות קטנות",
};

/** Soft mapping when older products have accessory but no store_animals yet. */
export const ACCESSORY_TO_STORE_ANIMALS = {
  "אקווריום ואביזרים": ["דגים"],
  "טרריום ואביזרים לזוחלים": ["זוחלים"],
  "אוכפים וציוד רכיבה": ["סוסים"],
  קרון: ["סוסים"],
  "רצועות וקולרים": ["כלבים", "חתולים"],
  "ביגוד לחיות": ["כלבים", "חתולים"],
  מיטות: ["כלבים", "חתולים"],
  "מיטות ומזרנים": ["כלבים", "חתולים"],
};

export const isStoreCategory = (category) => category === STORE_CATEGORY_NAME;

export const isStoreListing = (item) => {
  if (!item || typeof item !== "object") return false;
  return isStoreProduct(item) || isStoreCategory(item.category);
};

/** Far-future expiry so store products don't vanish like 3-month ads. */
export const getStoreListingAvailableUntil = (fromDate = new Date()) =>
  addMonthsToDate(fromDate, STORE_LISTING_DURATION_MONTHS);

export const getStoreProductTitle = (product = {}) =>
  product.title ||
  product.name ||
  product.accessory ||
  product.breed ||
  "מוצר בחנות";

export const getStoreAnimalSectionsMeta = () =>
  PET_CATEGORIES.map((category) => ({
    slug: category.slug,
    name: category.name,
    image: category.image,
    subtitle:
      STORE_ANIMAL_SUBTITLES[category.name] ||
      `מוצרים ואביזרים ל${category.name}`,
  }));

const uniqueAnimals = (names = []) => {
  const seen = new Set();
  const result = [];
  names.forEach((name) => {
    const cleaned = String(name || "").trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    result.push(cleaned);
  });
  return result;
};

/** Explicit store_animals, else accessory hint — empty means “general”. */
export const getStoreAnimals = (product = {}) => {
  if (Array.isArray(product.store_animals) && product.store_animals.length) {
    return uniqueAnimals(product.store_animals);
  }
  const hinted = ACCESSORY_TO_STORE_ANIMALS[product.accessory];
  return hinted ? uniqueAnimals(hinted) : [];
};

/**
 * Group store products under animal sections (with images).
 * Products without animals go to the general section at the end.
 */
export const groupStoreProductsByAnimal = (products = []) => {
  const metaByName = new Map(
    getStoreAnimalSectionsMeta().map((section) => [section.name, section])
  );
  const buckets = new Map();

  products.forEach((product) => {
    const animals = getStoreAnimals(product);
    if (!animals.length) {
      if (!buckets.has(STORE_GENERAL_SECTION.slug)) {
        buckets.set(STORE_GENERAL_SECTION.slug, {
          ...STORE_GENERAL_SECTION,
          products: [],
        });
      }
      buckets.get(STORE_GENERAL_SECTION.slug).products.push(product);
      return;
    }

    animals.forEach((animalName) => {
      const meta = metaByName.get(animalName);
      if (!meta) return;
      if (!buckets.has(meta.slug)) {
        buckets.set(meta.slug, { ...meta, products: [] });
      }
      buckets.get(meta.slug).products.push(product);
    });
  });

  const ordered = getStoreAnimalSectionsMeta()
    .map((meta) => buckets.get(meta.slug))
    .filter((section) => section && section.products.length > 0);

  const general = buckets.get(STORE_GENERAL_SECTION.slug);
  if (general?.products?.length) ordered.push(general);

  return ordered;
};
