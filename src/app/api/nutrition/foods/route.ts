import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const foodSchema = z.object({
  name: z.string().trim().min(1, "Food name is required"),
  brand: z.string().trim().optional(),
  servingSize: z.coerce.number().positive("Serving size must be greater than zero"),
  servingUnit: z.string().trim().min(1, "Serving unit is required"),
  calories: z.coerce.number().nonnegative("Calories must be zero or greater"),
  proteinGrams: z.coerce.number().nonnegative("Protein must be zero or greater"),
  carbGrams: z.coerce.number().nonnegative("Carbs must be zero or greater"),
  fatGrams: z.coerce.number().nonnegative("Fat must be zero or greater"),
});

export async function GET() {
  const user = await getCurrentUser();

  const foods = await db.food.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(foods);
}

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const parsed = foodSchema.safeParse(payload);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const user = await getCurrentUser();

    const food = await db.food.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        brand: parsed.data.brand ?? null,
        servingSize: parsed.data.servingSize,
        servingUnit: parsed.data.servingUnit,
        calories: parsed.data.calories,
        proteinGrams: parsed.data.proteinGrams,
        carbGrams: parsed.data.carbGrams,
        fatGrams: parsed.data.fatGrams,
      },
    });

    return NextResponse.json(food, { status: 201 });
  } catch (error) {
    console.error("Failed to create food", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}
