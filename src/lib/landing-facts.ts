import { LIBRARY_DEMO_KEYS } from "@/lib/exercise-demos";
import {
  daysPerWeek,
  EQUIPMENT_LABELS,
  exercisesPerWorkout,
  formatExerciseRange,
  LEVEL_LABELS,
  programMinutes,
  PROGRAMS,
} from "@/lib/programs";

/** A program card on the landing page, already formatted for display. */
export interface LandingProgram {
  slug: string;
  name: string;
  summary: string;
  days: number;
  level: string;
  minutes: number;
  exercises: string;
  equipment: string;
}

/** Numbers and programs the landing page quotes, taken from the app's data. */
export interface LandingFacts {
  programCount: number;
  exerciseCount: number;
  featuredPrograms: LandingProgram[];
}

/** Programs shown on the page (the rest are one click away in the app). */
const FEATURED_SLUGS = [
  "founders-split",
  "full-body-beginner",
  "push-pull-legs",
  "upper-lower",
  "dumbbell-full-body",
  "home-bodyweight",
];

/**
 * Worked out on the server so the counts can't drift out of date, without
 * shipping the program and exercise data to every landing-page visitor.
 */
export function getLandingFacts(): LandingFacts {
  return {
    programCount: PROGRAMS.length,
    exerciseCount: Object.keys(LIBRARY_DEMO_KEYS).length,
    featuredPrograms: FEATURED_SLUGS.flatMap((slug) => {
      const program = PROGRAMS.find((p) => p.slug === slug);
      if (!program) return [];
      return [
        {
          slug: program.slug,
          name: program.name,
          summary: program.summary,
          days: daysPerWeek(program),
          level: LEVEL_LABELS[program.level],
          minutes: programMinutes(program),
          exercises: formatExerciseRange(exercisesPerWorkout(program)),
          equipment: EQUIPMENT_LABELS[program.equipment],
        },
      ];
    }),
  };
}
