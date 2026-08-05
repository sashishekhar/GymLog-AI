
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ exerciseId: string }> },
) {
  try {
    const { exerciseId } = await params;
    const user = await getCurrentUser();

    if (!exerciseId) {
      return new NextResponse('Missing exerciseId', { status: 400 });
    }

    const prs = await db.workoutSet.groupBy({
      by: ['reps'],
      where: {
        workoutExercise: {
          exerciseId: exerciseId,
          workoutSession: {
            userId: user.id,
          },
        },
        reps: {
          not: null,
        },
        weightKg: {
            not: null,
        }
      },
      _max: {
        weightKg: true,
      },
      orderBy: {
        reps: 'asc',
      },
    });

    return NextResponse.json(prs);
  } catch (error) {
    console.error('[PRS_API_GET]', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
