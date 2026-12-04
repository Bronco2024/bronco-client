import { calcAgeFromBirthDate, daysUntil, formatDateHe } from "./my-pets-age";

describe("my-pets-age", () => {
  test("calculates age from birth date", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    const age = calcAgeFromBirthDate("2024-06-04", now);
    expect(age.years).toBe(2);
    expect(age.months).toBe(6);
    expect(age.label).toContain("שנים");
  });

  test("formats hebrew dates", () => {
    expect(formatDateHe("2026-01-15")).toMatch(/2026|15/);
  });

  test("days until upcoming date", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(daysUntil("2026-12-08", now)).toBe(7);
  });
});
