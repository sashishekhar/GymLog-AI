import { z } from "zod";

export type AiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: string; fallback: T };

function sanitizeJsonText(rawText: string) {
  let text = rawText.trim();

  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  }

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");

  if (firstBrace >= 0 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }

  return text;
}

/**
 * Attempts to recover malformed JSON by fixing common LLM issues.
 * Returns the parsed object or throws if unrecoverable.
 */
function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Try 1: replace unescaped single quotes used as string delimiters with double quotes
    let fixed = text.replace(/(?<=[{,]\s*)'(?=[^']*':)/g, '"');
    fixed = fixed.replace(/:\s*'([^']*)'([,}\]\s])/g, ':"$1"$2');

    try {
      return JSON.parse(fixed);
    } catch {
      // Try 2: add a closing quote at the end if unterminated string
      if (fixed.endsWith('"') === false && fixed.lastIndexOf('"') > fixed.lastIndexOf('{')) {
        fixed += '"';
      }
      try {
        return JSON.parse(fixed);
      } catch {
        // Try 3: ensure the JSON ends properly
        if (!fixed.endsWith("}")) {
          fixed += "}";
        }
        try {
          return JSON.parse(fixed);
        } catch {
          // Try 4: escape any unescaped double quotes inside string values
          fixed = fixed.replace(/(?<=:\s*")([^"]*?)"(?=[^"]*?"[,}\]])/g, "$1\\\"");
          return JSON.parse(fixed);
        }
      }
    }
  }
}

/**
 * Calls the Gemini REST API with a system prompt and user data,
 * validates the response against the provided Zod schema,
 * and returns a structured AiResponse.
 *
 * On failure (API error, parse error, validation error) it returns
 * { success: false, error: <message>, fallback: fallbackValue }.
 */
export async function callGemini<T>(
  systemPrompt: string,
  userData: string,
  schema: z.ZodType<T>,
  fallbackValue: T,
  options?: { temperature?: number; maxOutputTokens?: number },
): Promise<AiResponse<T>> {
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!geminiKey) {
    return { success: false, error: "GEMINI_API_KEY is not configured", fallback: fallbackValue };
  }

  const googleModel = process.env.GEMINI_MODEL ?? "gemini-1.5-flash";
  const modelName = googleModel.startsWith("models/") ? googleModel.replace("models/", "") : googleModel;

  const cleanKey = geminiKey.trim().replace(/^['"]|['"]$/g, "");
  const googleUrlBase = "https://generativelanguage.googleapis.com/v1beta/models/" + modelName + ":generateContent";

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const finalUrl = cleanKey.startsWith("AQ.") ? googleUrlBase : googleUrlBase + "?key=" + cleanKey;

  if (cleanKey.startsWith("AQ.")) {
    headers["Authorization"] = "Bearer " + cleanKey;
  }

  try {
    const gResp = await fetch(finalUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        contents: [{ parts: [{ text: systemPrompt + "\n\nUser data:\n" + userData }] }],
        generationConfig: {
          temperature: options?.temperature ?? 0.0,
          maxOutputTokens: options?.maxOutputTokens ?? 8192,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!gResp.ok) {
      const body = await gResp.text();
      console.error("[AI] Gemini API error:", gResp.status, body);
      return { success: false, error: `Gemini API returned ${gResp.status}`, fallback: fallbackValue };
    }

    const gJson = await gResp.json();
    const rawText = gJson.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return { success: false, error: "Empty response from Gemini API", fallback: fallbackValue };
    }

    const cleanedText = sanitizeJsonText(rawText);

    let parsed: unknown;
    try {
      parsed = tryParseJson(cleanedText);
    } catch {
      console.error("[AI] Failed to parse Gemini JSON. Raw:", rawText.slice(0, 500));
      return { success: false, error: "Failed to parse AI response as JSON", fallback: fallbackValue };
    }

    const validated = schema.safeParse(parsed);

    if (!validated.success) {
      console.error("[AI] Zod validation failed:", validated.error.flatten().fieldErrors);
      console.error("[AI] Raw Gemini output:", rawText.slice(0, 500));
      return { success: false, error: "AI response failed validation", fallback: fallbackValue };
    }

    return { success: true, data: validated.data };
  } catch (error) {
    console.error("[AI] Unexpected error:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error", fallback: fallbackValue };
  }
}