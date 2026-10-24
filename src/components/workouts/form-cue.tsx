"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Pin, Plus } from "lucide-react";

import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

type Note = { cue: string | null; updatedAt: string | null };

const MAX_CUE = 280;

/**
 * The user's pinned form cue for an exercise ("drive through the heels").
 * Persists per user + exercise and shows up every time that exercise is in a
 * workout, so the reminder is there before the first set, not buried in an
 * old session's notes.
 */
export function FormCue({ exerciseId }: { exerciseId: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const { data, isPending } = useQuery<Note>({
    queryKey: queryKeys.exerciseNote(exerciseId),
    queryFn: () => api.get<Note>(`/api/exercises/${exerciseId}/note`),
    staleTime: Infinity,
  });

  const save = useMutation({
    mutationFn: (cue: string) =>
      api.put<Note>(`/api/exercises/${exerciseId}/note`, { cue }),
    onSuccess: (note) => {
      queryClient.setQueryData(queryKeys.exerciseNote(exerciseId), note);
      setEditing(false);
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not save the form cue.")),
  });

  if (isPending) return null;

  const startEditing = () => {
    setDraft(data?.cue ?? "");
    setEditing(true);
  };

  if (editing) {
    return (
      <form
        className="space-y-2 rounded-xl border border-[#eeff00]/30 bg-[#eeff00]/5 p-3"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(draft.trim());
        }}
      >
        <label
          htmlFor={`cue-${exerciseId}`}
          className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#eeff00] uppercase"
        >
          <Pin className="h-3.5 w-3.5" aria-hidden />
          Form cue
        </label>
        <textarea
          id={`cue-${exerciseId}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value.slice(0, MAX_CUE))}
          rows={2}
          autoFocus
          placeholder="e.g. Brace first, drive through the heels, bar over mid-foot"
          className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-3 py-2 text-sm text-white outline-none placeholder:text-[#475569] focus:border-[#eeff00]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[#94a3b8]">
            {draft.length}/{MAX_CUE} · leave empty to remove
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={save.isPending}
              aria-busy={save.isPending}
              className="cursor-pointer rounded-lg border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1.5 text-xs font-medium text-[#eeff00] transition hover:bg-[#eeff00]/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {save.isPending ? <LoadingDots /> : "Save cue"}
            </button>
          </div>
        </div>
      </form>
    );
  }

  if (!data?.cue) {
    return (
      <button
        type="button"
        onClick={startEditing}
        className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-[#94a3b8] transition hover:text-[#eeff00]"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden />
        Add a form cue
      </button>
    );
  }

  return (
    <div className="flex items-start gap-3 rounded-xl border-l-4 border-[#eeff00] bg-[#eeff00]/5 px-3 py-2.5">
      <Pin
        className="mt-0.5 h-4 w-4 shrink-0 text-[#eeff00]"
        aria-label="Pinned form cue"
      />
      <p className="min-w-0 flex-1 text-sm leading-relaxed break-words whitespace-pre-line text-white">
        {data.cue}
      </p>
      <button
        type="button"
        onClick={startEditing}
        aria-label="Edit form cue"
        className="-m-1 shrink-0 cursor-pointer rounded-lg p-1 text-[#94a3b8] transition hover:bg-white/5 hover:text-[#eeff00]"
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
