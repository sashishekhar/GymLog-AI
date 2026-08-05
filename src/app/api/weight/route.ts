import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();

    const weightLogs = await db.weightLog.findMany({
      where: {
        userId: user.id,
      },
      orderBy: {
        loggedAt: 'desc',
      },
    });

    return NextResponse.json(weightLogs);
  } catch (error) {
    console.error('[WEIGHT_API_GET]', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const { weightKg, loggedAt, notes } = body;

    const parsedWeight = Number(weightKg);
    const parsedDate = new Date(loggedAt);

    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      return new NextResponse('Invalid weight value', { status: 400 });
    }

    if (!loggedAt || Number.isNaN(parsedDate.getTime())) {
      return new NextResponse('Invalid date', { status: 400 });
    }

    const newWeightLog = await db.weightLog.create({
      data: {
        userId: user.id,
        weightKg: parsedWeight,
        loggedAt: parsedDate,
        notes: notes ?? null,
      },
    });

    return NextResponse.json(newWeightLog, { status: 201 });
  } catch (error) {
    console.error('[WEIGHT_API_POST]', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
