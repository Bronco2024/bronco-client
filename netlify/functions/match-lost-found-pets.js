const {
  getAdminAuth,
  corsHeaders,
  jsonResponse,
} = require("./_lib/firebase-admin");

const SYSTEM_PROMPT = `You compare a LOST pet report and a FOUND pet report.
Return JSON only:
{
  "score": number 0-100,
  "reasons": string[] (Hebrew, short),
  "disclaimer": "התאמה הסתברותית בלבד — לא אישור זהות."
}
Rules:
- Never claim identity confirmation.
- Weight species mismatch as score 0.
- Consider color, breed, marks, location/time if provided.
- If photos are provided, use visual similarity cautiously.
- Cap score at 90.`;

const extractJson = (text = "") => {
  const trimmed = String(text || "").trim();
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

const summarize = (report = {}) => ({
  kind: report.kind || null,
  species: report.species || null,
  breed: report.breed || null,
  color: report.color || null,
  size: report.size || null,
  marks: report.marks || null,
  city: report.city || null,
  eventAt: report.eventAt || null,
  location: report.location || null,
  description: String(report.description || "").slice(0, 400),
  photoCount: Array.isArray(report.photos) ? report.photos.length : 0,
});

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

  const { idToken, lost, found, heuristicScore } = body;
  if (!idToken || !lost || !found) {
    return jsonResponse(400, {
      error: "missing_fields",
      message: "חסרים פרטי דיווחים",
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
      message: "AI לא מוגדר — השתמשו בהתאמה ההיוריסטית",
      fallback: true,
      score: Number(heuristicScore) || 0,
      disclaimer: "התאמה הסתברותית בלבד — לא אישור זהות.",
    });
  }

  const content = [
    {
      type: "text",
      text: `Lost report: ${JSON.stringify(summarize(lost))}\nFound report: ${JSON.stringify(
        summarize(found)
      )}\nHeuristic score hint: ${Number(heuristicScore) || 0}`,
    },
  ];

  const lostPhoto = Array.isArray(lost.photos) ? lost.photos[0] : null;
  const foundPhoto = Array.isArray(found.photos) ? found.photos[0] : null;
  if (lostPhoto && String(lostPhoto).startsWith("http")) {
    content.push({
      type: "image_url",
      image_url: { url: lostPhoto, detail: "low" },
    });
  }
  if (foundPhoto && String(foundPhoto).startsWith("http")) {
    content.push({
      type: "image_url",
      image_url: { url: foundPhoto, detail: "low" },
    });
  }

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.PETZO_OPENAI_MATCH_MODEL || "gpt-4o-mini",
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("openai match failed", response.status, errText);
      return jsonResponse(502, {
        error: "ai_failed",
        message: "שירות ההתאמה נכשל",
        fallback: true,
        score: Number(heuristicScore) || 0,
      });
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content || "";
    const parsed = extractJson(raw) || {};
    let score = Math.round(Number(parsed.score));
    if (Number.isNaN(score)) score = Number(heuristicScore) || 0;
    score = Math.max(0, Math.min(90, score));

    return jsonResponse(200, {
      score,
      reasons: Array.isArray(parsed.reasons) ? parsed.reasons.slice(0, 8) : [],
      disclaimer:
        parsed.disclaimer ||
        "התאמה הסתברותית בלבד — לא אישור זהות.",
      source: "ai",
    });
  } catch (error) {
    console.error(error);
    return jsonResponse(500, {
      error: "server_error",
      message: "שגיאת שרת בהתאמה",
      fallback: true,
      score: Number(heuristicScore) || 0,
    });
  }
};
