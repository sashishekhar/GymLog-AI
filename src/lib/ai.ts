import { z } from "zod";

export type AiResponse<T> =
  { success: true; data: T } | { success: false; error: string; fallback: T };

const GEMINI_DEFAULT_MODEL = "gemini-2.5-flash";
/**
 * Per-attempt budget. A full coach response (~1.5k output tokens) measured
 * 7–9 s with thinking off and ~14 s with it on, so the old 15 s budget timed
 * out whenever Gemini was even slightly loaded.
 */
const GEMINI_TIMEOUT_MS = 25_000;
const GEMINI_MAX_ATTEMPTS = 2;
const GEMINI_RETRY_BACKOFF_MS = 800;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function sanitizeJsonText(rawText: string) {
  let text = rawText.trim();

  if (text.startsWith("```")) {
    text = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```$/, "")
      .trim();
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
export function tryParseJson(text: string): unknown {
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
      if (
        fixed.endsWith('"') === false &&
        fixed.lastIndexOf('"') > fixed.lastIndexOf("{")
      ) {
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
          fixed = fixed.replace(
            /(?<=:\s*")([^"]*?)"(?=[^"]*?"[,}\]])/g,
            '$1\\"',
          );
          return JSON.parse(fixed);
        }
      }
    }
  }
}

type GeminiFetchResult =
  | { kind: "ok"; status: number; text: string }
  | { kind: "http-error"; status: number; text: string }
  | { kind: "network-error"; error: string };

function isTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

/**
 * POSTs to Gemini with a per-attempt timeout and a single retry on fast
 * transient failures (5xx such as 503 "high demand", or a dropped
 * connection). 4xx responses are not retried — they indicate a request
 * problem, not a server hiccup. A TIMEOUT is not retried either: the model
 * was slow, and a second slow attempt only doubled the user's wait (the
 * old 15 s × 2 produced 36 s requests that still failed).
 */
async function fetchGemini(
  url: string,
  headers: Record<string, string>,
  body: string,
): Promise<GeminiFetchResult> {
  let lastStatus = 0;
  let lastError: unknown = null;
  let lastBody = "";

  for (let attempt = 0; attempt < GEMINI_MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      await sleep(GEMINI_RETRY_BACKOFF_MS * attempt);
    }
    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });
      const text = await res.text();
      if (res.ok) return { kind: "ok", status: res.status, text };
      if (res.status < 500)
        return { kind: "http-error", status: res.status, text };
      // 5xx — retry once.
      lastStatus = res.status;
      lastBody = text;
    } catch (error) {
      lastError = error;
      if (isTimeout(error)) break;
      // Network error — retry once.
    }
  }

  if (lastStatus > 0) {
    console.error(
      `[AI] Gemini API error (retries exhausted):`,
      lastStatus,
      lastBody,
    );
    return { kind: "http-error", status: lastStatus, text: lastBody };
  }
  const message = isTimeout(lastError)
    ? `Gemini did not respond within ${GEMINI_TIMEOUT_MS / 1000}s`
    : lastError instanceof Error
      ? lastError.message
      : "Network error";
  return { kind: "network-error", error: message };
}

export interface GeminiCallOptions<T> {
  temperature?: number;
  maxOutputTokens?: number;
  /**
   * Called when Gemini returned a response but it could not be parsed or
   * validated. Receives the raw text so callers can salvage partial data
   * (e.g. a readable analysis sentence from a nutrition parse). When
   * absent, the static `fallbackValue` is returned instead.
   */
  onFailure?: (rawText: string) => T;
  /**
   * Thinking-token budget for Gemini 2.5 models. Defaults to 0 (off) on
   * Flash: these calls fill a fixed JSON shape from data we already
   * aggregated, so the hidden reasoning only added ~5 s and extra tokens per
   * request. Ignored for non-Flash models, which cannot disable thinking.
   */
  thinkingBudget?: number;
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
  options?: GeminiCallOptions<T>,
): Promise<AiResponse<T>> {
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!geminiKey) {
    return {
      success: false,
      error: "GEMINI_API_KEY is not configured",
      fallback: fallbackValue,
    };
  }

  const googleModel = process.env.GEMINI_MODEL ?? GEMINI_DEFAULT_MODEL;
  const modelName = googleModel.startsWith("models/")
    ? googleModel.replace("models/", "")
    : googleModel;

  const cleanKey = geminiKey.trim().replace(/^['"]|['"]$/g, "");
  const googleUrlBase =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    modelName +
    ":generateContent";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const finalUrl = cleanKey.startsWith("AQ.")
    ? googleUrlBase
    : googleUrlBase + "?key=" + cleanKey;

  if (cleanKey.startsWith("AQ.")) {
    headers["Authorization"] = "Bearer " + cleanKey;
  }

  const result = await fetchGemini(
    finalUrl,
    headers,
    JSON.stringify({
      contents: [
        { parts: [{ text: systemPrompt + "\n\nUser data:\n" + userData }] },
      ],
      generationConfig: {
        temperature: options?.temperature ?? 0.0,
        maxOutputTokens: options?.maxOutputTokens ?? 8192,
        responseMimeType: "application/json",
        ...(modelName.includes("flash")
          ? { thinkingConfig: { thinkingBudget: options?.thinkingBudget ?? 0 } }
          : {}),
      },
    }),
  );

  if (result.kind === "network-error") {
    console.error("[AI] Gemini network error:", result.error);
    return { success: false, error: result.error, fallback: fallbackValue };
  }
  if (result.kind === "http-error") {
    console.error("[AI] Gemini API error:", result.status, result.text);
    return {
      success: false,
      error: `Gemini API returned ${result.status}`,
      fallback: fallbackValue,
    };
  }

  let gJson: unknown;
  try {
    gJson = JSON.parse(result.text);
  } catch {
    console.error("[AI] Failed to parse Gemini response envelope.");
    return {
      success: false,
      error: "Empty response from Gemini API",
      fallback: fallbackValue,
    };
  }

  const rawText = (
    gJson as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    }
  ).candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    return {
      success: false,
      error: "Empty response from Gemini API",
      fallback: fallbackValue,
    };
  }

  const cleanedText = sanitizeJsonText(rawText);

  let parsed: unknown;
  try {
    parsed = tryParseJson(cleanedText);
  } catch {
    console.error(
      "[AI] Failed to parse Gemini JSON. Raw:",
      rawText.slice(0, 500),
    );
    return {
      success: false,
      error: "Failed to parse AI response as JSON",
      fallback: options?.onFailure ? options.onFailure(rawText) : fallbackValue,
    };
  }

  const validated = schema.safeParse(parsed);

  if (!validated.success) {
    console.error(
      "[AI] Zod validation failed:",
      validated.error.flatten().fieldErrors,
    );
    console.error("[AI] Raw Gemini output:", rawText.slice(0, 500));
    return {
      success: false,
      error: "AI response failed validation",
      fallback: options?.onFailure ? options.onFailure(rawText) : fallbackValue,
    };
  }

  return { success: true, data: validated.data };
}
