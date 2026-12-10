const MODEL = "gemini-3.5-flash-lite";
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 5;
const requestLog = new Map();

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.end(JSON.stringify(body));
}

function clientKey(req) {
  return (req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
    .toString().split(",")[0].trim();
}

function allowed(value, values) {
  return typeof value === "string" && values.includes(value);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Method not allowed." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return json(res, 500, { error: "The server is missing its Gemini configuration." });

  const now = Date.now();
  const key = clientKey(req);
  const recent = (requestLog.get(key) || []).filter((timestamp) => now - timestamp < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    return json(res, 429, { error: "Too many generation requests. Please wait a minute and try again." });
  }
  recent.push(now);
  requestLog.set(key, recent);

  const body = req.body || {};
  const olympiad = body.olympiad;
  const domain = body.domain;
  const difficulty = body.difficulty;
  const language = body.language;
  const exemplar = typeof body.exemplar === "string" ? body.exemplar.slice(0, 2500) : "";

  if (!allowed(olympiad, ["BAO", "BdOAA", "BSO", "IOAA Junior", "IOAA", "USAAO"]) ||
      !allowed(domain, ["Stellar Astrophysics", "Celestial Mechanics", "Cosmology & Redshift", "Observational & Optics"]) ||
      !allowed(difficulty, ["Regional / Junior", "National Final", "International / IOAA"]) ||
      !allowed(language, ["en", "bn"])) {
    return json(res, 400, { error: "Invalid problem-generation options." });
  }

  const prompt = `Create one original ${olympiad} astronomy and astrophysics Olympiad problem in the domain "${domain}" at difficulty "${difficulty}".
Language: ${language === "bn" ? "Bangla (with standard LaTeX math symbols)" : "English"}.
Style exemplar from ${olympiad}: "${exemplar}"
Return ONLY valid JSON with keys:
- title (string)
- statement (string using $...$ LaTeX for math and giving exact numerical inputs)
- hint1 (string explaining the physical setup without giving the equation)
- hint2 (string giving the key governing formula)
- solution (string showing concise algebraic derivation and final numeric result)
- answer (number, exact numeric value)
- unit (string)`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.7 }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Gemini request failed", response.status, errorText.slice(0, 300));
      return json(res, response.status === 429 ? 429 : 502, { error: "Gemini could not generate a problem right now. Please try again shortly." });
    }

    const data = await response.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const parsed = JSON.parse(raw);
    if (!parsed.statement || typeof parsed.answer !== "number") {
      return json(res, 502, { error: "Gemini returned an incomplete problem." });
    }
    return json(res, 200, parsed);
  } catch (error) {
    console.error("Generation endpoint error", error);
    return json(res, 502, { error: "Unable to generate a problem right now. Please try again shortly." });
  }
}
