import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const mealSchema = z.object({
  type: z.enum(["BREAKFAST", "LUNCH", "DINNER", "SNACK"]),
  eatenAt: z.string().trim().min(1, "Meal time is required"),
  description: z.string().trim().min(10, "Meal description is required"),
});

const parsedItemSchema = z.object({
  name: z.string().trim().min(1),
  quantity: z.coerce.number().positive(),
  unit: z.string().trim().min(1),
  servingSize: z.coerce.number().positive(),
  servingUnit: z.string().trim().min(1),
  calories: z.coerce.number().nonnegative(),
  proteinGrams: z.coerce.number().nonnegative(),
  carbGrams: z.coerce.number().nonnegative(),
  fatGrams: z.coerce.number().nonnegative(),
});

const parsedMealSchema = z.object({
  items: z.array(parsedItemSchema).min(1),
  totalCalories: z.coerce.number().nonnegative(),
  totalProtein: z.coerce.number().nonnegative(),
  totalCarbs: z.coerce.number().nonnegative(),
  totalFat: z.coerce.number().nonnegative(),
  analysis: z.string().trim().min(1),
});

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

function extractJsonStringValue(text: string, key: string) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`"${escapedKey}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`),
    new RegExp(`'${escapedKey}'\\s*:\\s*'((?:\\\\.|[^'\\\\])*)'`),
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (match?.[1]) {
      return match[1].replace(/\\"/g, '"').replace(/\\n/g, "\n").trim();
    }
  }

  return null;
}

function extractAnalysisText(rawText: string) {
  const sanitizedText = sanitizeJsonText(rawText);
  const directAnalysis = extractJsonStringValue(sanitizedText, "analysis");

  if (directAnalysis) {
    return directAnalysis;
  }

  const headingMatch = rawText.match(/analysis\s*[:\-]\s*([\s\S]+)/i);

  if (headingMatch?.[1]) {
    return headingMatch[1].trim();
  }

  const plainText = rawText.replace(/^```[\w-]*\s*/i, "").replace(/```$/, "").trim();
  return plainText || null;
}

function normalizeIngredientName(name: string) {
  const cleanedName = name.trim().replace(/\s+/g, " ");

  const withoutQuantityPrefix = cleanedName.replace(/^\d+(?:\.\d+)?\s+/i, "");
  const withoutArticle = withoutQuantityPrefix.replace(/^a\s+/i, "").replace(/^an\s+/i, "");
  const withoutLeadingDescriptor = withoutArticle.replace(/^(small|tiny|large|medium|big)\s+/i, "");

  return withoutLeadingDescriptor.replace(/\b(small|tiny|large|medium|big)\b/gi, "").trim();
}

