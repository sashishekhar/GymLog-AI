"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Lightbulb,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { LoadingDots } from "@/components/ui/loading-dots";
import { suggestionTypeSchema } from "@/lib/schemas";

type SuggestionType = (typeof suggestionTypeSchema.options)[number];

const TYPE_OPTIONS: {
  value: SuggestionType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: "FEEDBACK", label: "Feedback", icon: Lightbulb },
  { value: "COMPLAINT", label: "Complaint", icon: AlertTriangle },
  { value: "BUG", label: "Bug", icon: Bug },
  { value: "FEATURE", label: "Feature", icon: Sparkles },
];

const MIN_LENGTH = 3;
const MAX_LENGTH = 2000;

type Status = "idle" | "sending" | "done";

export function SuggestionBox() {
  const [open, setOpen] = React.useState(false);
  const [type, setType] = React.useState<SuggestionType>("FEEDBACK");
  const [message, setMessage] = React.useState("");
  const [status, setStatus] = React.useState<Status>("idle");
  const [error, setError] = React.useState<string | null>(null);

  const pathname = usePathname();
  const toast = useToast();

  const trimmedLength = message.trim().length;
  const tooShort = trimmedLength > 0 && trimmedLength < MIN_LENGTH;
  const tooLong = message.length > MAX_LENGTH;
  const canSend =
    status === "idle" && !tooShort && !tooLong && trimmedLength > 0;

  const close = React.useCallback(() => {
    setOpen(false);
  }, []);

  // Reset the draft shortly after the panel closes so a re-open is fresh,
  // but keep the success "done" state visible while it animates out.
  const resetDraft = React.useCallback(() => {
    setMessage("");
    setType("FEEDBACK");
    setStatus("idle");
    setError(null);
  }, []);

  const handleSend = async () => {
    if (!canSend) return;
    setStatus("sending");
    setError(null);
    try {
      const res = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, message: message.trim(), page: pathname }),
      });

      if (!res.ok) {
        let detail = "Something went wrong. Please try again.";
        try {
          const data = await res.json();
          if (data?.error) {
            detail =
              typeof data.error === "string"
                ? data.error
                : "Please check your message and try again.";
          }
        } catch {
          // non-JSON error body — keep the generic message
        }
        throw new Error(detail);
      }

      setStatus("done");
      toast.success("Thanks! We'll take a look.");
      // Acknowledge briefly, then close and clear the draft.
      window.setTimeout(() => {
        close();
        window.setTimeout(resetDraft, 300);
      }, 1500);
    } catch (err) {
      setStatus("idle");
      const detail = err instanceof Error ? err.message : "Please try again.";
      setError(detail);
      toast.error(detail);
    }
  };

  return (
    <>
      {/* Floating action button — bottom-right, clear of the centered nav. */}
      <motion.button
        type="button"
        onClick={() => {
          if (!open) resetDraft();
          setOpen((o) => !o);
        }}
        aria-label={open ? "Close feedback box" : "Open feedback box"}
        aria-expanded={open}
        whileTap={{ scale: 0.9 }}
        transition={{ type: "spring", stiffness: 500, damping: 35 }}
        className="fixed right-4 bottom-4 z-[60] flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border border-[#eeff00]/40 bg-[#131921]/90 text-[#eeff00] shadow-[0_8px_30px_rgba(0,0,0,0.5)] backdrop-blur-xl transition outline-none hover:border-[#eeff00]/70 hover:bg-[#1a1f2b]/90 focus-visible:ring-2 focus-visible:ring-[#eeff00]/60 sm:right-6 sm:bottom-6"
      >
        <AnimatePresence mode="wait" initial={false}>
          {open ? (
            <motion.span
              key="close"
              initial={{ opacity: 0, rotate: -90 }}
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: 90 }}
              transition={{ duration: 0.15 }}
            >
              <X className="h-6 w-6" />
            </motion.span>
          ) : (
            <motion.span
              key="open"
              initial={{ opacity: 0, rotate: 90 }}
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: -90 }}
              transition={{ duration: 0.15 }}
            >
              <MessageSquare className="h-6 w-6" />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      {/* Blurred backdrop — dims + blurs the app while the panel is open. */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="suggestion-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={close}
            aria-hidden
            className="fixed inset-0 z-[55] bg-black/30 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      {/* Chat panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed right-4 bottom-20 z-[60] w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-[#131921]/95 shadow-2xl backdrop-blur-xl sm:right-6 sm:bottom-24"
            role="dialog"
            aria-label="Share feedback"
          >
            <AnimatePresence mode="wait">
              {status === "done" ? (
                <motion.div
                  key="done"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center gap-3 px-6 py-10 text-center"
                >
                  <CheckCircle2 className="h-10 w-10 text-[#eeff00]" />
                  <p className="text-sm font-semibold text-white">Thank you!</p>
                  <p className="text-sm text-[#94a3b8]">
                    We&apos;ve received your message and will take a look.
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col gap-4 p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-white">
                        Share feedback
                      </h2>
                      <p className="text-xs text-[#94a3b8]">
                        Tell us what&apos;s on your mind.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={close}
                      aria-label="Close feedback box"
                      className="shrink-0 cursor-pointer rounded-lg p-1.5 text-[#94a3b8] transition hover:bg-white/5 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Type selector — icon pills */}
                  <div className="grid grid-cols-2 gap-2">
                    {TYPE_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      const selected = option.value === type;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={status === "sending"}
                          onClick={() => setType(option.value)}
                          className={cn(
                            "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition outline-none disabled:opacity-50",
                            selected
                              ? "border-[#eeff00]/60 bg-[#eeff00]/15 text-[#eeff00]"
                              : "border-white/10 bg-[#0a0c10]/50 text-[#94a3b8] hover:border-white/20 hover:text-white",
                          )}
                          aria-pressed={selected}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{option.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Message */}
                  <div className="flex flex-col gap-1">
                    <textarea
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      disabled={status === "sending"}
                      rows={4}
                      maxLength={MAX_LENGTH + 50}
                      placeholder="Type your message..."
                      className="w-full resize-none rounded-xl border border-white/10 bg-[#0a0c10]/50 px-4 py-3 text-sm text-white transition outline-none placeholder:text-[#5b6675] focus:border-[#eeff00]/60 disabled:opacity-50"
                    />
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={cn(
                          tooShort || tooLong
                            ? "text-red-400"
                            : "text-[#5b6675]",
                        )}
                      >
                        {tooShort
                          ? `At least ${MIN_LENGTH} characters.`
                          : tooLong
                            ? `Too long (max ${MAX_LENGTH}).`
                            : `${trimmedLength}/${MAX_LENGTH}`}
                      </span>
                    </div>
                  </div>

                  {error && (
                    <p className="text-xs text-red-400" role="alert">
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={!canSend}
                    aria-busy={status === "sending"}
                    className="flex items-center justify-center gap-2 rounded-xl bg-[#eeff00] px-4 py-3 text-sm font-bold text-[#0a0c10] transition hover:bg-[#eeff00]/90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {status === "sending" ? (
                      <>
                        <LoadingDots />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Send</span>
                      </>
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
