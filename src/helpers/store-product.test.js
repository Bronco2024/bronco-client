import {
  getStoreAnimals,
  getStoreListingAvailableUntil,
  getStoreProductTitle,
  groupStoreProductsByAnimal,
  isStoreCategory,
  isStoreListing,
  STORE_LISTING_DURATION_MONTHS,
} from "./store-product";

describe("store-product helpers", () => {
  test("detects store category and listings", () => {
    expect(isStoreCategory("חנות")).toBe(true);
    expect(isStoreListing({ category: "חנות" })).toBe(true);
    expect(isStoreListing({ listingKind: "store" })).toBe(true);
    expect(isStoreListing({ category: "כלבים" })).toBe(false);
    expect(isStoreListing(null)).toBe(false);
    expect(isStoreListing(undefined)).toBe(false);
  });

  test("builds a long store shelf life", () => {
    const from = new Date("2026-01-15T12:00:00Z");
    const until = getStoreListingAvailableUntil(from);
    const months =
      (until.getFullYear() - from.getFullYear()) * 12 +
      (until.getMonth() - from.getMonth());
    expect(months).toBe(STORE_LISTING_DURATION_MONTHS);
  });

  test("prefers product title", () => {
    expect(getStoreProductTitle({ title: "קולר כתום" })).toBe("קולר כתום");
    expect(getStoreProductTitle({ category: "חנות" })).toBe("מוצר בחנות");
  });

  test("resolves store animals from field or accessory hint", () => {
    expect(getStoreAnimals({ store_animals: ["כלבים", "חתולים"] })).toEqual([
      "כלבים",
      "חתולים",
    ]);
    expect(getStoreAnimals({ accessory: "אקווריום ואביזרים" })).toEqual([
      "דגים",
    ]);
    expect(getStoreAnimals({ title: "צעצוע" })).toEqual([]);
  });

  test("groups products into animal sections with images", () => {
    const sections = groupStoreProductsByAnimal([
      { id: "1", store_animals: ["כלבים"], title: "קולר" },
      { id: "2", accessory: "אקווריום ואביזרים", title: "משאבה" },
      { id: "3", title: "חטיף כללי" },
    ]);
    expect(sections.map((s) => s.slug)).toEqual([
      "dogs",
      "fish",
      "general",
    ]);
    expect(sections[0].image).toBe("/dogs.jpg");
    expect(sections[0].products).toHaveLength(1);
    expect(sections[1].products[0].id).toBe("2");
    expect(sections[2].products[0].id).toBe("3");
  });

  test("uses retail shelf copy, not marketplace adoption lines", () => {
    const sections = groupStoreProductsByAnimal([
      { id: "1", store_animals: ["כלבים"], title: "אוכל" },
    ]);
    expect(sections[0].subtitle).toMatch(/מזון|אביזרים|צעצועים/);
    expect(sections[0].subtitle).not.toMatch(/מצאו את הכלב/);
    expect(sections[0].subtitle).not.toMatch(/אימוץ/);
  });
});
