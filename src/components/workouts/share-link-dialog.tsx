"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog } from "radix-ui";
import { Check, Copy, Library, Share2 } from "lucide-react";

import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

interface Shareable {
  id: string;
  name: string;
  shareCode?: string | null;
}

type ProgramMatch = { slug: string; name: string } | null;

const KINDS = {
  template: {
    endpoint: (id: string) => `/api/templates/${id}/share`,
    queryKey: queryKeys.templates,
    path: "/share",
    text: (name: string) => `Here's my "${name}" workout on GymLog:`,
    blurb:
      "Anyone with the link can sign in and add their own copy. They get the exercises, sets, reps and notes in this template. Nothing else from your account is shared.",
  },
  routine: {
    endpoint: (id: string) => `/api/routines/${id}/share`,
    queryKey: queryKeys.routines,
    path: "/share/routine",
    text: (name: string) => `Here's my "${name}" training week on GymLog:`,
    blurb:
      "Anyone with the link can sign in and add their own copy of your week and every workout in it: exercises, sets, reps and notes. Nothing else from your account is shared.",
  },
} as const;

/**
 * Turn a template's or routine's share link on or off, and copy / send it.
 * The item comes from its list query, so the link state updates in place.
 */
export function ShareLinkDialog({
  kind,
  item,
  onOpenChange,
}: {
  kind: keyof typeof KINDS;
  item: Shareable | null;
  onOpenChange: (open: boolean) => void;
}) {
  const config = KINDS[kind];
  const queryClient = useQueryClient();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);
  useEffect(() => setCopied(false), [item?.id]);

  // A routine that is an unchanged built-in program is shared as that
  // program's page; say so before the user sends it.
  const { data: state } = useQuery({
    queryKey: queryKeys.shareState(kind, item?.id),
    queryFn: () =>
      api.get<{ shareCode: string | null; program: ProgramMatch }>(
        config.endpoint(item!.id),
      ),
    enabled: kind === "routine" && item !== null,
    // Re-check on every open: an edit since last time can change the answer.
    staleTime: 0,
  });
  const program = state?.program ?? null;

  const setCode = (id: string, shareCode: string | null) =>
    queryClient.setQueryData<Shareable[]>(config.queryKey, (old) =>
      old?.map((row) => (row.id === id ? { ...row, shareCode } : row)),
    );

  const enable = useMutation({
    mutationFn: (id: string) =>
      api.post<{ shareCode: string }>(config.endpoint(id)),
    onSuccess: ({ shareCode }, id) => setCode(id, shareCode),
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not create the link.")),
  });

  const disable = useMutation({
    mutationFn: (id: string) => api.del(config.endpoint(id)),
    onSuccess: (_result, id) => {
      setCode(id, null);
      toast.success("Link turned off.");
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Could not turn the link off.")),
  });

  const code = item?.shareCode ?? null;
  const url = code
    ? `${typeof window === "undefined" ? "" : window.location.origin}${config.path}/${code}`
    : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  const send = () =>
    navigator
      .share({ title: item?.name, text: config.text(item?.name ?? ""), url })
      .catch(() => {
        // Closing the share sheet rejects; nothing to do.
      });

  const secondary =
    "inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10";

  return (
    <Dialog.Root open={item !== null} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[95] max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/10 bg-[#131921]/95 p-6 shadow-2xl backdrop-blur-xl">
          <Dialog.Title className="font-heading text-lg font-bold break-words text-white">
            Share “{item?.name}”
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-[#94a3b8]">
            {config.blurb}
          </Dialog.Description>

          {program ? (
            <p className="mt-4 flex gap-2.5 rounded-xl border border-[#eeff00]/25 bg-[#eeff00]/5 px-3 py-2.5 text-sm text-[#cbd5e1]">
              <Library
                className="mt-0.5 h-4 w-4 shrink-0 text-[#eeff00]"
                aria-hidden
              />
              <span>
                This is the{" "}
                <Link
                  href={`/workouts/programs?program=${program.slug}`}
                  className="font-semibold text-white underline-offset-2 hover:underline"
                >
                  {program.name}
                </Link>{" "}
                program, unchanged, so the link opens it on the Programs page.
                Change the routine and it shares your version instead.
              </span>
            </p>
          ) : null}

          {code ? (
            <div className="mt-5 space-y-3">
              <input
                readOnly
                value={url}
                aria-label="Share link"
                onFocus={(event) => event.target.select()}
                className="w-full truncate rounded-xl border border-white/10 bg-[#0a0c10]/60 px-4 py-3 text-sm text-white outline-none focus:border-[#eeff00]"
              />
              <div className="flex gap-2">
                <button type="button" onClick={copy} className={secondary}>
                  {copied ? (
                    <Check className="h-4 w-4 text-[#eeff00]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "Copied" : "Copy link"}
                </button>
                {canShare ? (
                  <button type="button" onClick={send} className={secondary}>
                    <Share2 className="h-4 w-4" />
                    Send
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => item && disable.mutate(item.id)}
                disabled={disable.isPending}
                aria-busy={disable.isPending}
                className="w-full cursor-pointer rounded-xl py-2 text-sm text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {disable.isPending ? <LoadingDots /> : "Turn off link"}
              </button>
              <p className="text-center text-xs text-[#94a3b8]">
                Turning it off stops new imports. Copies people already added
                stay theirs.
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => item && enable.mutate(item.id)}
              disabled={enable.isPending}
              aria-busy={enable.isPending}
              className="glass-button-lime mt-5 inline-flex w-full cursor-pointer items-center justify-center px-4 py-3 text-sm disabled:cursor-not-allowed disabled:opacity-60"
            >
              {enable.isPending ? <LoadingDots /> : "Create share link"}
            </button>
          )}

          <Dialog.Close asChild>
            <button
              type="button"
              className="mt-3 w-full cursor-pointer py-2 text-sm text-[#94a3b8] transition hover:text-white"
            >
              Done
            </button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
