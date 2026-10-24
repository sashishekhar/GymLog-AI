"use client";

import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";

import { LoadingDots } from "@/components/ui/loading-dots";

interface NameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  initialName: string;
  submitLabel: string;
  pending: boolean;
  /** Server-side error to show under the field (e.g. a duplicate name). */
  error?: string | null;
  onSubmit: (name: string) => void;
  maxLength?: number;
}

/** A one-field name prompt (clone/rename an exercise, save a regular meal),
 *  styled like ConfirmDialog. */
export function NameDialog({
  open,
  onOpenChange,
  title,
  description,
  initialName,
  submitLabel,
  pending,
  error,
  onSubmit,
  maxLength = 80,
}: NameDialogProps) {
  const [name, setName] = useState(initialName);

  // Re-seed the field each time the dialog opens for a different exercise.
  useEffect(() => {
    if (open) setName(initialName);
  }, [open, initialName]);

  const trimmed = name.trim();

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-[95] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#131921]/95 p-6 shadow-2xl backdrop-blur-xl">
          <Dialog.Title className="font-heading text-lg font-bold text-white">
            {title}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-[#94a3b8]">
            {description}
          </Dialog.Description>
          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (trimmed) onSubmit(trimmed);
            }}
          >
            <label className="block text-sm font-medium text-white">
              Name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={maxLength}
                autoFocus
                aria-invalid={Boolean(error)}
                className="mt-1 w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white outline-none focus:border-[#eeff00]"
              />
            </label>
            {error ? (
              <p role="alert" className="mt-2 text-sm text-red-400">
                {error}
              </p>
            ) : null}
            <div className="mt-6 flex justify-end gap-3">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={!trimmed || pending}
                aria-busy={pending}
                className="glass-button-lime cursor-pointer px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending ? <LoadingDots /> : submitLabel}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
