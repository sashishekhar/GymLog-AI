"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useReducedMotion } from "framer-motion";
import { Dialog } from "radix-ui";
import {
  Dumbbell,
  ExternalLink,
  Pause,
  Play,
  Search,
  Timer,
  WifiOff,
  X,
} from "lucide-react";

import { FormCue } from "@/components/workouts/form-cue";
import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import {
  demoFrameUrl,
  demoKeyFor,
  demoThumbUrl,
  hasDemoPhotos,
  LIBRARY_DEMO_KEYS,
} from "@/lib/exercise-demos";
import { LIBRARY_VIDEOS, videoFor } from "@/lib/exercise-videos";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { formatClock, remainingSeconds } from "@/lib/workout-logging";
import {
  parseYouTubeUrl,
  youtubeEmbedUrl,
  youtubeSearchUrl,
  youtubeThumbnailUrl,
  youtubeWatchUrl,
  type YouTubeRef,
} from "@/lib/youtube";

/** What the "How to" sheet needs. Places that only know a library name
 *  (programs) pass just that; full exercise rows unlock the rest. */
export interface ExerciseInfo {
  /** Present for real exercise rows: enables the form cue and video edits. */
  id?: string;
  name: string;
  demoKey?: string | null;
  videoUrl?: string | null;
  primaryMuscleGroup?: string | null;
  secondaryMuscles?: string[] | null;
  equipment?: string | null;
  /** false = the user's own exercise, so they can attach a video. */
  isPublic?: boolean;
}

interface OpenOptions {
  /** A running rest timer's end, shown as a countdown in the sheet. */
  restEndsAt?: number | null;
}

const ExerciseInfoContext = createContext<
  ((exercise: ExerciseInfo, options?: OpenOptions) => void) | null
>(null);

/** Open the "How to" sheet for an exercise, from anywhere in the app. */
export function useExerciseInfo() {
  const open = useContext(ExerciseInfoContext);
  if (!open) throw new Error("useExerciseInfo needs <ExerciseInfoProvider>");
  return open;
}

/** One sheet for the whole app; screens just call useExerciseInfo(). */
export function ExerciseInfoProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // `open` is separate from the exercise: on close the exercise stays, so
  // the sheet slides down with its content instead of emptying first.
  const [state, setState] = useState<{
    exercise: ExerciseInfo;
    options: OpenOptions;
    open: boolean;
  } | null>(null);
  const open = useCallback(
    (exercise: ExerciseInfo, options: OpenOptions = {}) =>
      setState({ exercise, options, open: true }),
    [],
  );

  return (
    <ExerciseInfoContext.Provider value={open}>
      {children}
      <ExerciseInfoSheet
        open={state?.open ?? false}
        exercise={state?.exercise ?? null}
        restEndsAt={state?.options.restEndsAt ?? null}
        onClose={() =>
          setState((current) => (current ? { ...current, open: false } : null))
        }
        onExerciseChange={(exercise) =>
          setState((current) => (current ? { ...current, exercise } : current))
        }
      />
    </ExerciseInfoContext.Provider>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────────────

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** Small square photo for lists; a dumbbell when there's no demo. */
export function DemoThumb({
  exercise,
  className,
  videoBadge = false,
}: {
  exercise: { name: string; demoKey?: string | null; videoUrl?: string | null };
  className?: string;
  /** Mark exercises that have a video (big thumbnails only). */
  videoBadge?: boolean;
}) {
  const key = demoKeyFor(exercise);
  const [failed, setFailed] = useState(false);
  const hasVideo =
    videoBadge && Boolean(exercise.videoUrl || (key && LIBRARY_VIDEOS[key]));
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/5 text-[#475569]",
        className,
      )}
    >
      {hasDemoPhotos(key) && !failed ? (
        <Image
          src={demoThumbUrl(key)}
          alt=""
          fill
          sizes="80px"
          unoptimized
          loading="lazy"
          onError={() => setFailed(true)}
          className="object-cover"
        />
      ) : (
        <Dumbbell className="h-4 w-4" />
      )}
      {hasVideo ? (
        <span className="absolute right-1 bottom-1 flex size-4 items-center justify-center rounded-full bg-[#eeff00] text-[#0a0c10] shadow">
          <Play className="ml-px h-2.5 w-2.5 fill-current" />
        </span>
      ) : null}
    </span>
  );
}

