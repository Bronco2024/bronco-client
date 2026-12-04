const {
  getAdminAuth,
  corsHeaders,
  jsonResponse,
} = require("./_lib/firebase-admin");

const SYSTEM_PROMPT = `You extract vaccination records from a pet vaccination book / certificate photo.
Rules (strict):
- Only extract facts clearly visible in the image.
- Never invent vaccine names, dates, clinics, or next-due dates.
- If next dose date is not clearly written, set nextDue to null (do not guess schedules).
- If a field is unclear, set it to null and mark needsReview true.
- Prefer ISO dates YYYY-MM-DD when readable; otherwise null.
- Return JSON only with shape:
{
  "vaccinations": [
    {
      "name": string|null,
      "date": string|null,
      "nextDue": string|null,
      "vetName": string|null,
      "notes": string|null,
      "confidence": "high"|"medium"|"low",
      "needsReview": boolean
    }
  ],
  "warnings": string[]
}`;

const extractJson = (text = "") => {
  const trimmed = String(text).trim();
  try {
    return JSON.parse(trimmed);
  } catch (_error) {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch (_err) {
      return null;
    }
  }
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "method_not_allowed" });
  }

  let body = {};
  try {
    body = JSON.parse(event.body || "{}");
  } catch (_error) {
    return jsonResponse(400, { error: "invalid_json" });
  }

  const { idToken, imageDataUrl, petSpecies } = body;
  if (!idToken || !imageDataUrl) {
    return jsonResponse(400, {
      error: "missing_fields",
      message: "חסרים פרטי התחברות או תמונה",
    });
  }

  try {
    await getAdminAuth().verifyIdToken(idToken);
  } catch (_error) {
    return jsonResponse(401, {
      error: "unauthorized",
      message: "ההתחברות נכשלה",
    });
  }

  const apiKey = process.env.OPENAI_API_KEY || process.env.PETZO_OPENAI_API_KEY;
  if (!apiKey) {
    return jsonResponse(503, {
      error: "ai_not_configured",
      message:
        "סריקת AI עדיין לא מוגדרת בשרת. אפשר להוסיף חיסונים ידנית, או להגדיר OPENAI_API_KEY ב־Netlify.",
      vaccinations: [],
    });
  }

  const match = String(imageDataUrl).match(
    /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/
  );
  if (!match) {
    return jsonResponse(400, {
      error: "invalid_image",
      message: "פורמט התמונה אינו נתמך",
    });
  }

  try {
    const openAiResponse = await fetch(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.PETZO_VISION_MODEL || "gpt-4o-mini",
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: `Pet species hint: ${petSpecies || "unknown"}. Extract vaccination rows only from the image.`,
                },
                {
                  type: "image_url",
                  image_url: { url: imageDataUrl },
                },
              ],
            },
          ],
        }),
      }
    );

    const payload = await openAiResponse.json().catch(() => ({}));
    if (!openAiResponse.ok) {
      return jsonResponse(502, {
        error: "ai_provider_failed",
        message: "ספק ה־AI לא החזיר תוצאה. נסו שוב או הזינו ידנית.",
        details: payload?.error?.message || null,
      });
    }

    const content = payload?.choices?.[0]?.message?.content || "";
    const parsed = extractJson(content) || { vaccinations: [], warnings: [] };
    const vaccinations = Array.isArray(parsed.vaccinations)
      ? parsed.vaccinations.map((row) => ({
          name: row?.name || null,
          date: row?.date || null,
          nextDue: row?.nextDue || null,
          vetName: row?.vetName || row?.clinic || null,
          notes: row?.notes || null,
          confidence: row?.confidence || "medium",
          needsReview: Boolean(
            row?.needsReview || !row?.name || !row?.date
          ),
        }))
      : [];

    return jsonResponse(200, {
      ok: true,
      vaccinations,
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
      note: "Review required before save — nothing was stored.",
    });
  } catch (error) {
    console.error("scan-vaccination-book failed", error);
    return jsonResponse(500, {
      error: "internal_error",
      message: "שגיאה בסריקה. נסו שוב מאוחר יותר.",
    });
  }
};
