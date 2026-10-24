/**
 * Curated form videos for the public library, keyed by demo key (so clones
 * and imported copies get them too). Short, English, from two channels the
 * app's owner trusts. Every entry was checked to exist, allow embedding and
 * come from the credited channel; scripts/check-exercise-videos.ts re-checks.
 *
 * Which video plays (highest first):
 *   1. the user's own video for this exercise (personal, on their account);
 *   2. the link the owner attached to their own custom exercise;
 *   3. the curated video below.
 */

import { parseYouTubeUrl, type YouTubeRef } from "@/lib/youtube";

export const CHANNELS = {
  "Andrew Kwong": {
    label: "Andrew Kwong (DeltaBolic)",
    pattern: /deltabolic|andrew kwong/i,
  },
  "Tyler Path": { label: "Tyler Path", pattern: /tyler ?path/i },
} as const;
export type VideoChannel = keyof typeof CHANNELS;

export interface CuratedVideo {
  url: string;
  channel: VideoChannel;
  title: string;
}

export const LIBRARY_VIDEOS: Record<string, CuratedVideo> = {
  "bench-press": {
    url: "https://www.youtube.com/shorts/PTzUJkPrrDw",
    channel: "Andrew Kwong",
    title: "Bench Press Form Guide",
  },
  "incline-bench-press": {
    url: "https://www.youtube.com/shorts/98HWfiRonkE",
    channel: "Andrew Kwong",
    title: "The Perfect Incline Bench Press",
  },
  "decline-bench-press": {
    url: "https://www.youtube.com/shorts/a-UFQE4oxWY",
    channel: "Andrew Kwong",
    title: "Decline Bench Press Mistake (AVOID THIS!)",
  },
  "dumbbell-bench-press": {
    url: "https://www.youtube.com/shorts/WbCEvFA0NJs",
    channel: "Andrew Kwong",
    title: "FIX Your Dumbbell Bench Press (DO THIS INSTEAD!)",
  },
  "incline-dumbbell-press": {
    url: "https://www.youtube.com/shorts/8fXfwG4ftaQ",
    channel: "Andrew Kwong",
    title: "The PERFECT Incline Dumbbell Chest Press",
  },
  "dumbbell-fly": {
    url: "https://www.youtube.com/shorts/rk8YayRoTRQ",
    channel: "Andrew Kwong",
    title: "FIX THESE Dumbbell Chest Fly Mistakes!",
  },
  "cable-fly": {
    url: "https://www.youtube.com/shorts/I-Ue34qLxc4",
    channel: "Andrew Kwong",
    title: "The PERFECT Cable Chest Fly",
  },
  "push-ups": {
    url: "https://www.youtube.com/shorts/EGShi0FcidE",
    channel: "Andrew Kwong",
    title: "Do Pushups LIKE THIS!",
  },
  "pec-deck": {
    url: "https://www.youtube.com/shorts/903TCjHpD4Y",
    channel: "Tyler Path",
    title: "How to do Pec Deck Fly Properly for Chest Growth",
  },
  "chest-dip": {
    url: "https://www.youtube.com/shorts/5k7Atrwsty0",
    channel: "Tyler Path",
    title: "How to do Dips for Chest Growth",
  },
  deadlift: {
    url: "https://www.youtube.com/shorts/K8a_Ab9R-aI",
    channel: "Andrew Kwong",
    title: "The PERFECT Deadlift Guide",
  },
  "barbell-row": {
    url: "https://www.youtube.com/shorts/phVtqawIgbk",
    channel: "Andrew Kwong",
    title: "The PERFECT Barbell Row",
  },
  "seated-cable-row": {
    url: "https://www.youtube.com/shorts/zsGO2op7qW0",
    channel: "Tyler Path",
    title: "How to do Seated Cable Rows for Lats",
  },
  "lat-pulldown": {
    url: "https://www.youtube.com/shorts/bNmvKpJSWKM",
    channel: "Andrew Kwong",
    title: "The PERFECT Lat Pulldown (DO THIS!)",
  },
  "pull-ups": {
    url: "https://www.youtube.com/shorts/a7_k1upEPjc",
    channel: "Andrew Kwong",
    title: "Fix Your Pull-Ups",
  },
  "dumbbell-row": {
    url: "https://www.youtube.com/shorts/WkFX6_GxAs8",
    channel: "Andrew Kwong",
    title: "The PERFECT Dumbbell Row",
  },
  "face-pull": {
    url: "https://www.youtube.com/shorts/ywQsaOTRjzM",
    channel: "Andrew Kwong",
    title: "Do Face Pulls LIKE THIS!",
  },
  "overhead-press": {
    url: "https://www.youtube.com/shorts/4LBVP2Oe7fg",
    channel: "Andrew Kwong",
    title: "The PERFECT Barbell Overhead Press",
  },
  "seated-dumbbell-press": {
    url: "https://www.youtube.com/shorts/osEKVtXBLlU",
    channel: "Tyler Path",
    title: "How to Properly Setup for Seated Dumbbell Shoulder Press",
  },
  "arnold-press": {
    url: "https://www.youtube.com/shorts/AjB-UXErljM",
    channel: "Andrew Kwong",
    title: "The PERFECT Arnold Press",
  },
  "lateral-raise": {
    url: "https://www.youtube.com/shorts/lMYs7FY8os4",
    channel: "Andrew Kwong",
    title: "The PERFECT Lateral Raise",
  },
  "front-raise": {
    url: "https://www.youtube.com/shorts/eJ_HNftboic",
    channel: "Andrew Kwong",
    title: "Front Raise Mistake",
  },
  "reverse-fly": {
    url: "https://www.youtube.com/shorts/LsT-bR_zxLo",
    channel: "Andrew Kwong",
    title: "The PERFECT Dumbbell Rear Delt Fly (DO THIS!)",
  },
  shrug: {
    url: "https://www.youtube.com/shorts/h0zFdmOH-K0",
    channel: "Andrew Kwong",
    title: "Do Shrugs Like THIS INSTEAD! (For BIGGER TRAPS)",
  },
  "upright-row": {
    url: "https://www.youtube.com/shorts/AWsGWt-VMl8",
    channel: "Andrew Kwong",
    title: "STOP DOING THIS Upright Row Mistake",
  },
  squat: {
    url: "https://www.youtube.com/shorts/tNUq6b5t11Q",
    channel: "Andrew Kwong",
    title: "The PERFECT Barbell Squat (Step-by-Step Guide)",
  },
  "front-squat": {
    url: "https://www.youtube.com/shorts/_qv0m3tPd3s",
    channel: "Andrew Kwong",
    title: "The PERFECT Front Squat",
  },
  "bulgarian-split-squat": {
    url: "https://www.youtube.com/shorts/or1frhkjBDc",
    channel: "Andrew Kwong",
    title: "Bulgarian Split Squat Setup & Form Tips (DO THIS!)",
  },
  "leg-press": {
    url: "https://www.youtube.com/shorts/EotSw18oR9w",
    channel: "Andrew Kwong",
    title: "The PERFECT Leg Press",
  },
  "hack-squat": {
    url: "https://www.youtube.com/shorts/xb9RYrKQF1k",
    channel: "Tyler Path",
    title: "Best Foot Placement on Hack Squat for Growing Quads",
  },
  "leg-extension": {
    url: "https://www.youtube.com/shorts/uM86QE59Tgc",
    channel: "Andrew Kwong",
    title: "The PERFECT Leg Extension",
  },
  lunge: {
    url: "https://www.youtube.com/shorts/mJilHWIBWO8",
    channel: "Andrew Kwong",
    title: "The PERFECT Dumbbell Static Lunge",
  },
  "romanian-deadlift": {
    url: "https://www.youtube.com/shorts/hu3jRvTc_po",
    channel: "Andrew Kwong",
    title: "The PERFECT Dumbbell Romanian Deadlift",
  },
  "stiff-leg-deadlift": {
    url: "https://www.youtube.com/shorts/Wou9zVQrAfs",
    channel: "Andrew Kwong",
    title: "Romanian vs Stiff-Leg Deadlift (KNOW THE DIFFERENCE!)",
  },
  "leg-curl": {
    url: "https://www.youtube.com/shorts/EnZZIaPCb8k",
    channel: "Andrew Kwong",
    title: "The PERFECT Leg Curl",
  },
  "hip-thrust": {
    url: "https://www.youtube.com/shorts/CvuVYMFd11g",
    channel: "Andrew Kwong",
    title: "FIX THIS Hip Thrust Mistake!",
  },
  "cable-kickback": {
    url: "https://www.youtube.com/shorts/CyJtnoZRxPw",
    channel: "Andrew Kwong",
    title: "The PERFECT Cable Kickback",
  },
  "standing-calf-raise": {
    url: "https://www.youtube.com/shorts/ZoVJ81wmba8",
    channel: "Andrew Kwong",
    title: "Bigger Calves: Your Foot Position Matters",
  },
  "seated-calf-raise": {
    url: "https://www.youtube.com/shorts/60XGTGOjdXA",
    channel: "Tyler Path",
    title: "How to do Seated Calf Raises to actually grow your calves",
  },
  "barbell-curl": {
    url: "https://www.youtube.com/shorts/54x2WF1_Suc",
    channel: "Andrew Kwong",
    title: "The Perfect Barbell Bicep Curl (DO THIS!)",
  },
  "dumbbell-curl": {
    url: "https://www.youtube.com/shorts/MKWBV29S6c0",
    channel: "Andrew Kwong",
    title: "PERFECT Bicep Curl Form Tips",
  },
  "hammer-curl": {
    url: "https://www.youtube.com/shorts/isqVrDt0-uE",
    channel: "Tyler Path",
    title: "The BEST Way to do Dumbbell Hammer Curls",
  },
  "preacher-curl": {
    url: "https://www.youtube.com/shorts/7ixqAPO6JvU",
    channel: "Andrew Kwong",
    title: "FIX Your Preacher Curls (DO THIS!)",
  },
  "cable-curl": {
    url: "https://www.youtube.com/shorts/CrbTqNOlFgE",
    channel: "Andrew Kwong",
    title: "The PERFECT Cable Bicep Curl",
  },
  "concentration-curl": {
    url: "https://www.youtube.com/shorts/I_bKCYL2nL8",
    channel: "Andrew Kwong",
    title: "DO THIS on the Concentration Curl",
  },
  "incline-dumbbell-curl": {
    url: "https://www.youtube.com/shorts/uCUaRFlA9vE",
    channel: "Andrew Kwong",
    title: "How to Perform the PERFECT Incline Bicep Curl",
  },
  "tricep-pushdown": {
    url: "https://www.youtube.com/shorts/1FjkhpZsaxc",
    channel: "Andrew Kwong",
    title: "The Perfect Triceps Pushdown (DO THIS!)",
  },
  "overhead-tricep-extension": {
    url: "https://www.youtube.com/shorts/b_r_LW4HEcM",
    channel: "Andrew Kwong",
    title: "The PERFECT Overhead DB Tricep Extension",
  },
  "skull-crushers": {
    url: "https://www.youtube.com/shorts/D1y1-sXZDA0",
    channel: "Tyler Path",
    title: "HOW TO DO SKULLCRUSHERS",
  },
  "close-grip-bench-press": {
    url: "https://www.youtube.com/shorts/xXd7sddHGa0",
    channel: "Andrew Kwong",
    title: "How to Perform the Perfect Close-Grip Bench Press",
  },
  "tricep-dip": {
    url: "https://www.youtube.com/shorts/6IknX1l-XhM",
    channel: "Tyler Path",
    title: "Tricep Dips vs. Chest Dips",
  },
  plank: {
    url: "https://www.youtube.com/shorts/xe2MXatLTUw",
    channel: "Andrew Kwong",
    title: "The PERFECT Plank",
  },
  "cable-crunch": {
    url: "https://www.youtube.com/shorts/hph0qDyyk2I",
    channel: "Tyler Path",
    title: "How to ACTUALLY do CABLE ab crunches",
  },
  "hanging-leg-raise": {
    url: "https://www.youtube.com/shorts/2BWwYkD-z1k",
    channel: "Tyler Path",
    title: "How to ACTUALLY Do Hanging Leg Raises",
  },
  "russian-twist": {
    url: "https://www.youtube.com/shorts/iFQV6q4xRXM",
    channel: "Tyler Path",
    title:
      "How to Actually Train the Obliques on Russian Twists / Pocket Pickers",
  },
  "leg-raise": {
    url: "https://www.youtube.com/shorts/PpZxg66ftYc",
    channel: "Tyler Path",
    title: "How to do Leg Raises Correctly",
  },
  crunch: {
    url: "https://www.youtube.com/shorts/ZKw4t23ERuw",
    channel: "Andrew Kwong",
    title: "STOP Doing Ab Crunches Like THIS",
  },
  "battle-ropes": {
    url: "https://www.youtube.com/shorts/5TvLW4SSlLA",
    channel: "Tyler Path",
    title: "How to Burn Calories MORE EFFICIENTLY on Battle Ropes",
  },
};