/**
 * Start and end photos. They alternate (a slow two-frame animation) unless
 * the user prefers reduced motion — then they sit side by side. Tap pauses.
 */
function DemoFrames({ demoKey, name }: { demoKey: string; name: string }) {
  const reduceMotion = useReducedMotion();
  const [frame, setFrame] = useState<0 | 1>(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (reduceMotion || paused || failed) return;
    const timer = setInterval(() => setFrame((f) => (f === 0 ? 1 : 0)), 1200);
    return () => clearInterval(timer);
  }, [reduceMotion, paused, failed]);

  if (failed) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-[#94a3b8]">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
        Photos need a connection the first time. They&apos;ll work offline after
        that.
      </p>
    );
  }

  const photo = (index: 0 | 1, className?: string) => (
    <Image
      key={index}
      src={demoFrameUrl(demoKey, index)}
      alt={`${name}, ${index === 0 ? "start" : "end"} position`}
      fill
      sizes="(max-width: 640px) 100vw, 512px"
      unoptimized
      onError={() => setFailed(true)}
      className={cn("object-contain", className)}
    />
  );

  if (reduceMotion) {
    return (
      <div className="grid grid-cols-2 gap-2">
        {([0, 1] as const).map((index) => (
          <figure key={index}>
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#0a0c10]">
              {photo(index)}
            </div>
            <figcaption className="mt-1 text-center text-xs text-[#94a3b8]">
              {index === 0 ? "Start" : "End"}
            </figcaption>
          </figure>
        ))}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setPaused((p) => !p)}
      aria-label={paused ? "Play the photos" : "Pause the photos"}
      className="relative block aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-xl bg-[#0a0c10]"
    >
      {/* Both stay mounted and cross-fade, so there's no flash between. */}
      {([0, 1] as const).map((index) =>
        photo(
          index,
          cn(
            "transition-opacity duration-300",
            frame === index ? "opacity-100" : "opacity-0",
          ),
        ),
      )}
      <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">
        {frame === 0 ? "Start" : "End"}
      </span>
      <span className="absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-full bg-black/60 text-white">
        {paused ? (
          <Play className="h-3.5 w-3.5 fill-current" aria-hidden />
        ) : (
          <Pause className="h-3.5 w-3.5 fill-current" aria-hidden />
        )}
      </span>
    </button>
  );
}

/**
 * The video, but only a thumbnail until tapped: no player, cookies or data
 * until the user asks. Unmounting (closing the sheet) stops playback.
 */
export function VideoFacade({
  video,
  title,
}: {
  video: YouTubeRef;
  title: string;
}) {
  const online = useOnline();
  const [playing, setPlaying] = useState(false);
  // A Short is 9:16: give it a definite width (at most 60% of the screen's
  // height in 9:16 terms) so a block-level button can't stretch it to the
  // full sheet width and a 600px-tall frame.
  const frame = video.vertical
    ? "mx-auto aspect-[9/16] w-[min(100%,calc(min(60dvh,32rem)*0.5625))]"
    : "aspect-video w-full";

  if (!online && !playing) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-sm text-[#94a3b8]">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
        The video needs a connection. The photos and steps work offline.
      </p>
    );
  }

  return playing ? (
    <iframe
      src={`${youtubeEmbedUrl(video)}&autoplay=1`}
      title={`${title}: form video`}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      // YouTube refuses to play embeds that send no referrer.
      referrerPolicy="strict-origin-when-cross-origin"
      className={cn("block rounded-xl border-0 bg-black", frame)}
    />
  ) : (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      aria-label={`Play the ${title} form video`}
      className={cn(
        "group relative block cursor-pointer overflow-hidden rounded-xl bg-black",
        frame,
      )}
    >
      <Image
        src={youtubeThumbnailUrl(video.id)}
        alt=""
        fill
        sizes="(max-width: 640px) 100vw, 512px"
        unoptimized
        className="object-cover opacity-80 transition group-hover:opacity-100"
      />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-[#eeff00] text-[#0a0c10] shadow-2xl transition group-active:scale-95">
          <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden />
        </span>
      </span>
    </button>
  );
}

