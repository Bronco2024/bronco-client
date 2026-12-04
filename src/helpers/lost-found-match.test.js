import { findCandidateMatches, scoreLostFoundMatch } from "./lost-found-match";

describe("lost-found-match", () => {
  const lost = {
    id: "1",
    kind: "lost",
    species: "dog",
    breed: "לברדור",
    color: "זהוב",
    size: "large",
    marks: "כתם לבן על החזה",
    city: "תל אביב",
    location: { lat: 32.08, lng: 34.78 },
    eventAt: "2026-12-01",
    status: "missing",
  };

  const found = {
    id: "2",
    kind: "found",
    species: "dog",
    breed: "לברדור",
    color: "זהוב",
    size: "large",
    marks: "כתם לבן",
    city: "תל אביב",
    location: { lat: 32.09, lng: 34.79 },
    eventAt: "2026-12-02",
    status: "found",
  };

  test("scores a strong probable match under 100", () => {
    const result = scoreLostFoundMatch(lost, found);
    expect(result.score).toBeGreaterThanOrEqual(50);
    expect(result.score).toBeLessThan(100);
    expect(result.disclaimer).toMatch(/הסתברותית/);
  });

  test("rejects different species", () => {
    const result = scoreLostFoundMatch(lost, { ...found, species: "cat" });
    expect(result.score).toBe(0);
  });

  test("finds candidates from a pool", () => {
    const matches = findCandidateMatches(lost, [found, { ...found, id: "3", species: "cat" }], {
      minScore: 40,
    });
    expect(matches).toHaveLength(1);
    expect(matches[0].report.id).toBe("2");
  });
});