export interface ChosenVideo {
  ref: YouTubeRef;
  source: "personal" | "exercise" | "curated";
  /** "Andrew Kwong (DeltaBolic) · The PERFECT Cable Kickback" */
  credit: string | null;
}

/** The video to show for an exercise, or null (→ "Search YouTube"). */
export function videoFor({
  personalUrl,
  exerciseUrl,
  demoKey,
}: {
  /** The user's own pick for this exercise (Phase 3, on their account). */
  personalUrl?: string | null;
  /** The link on the user's own custom exercise. */
  exerciseUrl?: string | null;
  demoKey?: string | null;
}): ChosenVideo | null {
  const personal = personalUrl ? parseYouTubeUrl(personalUrl) : null;
  if (personal) return { ref: personal, source: "personal", credit: null };

  const own = exerciseUrl ? parseYouTubeUrl(exerciseUrl) : null;
  if (own) return { ref: own, source: "exercise", credit: null };

  const curated = demoKey ? LIBRARY_VIDEOS[demoKey] : undefined;
  const ref = curated ? parseYouTubeUrl(curated.url) : null;
  if (curated && ref) {
    return {
      ref,
      source: "curated",
      credit: `${CHANNELS[curated.channel].label} · ${curated.title}`,
    };
  }
  return null;
}