function RestChip({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const left = remainingSeconds(endsAt, now);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums",
        left > 0
          ? "bg-[#eeff00]/15 text-[#eeff00]"
          : "bg-[#eeff00] text-[#0a0c10]",
      )}
    >
      <Timer className="h-3.5 w-3.5" aria-hidden />
      {left > 0 ? `Rest ${formatClock(left)}` : "Rest over"}
    </span>
  );
}

/**
 * Paste / change / remove a YouTube link. Used for the link on the user's
 * own custom exercise and for their personal pick on any exercise.
 */
function VideoLinkEditor({
  current,
  save,
  labels,
}: {
  current: string | null;
  /** Saves and returns the stored link (canonical form, or null). */
  save: (videoUrl: string | null) => Promise<string | null>;
  labels: { add: string; change: string; remove: string };
}) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(current ?? "");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (videoUrl) => {
      setEditing(false);
      toast.success(videoUrl ? "Video saved." : "Video removed.");
    },
    onError: (err) =>
      setError(getApiErrorMessage(err, "Could not save the link.")),
  });

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          onClick={() => {
            setValue(current ?? "");
            setError(null);
            setEditing(true);
          }}
          className="cursor-pointer text-sm font-semibold text-[#eeff00] hover:underline"
        >
          {current ? labels.change : labels.add}
        </button>
        {current ? (
          <button
            type="button"
            onClick={() => mutation.mutate(null)}
            disabled={mutation.isPending}
            className="cursor-pointer text-sm text-[#94a3b8] transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? <LoadingDots /> : labels.remove}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = value.trim();
        if (trimmed && !parseYouTubeUrl(trimmed)) {
          setError("Paste a YouTube link (youtube.com or youtu.be)");
          return;
        }
        setError(null);
        mutation.mutate(trimmed || null);
      }}
    >
      <label className="block text-xs font-semibold tracking-wider text-[#94a3b8] uppercase">
        YouTube link
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="https://youtu.be/…"
          inputMode="url"
          autoComplete="off"
          autoFocus
          aria-invalid={Boolean(error)}
          className="mt-1 w-full rounded-xl border border-white/10 bg-[#0a0c10]/60 px-3 py-2.5 text-sm font-normal tracking-normal text-white normal-case outline-none placeholder:text-[#475569] focus:border-[#eeff00]"
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={mutation.isPending}
          aria-busy={mutation.isPending}
          className="glass-button-lime cursor-pointer px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          {mutation.isPending ? <LoadingDots /> : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

interface Note {
  cue: string | null;
  videoUrl: string | null;
  updatedAt: string | null;
}

// ── The sheet ───────────────────────────────────────────────────────────────

