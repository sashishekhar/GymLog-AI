import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import * as z from 'zod';

const optionalPositiveNumber = z.preprocess(
  (val) => (val === '' || val === null ? undefined : Number(val)),
  z.number().positive().optional(),
);

const bodyMeasurementSchema = z.object({
  chestCm: optionalPositiveNumber,
  waistCm: optionalPositiveNumber,
  armsCm: optionalPositiveNumber,
  thighsCm: optionalPositiveNumber,
  shouldersCm: optionalPositiveNumber,
  loggedAt: z.string().min(1, 'Date is required'),
  notes: z.string().optional(),
}).superRefine((data, ctx) => {
  const hasAnyMeasurement =
    data.chestCm !== undefined ||
    data.waistCm !== undefined ||
    data.armsCm !== undefined ||
    data.thighsCm !== undefined ||
    data.shouldersCm !== undefined;

  if (!hasAnyMeasurement) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'At least one measurement must be provided',
      path: ['chestCm'],
    });
  }
});

export async function GET() {
  try {
    const user = await getCurrentUser();

    const bodyMeasurements = await db.bodyMeasurement.findMany({
      where: {
        userId: user.id,
      },
      orderBy: {
        loggedAt: 'desc',
      },
    });

    return NextResponse.json(bodyMeasurements);
  } catch (error) {
    console.error('[BODY_MEASUREMENT_API_GET]', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();

    const validatedFields = bodyMeasurementSchema.safeParse(body);

    if (!validatedFields.success) {
      return new NextResponse(JSON.stringify(validatedFields.error.flatten().fieldErrors), { status: 400 });
    }

    const { chestCm, waistCm, armsCm, thighsCm, shouldersCm, loggedAt, notes } = validatedFields.data;
    const parsedDate = new Date(loggedAt);

    if (Number.isNaN(parsedDate.getTime())) {
      return new NextResponse('Invalid date', { status: 400 });
    }

    const newBodyMeasurement = await db.bodyMeasurement.create({
      data: {
        userId: user.id,
        chestCm: chestCm,
        waistCm: waistCm,
        armsCm: armsCm,
        thighsCm: thighsCm,
        shouldersCm: shouldersCm,
        loggedAt: parsedDate,
        notes: notes ?? null,
      },
    });

    return NextResponse.json(newBodyMeasurement, { status: 201 });
  } catch (error) {
    console.error('[BODY_MEASUREMENT_API_POST]', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
