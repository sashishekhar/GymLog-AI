"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertDialog } from "radix-ui";
import { Download, FileSpreadsheet, Trash2, UserRound } from "lucide-react";
import { useState } from "react";

import { useIsDemo } from "@/components/demo/use-demo-status";
import { LoadingDots } from "@/components/ui/loading-dots";
import { useToast } from "@/components/ui/toast";
import { api, getApiErrorMessage } from "@/lib/api";
import { clearOutboxFor } from "@/lib/set-outbox";
import { cn } from "@/lib/utils";

export interface ExportFileInfo {
  key: string;
  label: string;
  description: string;
  group: string;
}

const CONFIRM_WORD = "DELETE";

export function AccountSettings({ files }: { files: ExportFileInfo[] }) {
  const isDemo = useIsDemo();
  const { user } = useUser();
  const groups = [...new Set(files.map((f) => f.group))];

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-3xl px-4 pt-8 sm:px-6 lg:px-8">
        <h1 className="font-heading pr-14 text-3xl font-bold tracking-tight text-white sm:pr-0 sm:text-4xl">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-[#94a3b8]">
          Your account and your data.
        </p>

        {/* ── Account ── */}
        <section className="glass-card mt-8 flex items-center gap-4 p-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#eeff00]/10 text-[#eeff00]">
            <UserRound className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-white">
              {isDemo ? "Demo athlete" : (user?.fullName ?? "Your account")}
            </p>
            <p className="truncate text-sm text-[#94a3b8]">
              {isDemo
                ? "A temporary demo workspace"
                : (user?.primaryEmailAddress?.emailAddress ?? " ")}
            </p>
          </div>
        </section>

        {/* ── Export ── */}
        <section className="mt-10">
          <h2 className="font-heading text-xl font-bold text-white">
            Download your data
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#94a3b8]">
            Each file is a CSV that opens in Excel, Numbers or Google Sheets.
            Times are in UTC.
          </p>

          <div className="mt-5 space-y-6">
            {groups.map((group) => (
              <div key={group}>
                <p className="mb-2 text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                  {group}
                </p>
                <ul className="glass-card divide-y divide-white/10 overflow-hidden p-0">
                  {files
                    .filter((f) => f.group === group)
                    .map((file) => (
                      <li
                        key={file.key}
                        className="flex items-center gap-3 px-4 py-3"
                      >
                        <FileSpreadsheet
                          className="h-5 w-5 shrink-0 text-[#94a3b8]"
                          aria-hidden
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-white">
                            {file.label}
                          </p>
                          <p className="text-xs text-[#94a3b8]">
                            {file.description}
                          </p>
                        </div>
                        <a
                          href={`/api/account/export/${file.key}`}
                          download
                          aria-label={`Download ${file.label} (CSV)`}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-white transition hover:border-[#eeff00]/40 hover:bg-white/10"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden />
                          CSV
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* ── Delete ── */}
        <section className="mt-10 rounded-3xl border border-red-500/25 bg-red-500/[0.04] p-5">
          <h2 className="font-heading text-xl font-bold text-white">
            Delete account
          </h2>
          {isDemo ? (
            <p className="mt-1 text-sm leading-relaxed text-[#94a3b8]">
              Demo workspaces are deleted automatically when the demo ends.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm leading-relaxed text-[#94a3b8]">
                Permanently deletes your workouts, templates, routines, meals,
                body stats and your login. This can&apos;t be undone — download
                anything you want to keep first.
              </p>
              <DeleteAccountButton />
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function DeleteAccountButton() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const { signOut } = useClerk();
  const { user } = useUser();
  const queryClient = useQueryClient();
  const toast = useToast();

  const remove = useMutation({
    mutationFn: () => api.del("/api/account", { confirm: CONFIRM_WORD }),
    onSuccess: async () => {
      if (user) clearOutboxFor(user.id);
      queryClient.clear();
      // The login no longer exists; signing out just clears this browser.
      await signOut().catch(() => undefined);
      window.location.assign("/");
    },
    onError: (error) =>
      toast.error(
        getApiErrorMessage(error, "Couldn't delete your account. Try again."),
      ),
  });

  const confirmed = typed.trim() === CONFIRM_WORD;

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (remove.isPending) return;
        setOpen(next);
        if (!next) setTyped("");
      }}
    >
      <AlertDialog.Trigger asChild>
        <button
          type="button"
          className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-400 transition hover:bg-red-500/20"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          Delete my account
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-[95] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#131921] p-6 shadow-2xl">
          <AlertDialog.Title className="font-heading text-lg font-bold text-white">
            Delete your account?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-6 text-[#94a3b8]">
            Everything goes — your training history, nutrition, body stats and
            login. Type{" "}
            <span className="font-semibold text-white">{CONFIRM_WORD}</span> to
            confirm.
          </AlertDialog.Description>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (confirmed && !remove.isPending) remove.mutate();
            }}
          >
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-label={`Type ${CONFIRM_WORD} to confirm`}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder={CONFIRM_WORD}
              className="mt-4 w-full rounded-xl border border-white/10 bg-[#0a0c10]/60 px-4 py-2.5 text-sm text-white outline-none placeholder:text-[#475569] focus:border-red-500/50"
            />
            <div className="mt-6 flex justify-end gap-3">
              <AlertDialog.Cancel asChild>
                <button
                  type="button"
                  disabled={remove.isPending}
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10 disabled:opacity-50"
                >
                  Cancel
                </button>
              </AlertDialog.Cancel>
              <button
                type="submit"
                disabled={!confirmed || remove.isPending}
                aria-busy={remove.isPending}
                className={cn(
                  "inline-flex min-w-32 cursor-pointer items-center justify-center rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 transition hover:bg-red-500/20",
                  "disabled:cursor-not-allowed disabled:opacity-40",
                )}
              >
                {remove.isPending ? <LoadingDots /> : "Delete forever"}
              </button>
            </div>
          </form>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
