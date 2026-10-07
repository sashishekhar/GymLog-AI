import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { z } from "zod";
import { callGemini, sanitizeJsonText, tryParseJson } from "@/lib/ai";

const testSchema = z.object({
  name: z.string().min(1),
  value: z.number(),
});

const fallbackValue = { name: "fallback", value: -1 };

type MockFetchResponse = {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
};

/** Builds the success envelope Gemini returns when text() is awaited. */
function successEnvelope(payloadText: string): string {
  return JSON.stringify({
    candidates: [{ content: { parts: [{ text: payloadText }] } }],
  });
}

/** A simple JSON payload to embed inside the Gemini envelope. */
const benchPayload = JSON.stringify({ name: "bench", value: 5 });

function okResponse(envelopeText: string): MockFetchResponse {
  return {
    ok: true,
    status: 200,
    text: async () => envelopeText,
  };
}

describe("sanitizeJsonText", () => {
  it("strips markdown-fenced JSON blocks", () => {
    expect(sanitizeJsonText('```json\n{"name":"bench"}\n```')).toBe(
      '{"name":"bench"}',
    );
  });

  it("removes fence markers even for content with no braces (uniquely exercises fence-stripping)", () => {
    // The brace-slicing step only ever removes text outside { ... }, so a
    // brace-less fenced block is untouched by it. If fence-stripping were
    // removed this assertion would fail — it cannot be satisfied by slice().
    expect(sanitizeJsonText("```\nplain text, no braces\n```")).toBe(
      "plain text, no braces",
    );
  });

  it("trims surrounding prose leaving only the JSON object", () => {
    expect(
      sanitizeJsonText(
        'Here is the result:\n{"name":"bench","value":5}\nHope this helps!',
      ),
    ).toBe('{"name":"bench","value":5}');
  });

  it("leaves plain valid JSON intact", () => {
    expect(sanitizeJsonText('{"name":"bench","value":5}')).toBe(
      '{"name":"bench","value":5}',
    );
  });
});

describe("tryParseJson", () => {
  it("parses valid JSON", () => {
    expect(tryParseJson('{"name":"bench","value":5}')).toEqual({
      name: "bench",
      value: 5,
    });
  });

  it("recovers a payload with single-quoted values", () => {
    expect(tryParseJson('{"name": \'bench\', "value": 5}')).toEqual({
      name: "bench",
      value: 5,
    });
  });

  it("recovers a payload missing a closing brace", () => {
    expect(tryParseJson('{"name":"bench"')).toEqual({ name: "bench" });
  });

  it("throws on unrecoverable garbage", () => {
    expect(() => tryParseJson("this is definitely not json @@@")).toThrow();
  });
});

