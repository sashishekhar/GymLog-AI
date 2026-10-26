"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Timer, X } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  clampRest,
  DEFAULT_REST_SECONDS,
  formatClock,
  remainingSeconds,
} from "@/lib/workout-logging";

const restKey = (exerciseId: string) => `gymlog:rest:${exerciseId}`;

/** Last rest length used for this exercise on this device (else 90 s). */
export function restSecondsFor(exerciseId: string): number {
  if (typeof window === "undefined") return DEFAULT_REST_SECONDS;
  const saved = Number(localStorage.getItem(restKey(exerciseId)));
  return Number.isFinite(saved) && saved > 0
    ? clampRest(saved)
    : DEFAULT_REST_SECONDS;
}

interface RunningTimer {
  exerciseId: string;
  exerciseName: string;
  endsAt: number;
  duration: number;
}

/**
 * Rest timer state. It starts the moment a set is logged and remembers how
 * long you rest for each exercise (adjusting with ±15 s updates that). The end
 * time is absolute and kept in sessionStorage, so a reload or the browser
 * pausing background timers can't make it drift.
 */
export function useRestTimer(sessionId: string) {
  const storageKey = `gymlog:rest-timer:${sessionId}`;
  const [timer, setTimer] = useState<RunningTimer | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem(storageKey);
    if (saved) {
      try {
        setTimer(JSON.parse(saved) as RunningTimer);
      } catch {
        sessionStorage.removeItem(storageKey);
      }
    }
  }, [storageKey]);

  const persist = useCallback(
    (next: RunningTimer | null) => {
      setTimer(next);
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next));
      else sessionStorage.removeItem(storageKey);
    },
    [storageKey],
  );

  /** Call from the "Log set" tap: also unlocks audio (needs a user gesture). */
  const start = useCallback(
    (exerciseId: string, exerciseName: string) => {
      try {
        const Ctx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (Ctx && !audioRef.current) audioRef.current = new Ctx();
        void audioRef.current?.resume();
      } catch {
        // No audio — vibration and the visual cue still work.
      }
      const duration = restSecondsFor(exerciseId);
      persist({
        exerciseId,
        exerciseName,
        duration,
        endsAt: Date.now() + duration * 1000,
      });
    },
    [persist],
  );

  const adjust = useCallback(
    (deltaSeconds: number) => {
      if (!timer) return;
      const duration = clampRest(timer.duration + deltaSeconds);
      localStorage.setItem(restKey(timer.exerciseId), String(duration));
      persist({
        ...timer,
        duration,
        endsAt: Math.max(
          Date.now(),
          timer.endsAt + (duration - timer.duration) * 1000,
        ),
      });
    },
    [timer, persist],
  );

  const stop = useCallback(() => persist(null), [persist]);

  return { timer, start, adjust, stop, audioRef };
}

function beep(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    [0, 0.25, 0.5].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + offset + 0.2,
      );
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.2);
    });
  } catch {
    // ignore
  }
}

/**
 * The bar pinned to the bottom of the screen while resting: countdown,
 * ±15 s, skip. When time is up it vibrates and beeps, then shows "Rest over"
 * for a few seconds.
 */
export function RestTimerBar({
  timer,
  onAdjust,
  onStop,
  audio,
}: {
  timer: RunningTimer | null;
  onAdjust: (deltaSeconds: number) => void;
  onStop: () => void;
  audio: AudioContext | null;
}) {
  const [now, setNow] = useState(() => Date.now());
  const alerted = useRef<number | null>(null);

  useEffect(() => {
    if (!timer) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [timer]);

  const left = timer ? remainingSeconds(timer.endsAt, now) : 0;
  const done = Boolean(timer) && left === 0;

  useEffect(() => {
    if (!timer || !done || alerted.current === timer.endsAt) return;
    alerted.current = timer.endsAt;
    navigator.vibrate?.([250, 120, 250, 120, 400]);
    beep(audio);
    // Clear the "Rest over" banner after a while unless they log again.
    const hide = setTimeout(onStop, 8000);
    return () => clearTimeout(hide);
  }, [done, timer, audio, onStop]);

  if (!timer) return null;

  // Time left as a share of the rest, for the bar along the bottom edge.
  const remaining = timer.duration > 0 ? left / timer.duration : 0;
  const chip =
    "cursor-pointer rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white tabular-nums transition hover:bg-white/10 active:scale-95";

  return (
    <div
      role="timer"
      aria-live="polite"
      className="fixed inset-x-0 bottom-0 z-40 sm:bottom-24"
      style={{
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.75rem)",
      }}
    >
      {/* The page's own container (max-w-6xl + px-4/6/8), so the slab's edges
          line up exactly with the cards above it. */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div
          className={cn(
            "relative overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl",
            done
              ? "border-[#eeff00] bg-[#eeff00] text-[#0a0c10]"
              : "border-white/10 bg-[#131921]/95 text-white",
          )}
        >
          <div className="flex items-center gap-3 px-4 py-2.5">
            {done ? (
              <BellRing className="h-5 w-5 shrink-0" aria-hidden />
            ) : (
              <Timer className="h-5 w-5 shrink-0 text-[#eeff00]" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-heading text-xl leading-tight font-bold tabular-nums">
                {done ? "Rest over" : formatClock(left)}
              </p>
              <p
                className={cn(
                  "truncate text-xs",
                  done ? "text-[#0a0c10]/70" : "text-[#94a3b8]",
                )}
              >
                {done
                  ? "Time for your next set"
                  : `Resting · ${timer.exerciseName}`}
              </p>
            </div>
            {!done && (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  className={chip}
                  onClick={() => onAdjust(-15)}
                  aria-label="15 seconds less"
                >
                  −15s
                </button>
                <button
                  type="button"
                  className={chip}
                  onClick={() => onAdjust(15)}
                  aria-label="15 seconds more"
                >
                  +15s
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onStop}
              aria-label={done ? "Dismiss" : "Skip rest"}
              className={cn(
                "-mr-1.5 shrink-0 cursor-pointer rounded-lg p-1.5 transition",
                done
                  ? "hover:bg-black/10"
                  : "text-[#94a3b8] hover:bg-white/5 hover:text-white",
              )}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {/* Thin bar along the bottom that shrinks as the rest runs out
              (it used to be a full-height tint with a hard edge). */}
          {!done && (
            <div aria-hidden className="h-1 bg-white/5">
              <div
                className="h-full rounded-r-full bg-[#eeff00] transition-[width] duration-300 ease-linear"
                style={{
                  width: `${Math.max(0, Math.min(100, remaining * 100))}%`,
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