function ExerciseInfoSheet({
  open,
  exercise,
  restEndsAt,
  onClose,
  onExerciseChange,
}: {
  open: boolean;
  exercise: ExerciseInfo | null;
  restEndsAt: number | null;
  onClose: () => void;
  onExerciseChange: (exercise: ExerciseInfo) => void;
}) {
  const queryClient = useQueryClient();
  const demoKey = exercise ? demoKeyFor(exercise) : null;

  // Places that only know a library name (programs, shared links) still get
  // the user's cue and video: find that library exercise's id.
  // Queries run only while open; the last exercise lingers through the
  // slide-down without refetching anything.
  const isLibraryName = Boolean(
    open && exercise && !exercise.id && LIBRARY_DEMO_KEYS[exercise.name],
  );
  const { data: exercises } = useQuery<
    Array<{ id: string; name: string; isPublic: boolean }>
  >({
    queryKey: queryKeys.exercises,
    queryFn: () => api.get("/api/exercises"),
    enabled: isLibraryName,
  });
  const noteId =
    exercise?.id ??
    (isLibraryName
      ? exercises?.find((e) => e.isPublic && e.name === exercise!.name)?.id
      : undefined);

  // The same query FormCue uses, so a cue edit and a video edit share it.
  const { data: note } = useQuery<Note>({
    queryKey: queryKeys.exerciseNote(noteId ?? ""),
    queryFn: () => api.get<Note>(`/api/exercises/${noteId}/note`),
    enabled: open && Boolean(noteId),
  });

  // ~70 KB of text, loaded the first time a sheet opens (its own chunk).
  const { data: allSteps } = useQuery({
    queryKey: queryKeys.demoSteps,
    queryFn: () =>
      import("@/lib/exercise-demo-steps").then((m) => m.DEMO_STEPS),
    enabled: open,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const steps = demoKey ? (allSteps?.[demoKey] ?? []) : [];
  const chosen = exercise
    ? videoFor({
        personalUrl: note?.videoUrl,
        exerciseUrl: exercise.videoUrl,
        demoKey,
      })
    : null;
  // Your own exercise: the link is part of it (and travels with copies).
  // Anything else: your personal pick, on your account only.
  const ownExercise = Boolean(exercise?.id && exercise.isPublic === false);
  const hasRecommended = Boolean(demoKey && LIBRARY_VIDEOS[demoKey]);
  const muscles = [
    exercise?.primaryMuscleGroup,
    ...(exercise?.secondaryMuscles ?? []),
  ].filter(Boolean);

  return (
    <Dialog.Root
      open={open && exercise !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm data-[state=closed]:duration-200 data-[state=open]:duration-300" />
        <Dialog.Content
          // Bottom sheet on phones (thumb reach): slides up on open, down on
          // close, with the iOS sheet curve. Desktop: a centred dialog that
          // fades and rises a little instead. Radix waits for the exit
          // animation before unmounting; reduced motion makes both instant.
          className={cn(
            "fixed inset-x-0 bottom-0 z-[95] flex max-h-[90dvh] flex-col rounded-t-3xl border border-white/10 bg-[#131921] shadow-2xl will-change-transform outline-none",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=open]:duration-[380ms] data-[state=open]:ease-[cubic-bezier(0.32,0.72,0,1)]",
            "data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=closed]:duration-[260ms] data-[state=closed]:ease-[cubic-bezier(0.4,0,1,1)]",
            "sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[85dvh] sm:w-[calc(100vw-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl",
            "sm:data-[state=open]:slide-in-from-bottom-6 sm:data-[state=open]:fade-in-0 sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:slide-out-to-bottom-6 sm:data-[state=closed]:fade-out-0 sm:data-[state=closed]:zoom-out-95",
          )}
        >
          {exercise ? (
            <>
              {/* Grab handle: centred on the whole sheet, phones only. */}
              <span
                aria-hidden
                className="mx-auto mt-3 block h-1 w-10 shrink-0 rounded-full bg-white/15 sm:hidden"
              />
              <div className="flex shrink-0 items-start gap-3 border-b border-white/5 px-5 pt-3 pb-4 sm:pt-5">
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="font-heading text-xl font-bold tracking-tight break-words text-white">
                    {exercise.name}
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 text-sm text-[#94a3b8]">
                    {[muscles.join(", "), exercise.equipment]
                      .filter(Boolean)
                      .join(" · ") || "How to do it"}
                  </Dialog.Description>
                  {restEndsAt ? (
                    <div className="mt-2">
                      <RestChip endsAt={restEndsAt} />
                    </div>
                  ) : null}
                </div>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Close"
                    className="mt-1 shrink-0 cursor-pointer rounded-full p-2 text-[#94a3b8] transition hover:bg-white/5 hover:text-white sm:mt-0"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </Dialog.Close>
              </div>

              <div
                // min-h-0: a flex child won't shrink below its content
                // otherwise, and long steps would run off the screen.
                className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pt-4"
                style={{
                  paddingBottom:
                    "calc(env(safe-area-inset-bottom, 0px) + 1.25rem)",
                }}
              >
                {hasDemoPhotos(demoKey) ? (
                  <DemoFrames demoKey={demoKey} name={exercise.name} />
                ) : null}

                {noteId ? <FormCue exerciseId={noteId} /> : null}

                {steps.length > 0 ? (
                  <details className="group rounded-xl border border-white/10 bg-white/[0.03]">
                    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
                      Step by step
                      <span className="text-[#94a3b8] transition group-open:rotate-180">
                        ▾
                      </span>
                    </summary>
                    <ol className="list-decimal space-y-2 border-t border-white/10 py-3 pr-4 pl-9 text-sm leading-6 text-[#cbd5e1] marker:text-[#94a3b8]">
                      {steps.map((step, index) => (
                        <li key={index}>{step}</li>
                      ))}
                    </ol>
                  </details>
                ) : null}

                <section aria-label="Video" className="space-y-3">
                  {chosen ? (
                    <>
                      {/* Keyed: a different video gets a fresh facade. */}
                      <VideoFacade
                        key={chosen.ref.id}
                        video={chosen.ref}
                        title={exercise.name}
                      />
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-xs text-[#94a3b8]">
                        <span className="min-w-0">
                          {chosen.credit
                            ? `Video: ${chosen.credit}`
                            : "Your video"}
                        </span>
                        <a
                          href={youtubeWatchUrl(chosen.ref)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1.5 transition hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                          Open on YouTube
                        </a>
                      </div>
                    </>
                  ) : (
                    <a
                      href={youtubeSearchUrl(exercise.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white transition hover:bg-white/10"
                    >
                      <Search
                        className="h-4 w-4 shrink-0 text-[#94a3b8]"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        Search YouTube for “{exercise.name}” form videos
                      </span>
                      <ExternalLink
                        className="h-3.5 w-3.5 shrink-0 text-[#94a3b8]"
                        aria-hidden
                      />
                    </a>
                  )}
                  {ownExercise ? (
                    <VideoLinkEditor
                      key={exercise.id}
                      current={exercise.videoUrl ?? null}
                      labels={{
                        add: "Add a YouTube link",
                        change: "Change video link",
                        remove: "Remove link",
                      }}
                      save={async (videoUrl) => {
                        const saved = await api.patch<{
                          videoUrl: string | null;
                        }>(`/api/exercises/${exercise.id}`, { videoUrl });
                        onExerciseChange({
                          ...exercise,
                          videoUrl: saved.videoUrl,
                        });
                        // Lists that show this exercise read it from its row.
                        void queryClient.invalidateQueries({
                          queryKey: queryKeys.exercises,
                        });
                        void queryClient.invalidateQueries({
                          queryKey: queryKeys.templates,
                        });
                        void queryClient.invalidateQueries({
                          queryKey: queryKeys.sessions,
                        });
                        return saved.videoUrl;
                      }}
                    />
                  ) : noteId ? (
                    <VideoLinkEditor
                      key={noteId}
                      current={note?.videoUrl ?? null}
                      labels={{
                        add: hasRecommended
                          ? "Prefer another video? Use your own"
                          : "Add your own video",
                        change: "Change your video",
                        remove: hasRecommended
                          ? "Back to the recommended video"
                          : "Remove your video",
                      }}
                      save={async (videoUrl) => {
                        const saved = await api.put<Note>(
                          `/api/exercises/${noteId}/note`,
                          { videoUrl },
                        );
                        queryClient.setQueryData(
                          queryKeys.exerciseNote(noteId),
                          saved,
                        );
                        return saved.videoUrl;
                      }}
                    />
                  ) : null}
                </section>

                {hasDemoPhotos(demoKey) ? (
                  <p className="text-xs text-[#475569]">
                    Photos and steps: free-exercise-db (public domain).
                  </p>
                ) : null}
              </div>
            </>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