describe("callGemini", () => {
  beforeAll(() => {
    process.env.GEMINI_API_KEY = "test-key";
    delete process.env.GEMINI_MODEL;
  });

  afterAll(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns success:false without calling fetch when GEMINI_API_KEY is not set", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    delete process.env.GEMINI_API_KEY;
    try {
      const result = await callGemini(
        "system prompt",
        "user data",
        testSchema,
        fallbackValue,
      );

      expect(result.success).toBe(false);
      if (result.success === false) {
        expect(result.error).toBe("GEMINI_API_KEY is not configured");
        expect(result.fallback).toEqual(fallbackValue);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      process.env.GEMINI_API_KEY = "test-key";
    }
  });

  it("returns success:true with deep-equal data and posts to the default model", async () => {
    const calls: { url: unknown }[] = [];
    const fetchMock = vi.fn(
      async (url: unknown): Promise<MockFetchResponse> => {
        calls.push({ url });
        return okResponse(successEnvelope(benchPayload));
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
    );

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ name: "bench", value: 5 });
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const url = String(calls[0].url);
    expect(url).toContain("gemini-2.5-flash");
    expect(url).toContain("key=test-key");
  });

  it("retries once on a 5xx then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => "boom",
      })
      .mockResolvedValueOnce(okResponse(successEnvelope(benchPayload)));
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
    );

    expect(result.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns success:false after retrying once on persistent 5xx", async () => {
    const fetchMock = vi.fn(async (): Promise<MockFetchResponse> => ({
      ok: false,
      status: 500,
      text: async () => "boom",
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
    );

    expect(result.success).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    if (result.success === false) {
      expect(result.error).toContain("500");
    }
  });

  it("does not retry on a 4xx response", async () => {
    const fetchMock = vi.fn(async (): Promise<MockFetchResponse> => ({
      ok: false,
      status: 400,
      text: async () => "bad request",
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
    );

    expect(result.success).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    if (result.success === false) {
      expect(result.error).toContain("400");
    }
  });

  it("retries once on a network error then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(okResponse(successEnvelope(benchPayload)));
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
    );

    expect(result.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does NOT retry after a timeout — a second slow attempt only doubles the wait", async () => {
    const timeout = new Error("The operation was aborted due to timeout");
    timeout.name = "TimeoutError";
    const fetchMock = vi.fn().mockRejectedValue(timeout);
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/did not respond within/);
      expect(result.fallback).toEqual(fallbackValue);
    }
  });

  it("turns thinking off for Flash models unless the caller opts in", async () => {
    const bodies: Array<{ generationConfig: Record<string, unknown> }> = [];
    const fetchMock = vi.fn(
      async (
        _url: unknown,
        init: { body: string },
      ): Promise<MockFetchResponse> => {
        bodies.push(JSON.parse(init.body));
        return okResponse(successEnvelope(benchPayload));
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    await callGemini("s", "u", testSchema, fallbackValue);
    await callGemini("s", "u", testSchema, fallbackValue, {
      thinkingBudget: 512,
    });

    expect(bodies[0].generationConfig.thinkingConfig).toEqual({
      thinkingBudget: 0,
    });
    expect(bodies[1].generationConfig.thinkingConfig).toEqual({
      thinkingBudget: 512,
    });
  });

  it("sends no thinkingConfig to non-Flash models (they can't disable thinking)", async () => {
    process.env.GEMINI_MODEL = "gemini-2.5-pro";
    const bodies: Array<{ generationConfig: Record<string, unknown> }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (
          _url: unknown,
          init: { body: string },
        ): Promise<MockFetchResponse> => {
          bodies.push(JSON.parse(init.body));
          return okResponse(successEnvelope(benchPayload));
        },
      ),
    );

    await callGemini("s", "u", testSchema, fallbackValue);
    delete process.env.GEMINI_MODEL;

    expect(bodies[0].generationConfig).not.toHaveProperty("thinkingConfig");
  });

  it("uses options.onFailure result as fallback on validation failure", async () => {
    const rawText = JSON.stringify({ name: "bench" });
    const onFailure = vi.fn(() => ({ name: "salvaged", value: -1 }));
    const fetchMock = vi.fn(async (): Promise<MockFetchResponse> =>
      okResponse(successEnvelope(rawText)),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
      {
        onFailure,
      },
    );

    expect(result.success).toBe(false);
    if (result.success === false) {
      expect(result.fallback).toEqual({ name: "salvaged", value: -1 });
    }
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(onFailure).toHaveBeenCalledWith(rawText);
  });

  it("returns fallbackValue on validation failure when onFailure is not provided", async () => {
    const fetchMock = vi.fn(async (): Promise<MockFetchResponse> =>
      okResponse(successEnvelope(JSON.stringify({ name: "bench" }))),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await callGemini(
      "system prompt",
      "user data",
      testSchema,
      fallbackValue,
    );

    expect(result.success).toBe(false);
    if (result.success === false) {
      expect(result.fallback).toBe(fallbackValue);
      expect(result.fallback).toEqual(fallbackValue);
    }
  });
});
