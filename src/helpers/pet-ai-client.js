import { auth } from "@/firebase";

/**
 * Ask the server to OCR a vaccination book image.
 * Never auto-saves — caller must show review UI first.
 */
export const scanVaccinationBookWithAi = async ({
  imageDataUrl,
  petId,
  petSpecies,
} = {}) => {
  if (!imageDataUrl) {
    throw new Error("חסרה תמונה לסריקה");
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error("יש להתחבר כדי לסרוק עם AI");
  }
  const idToken = await user.getIdToken();
  const response = await fetch("/.netlify/functions/scan-vaccination-book", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      idToken,
      petId,
      petSpecies,
      imageDataUrl,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      data.message || data.error || "סריקת מחברת החיסונים נכשלה"
    );
    error.code = data.error;
    error.details = data;
    throw error;
  }
  return data;
};

/**
 * Optional AI re-score for lost vs found (probabilistic only).
 * Falls back to heuristicScore when AI is unavailable.
 */
export const matchLostFoundWithAi = async ({
  lost,
  found,
  heuristicScore = 0,
} = {}) => {
  const user = auth.currentUser;
  if (!user || !lost || !found) {
    return {
      score: Number(heuristicScore) || 0,
      reasons: [],
      disclaimer: "התאמה הסתברותית בלבד — לא אישור זהות.",
      source: "heuristic",
    };
  }
  try {
    const idToken = await user.getIdToken();
    const response = await fetch("/.netlify/functions/match-lost-found-pets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken,
        lost,
        found,
        heuristicScore,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.fallback) {
      return {
        score: Number(data.score ?? heuristicScore) || 0,
        reasons: Array.isArray(data.reasons) ? data.reasons : [],
        disclaimer:
          data.disclaimer || "התאמה הסתברותית בלבד — לא אישור זהות.",
        source: "heuristic",
      };
    }
    return {
      score: Number(data.score) || 0,
      reasons: Array.isArray(data.reasons) ? data.reasons : [],
      disclaimer:
        data.disclaimer || "התאמה הסתברותית בלבד — לא אישור זהות.",
      source: data.source || "ai",
    };
  } catch (_error) {
    return {
      score: Number(heuristicScore) || 0,
      reasons: [],
      disclaimer: "התאמה הסתברותית בלבד — לא אישור זהות.",
      source: "heuristic",
    };
  }
};
