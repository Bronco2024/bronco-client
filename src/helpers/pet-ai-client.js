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