function parseDescriptionItems(description: string) {
  return description
    .split(/[,;]+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((chunk) => {
      const quantityMatch = chunk.match(/^(\d+(?:\.\d+)?)\s*(.+)$/i);
      const quantity = quantityMatch ? Number(quantityMatch[1]) : 1;
      const name = quantityMatch ? quantityMatch[2].trim() : chunk;

      return {
        name: normalizeIngredientName(name),
        quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
        unit: "serving",
        servingSize: 1,
        servingUnit: "serving",
        calories: 0,
        proteinGrams: 0,
        carbGrams: 0,
        fatGrams: 0,
      };
    });
}

function buildFallbackAnalysis(items: Array<{ name: string; quantity: number }>) {
  const itemNames = items.map((item) => item.name);
  const descriptionText = itemNames.join(", ");
  const hasEggs = itemNames.some((item) => /egg|eggs/.test(item.toLowerCase()));
  const hasCarbs = itemNames.some((item) => /chapati|roti|paratha|rice|bread|toast|potato|bhujiya|pasta|idli|dosa|naan/.test(item.toLowerCase()));
  const hasCoffee = itemNames.some((item) => /coffee|tea/.test(item.toLowerCase()));

  const proteinSentence = hasEggs
    ? "The eggs contribute a meaningful protein component for satiety and muscle repair."
    : "The meal includes a noticeable protein component from its main ingredients.";

  const carbSentence = hasCarbs
    ? "Carbohydrates from the starchy items provide a solid energy source."
    : "The meal is still energy-dense and suitable as a filling meal.";

  const coffeeSentence = hasCoffee
    ? "The coffee adds a lighter, caffeine-based component to the meal."
    : "";

  const summary = `This meal provides a substantial amount of energy and satiety, with ${descriptionText} contributing a mixed balance of nutrients. ${proteinSentence} ${carbSentence} ${coffeeSentence}`.trim();

  const bulletList = items
    .map((item) => `- ${item.name} ${item.quantity} serving(s)`)
    .join("\n");

  return `${summary}\n\n${bulletList}`;
}

function buildFallbackMealNutrition(description: string, analysisOverride?: string | null) {
  const fallbackItems = parseDescriptionItems(description);

  return {
    items: fallbackItems.length
      ? fallbackItems
      : [
          {
            name: description.trim().slice(0, 80) || "Logged meal",
            quantity: 1,
            unit: "serving",
            servingSize: 1,
            servingUnit: "serving",
            calories: 0,
            proteinGrams: 0,
            carbGrams: 0,
            fatGrams: 0,
          },
        ],
    totalCalories: 0,
    totalProtein: 0,
    totalCarbs: 0,
    totalFat: 0,
    analysis: analysisOverride?.trim() || buildFallbackAnalysis(fallbackItems),
  };
}

function normalizeAnalysisText(analysis: string | null | undefined, description: string, items: Array<{ name: string; quantity: number }>) {
  const trimmed = analysis?.trim();

  if (!trimmed) {
    return buildFallbackAnalysis(items);
  }

  if (trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed.includes('"items"')) {
    return buildFallbackAnalysis(items);
  }

  return trimmed;
}

async function parseMealWithGemini(description: string) {
  const geminiKey = process.env.GEMINI_API_KEY;

  if (!geminiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const prompt = `You are a nutrition analyst. A user gives a meal description with ingredients, quantities, and preparation details. Return only a valid JSON object matching this schema:
{
  "items": [
    {
      "name": "string",
      "quantity": number,
      "unit": "string",
      "servingSize": number,
      "servingUnit": "string",
      "calories": number,
      "proteinGrams": number,
      "carbGrams": number,
      "fatGrams": number
    }
  ],
  "totalCalories": number,
  "totalProtein": number,
  "totalCarbs": number,
  "totalFat": number,
  "analysis": "string"
}
CRITICAL Requirements:
1. For each item, calories/protein/carbs/fat must be per one serving. 
2. Use the provided quantity to indicate how many servings the user ate.
3. If you include double quotes inside any string field (like name or analysis), you MUST escape them with a backslash (e.g., \\"item\\").`;

  const googleModel = process.env.GEMINI_MODEL ?? "gemini-1.5-flash";
  const modelName = googleModel.startsWith("models/") ? googleModel.replace("models/", "") : googleModel;

  const cleanKey = geminiKey.trim().replace(/^['"]|['"]$/g, "");
  const googleUrlBase = "https://generativelanguage.googleapis.com/v1beta/models/" + modelName + ":generateContent";

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  const finalUrl = cleanKey.startsWith("AQ.") ? googleUrlBase : googleUrlBase + "?key=" + cleanKey;

  if (cleanKey.startsWith("AQ.")) {
    headers["Authorization"] = "Bearer " + cleanKey;
  }

  const gResp = await fetch(finalUrl, {
    method: "POST",
    headers: headers,
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt + "\n\nMeal description:\n" + description }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1, 
        maxOutputTokens: 2048,
        responseMimeType: "application/json" 
      }
    }),
  });

  if (!gResp.ok) {
    const body = await gResp.text();
    throw new Error(`Gemini API returned ${gResp.status}: ${body}`);
  }

  const gJson = await gResp.json();
  const rawText = gJson.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error("Empty or structurally unparseable content payload received from Gemini API");
  }

  const cleanedText = sanitizeJsonText(rawText);

  try {
    const parsed = JSON.parse(cleanedText);
    const parsedMeal = parsedMealSchema.safeParse(parsed);

    if (!parsedMeal.success) {
      throw parsedMeal.error;
    }

    return {
      ...parsedMeal.data,
      analysis: normalizeAnalysisText(parsedMeal.data.analysis, description, parsedMeal.data.items),
    };
  } catch (error) {
    console.error("Raw Gemini output that failed to parse:", rawText);
    return buildFallbackMealNutrition(description, extractAnalysisText(rawText));
  }
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  const url = new URL(request.url);
  const dateValue = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);

  const start = new Date(`${dateValue}T00:00:00`);
  const end = new Date(`${dateValue}T23:59:59.999`);

  const meals = await db.meal.findMany({
    where: {
      userId: user.id,
      eatenAt: {
        gte: start,
        lte: end,
      },
    },
    orderBy: { eatenAt: "asc" },
    include: {
      items: {
        include: { food: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return NextResponse.json(meals);
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const parsed = mealSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const mealNutrition = await parseMealWithGemini(parsed.data.description);
    const user = await getCurrentUser();

    const meal = await db.meal.create({
      data: {
        userId: user.id,
        type: parsed.data.type,
        eatenAt: new Date(parsed.data.eatenAt),
        notes: `Description: ${parsed.data.description}\n\nAnalysis: ${mealNutrition.analysis}`,
        items: {
          create: mealNutrition.items.map((item) => ({
            food: {
              create: {
                userId: user.id,
                name: item.name,
                brand: null,
                servingSize: item.servingSize,
                servingUnit: item.servingUnit,
                calories: item.calories,
                proteinGrams: item.proteinGrams,
                carbGrams: item.carbGrams,
                fatGrams: item.fatGrams,
              },
            },
            quantity: item.quantity,
          })),
        },
      },
      include: {
        items: {
          include: { food: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return NextResponse.json(meal, { status: 201 });
  } catch (error) {
    console.error("Failed to create meal", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}