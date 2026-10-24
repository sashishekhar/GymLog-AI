"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

type ToastType = "success" | "error" | "info";

type ToastAction = { label: string; onClick: () => void };

type ToastOptions = {
  action?: ToastAction;
  duration?: number;
};

type ToastItem = {
  id: number;
  type: ToastType;
  message: string;
  action?: ToastAction;
};

type ToastApi = {
  success: (message: string, options?: ToastOptions) => void;
  error: (message: string, options?: ToastOptions) => void;
  info: (message: string, options?: ToastOptions) => void;
};

const ToastContext = React.createContext<ToastApi | null>(null);

let nextId = 0;

const ICONS: Record<ToastType, React.ReactNode> = {
  success: <CheckCircle2 className="h-5 w-5 shrink-0 text-[#eeff00]" />,
  error: <XCircle className="h-5 w-5 shrink-0 text-red-400" />,
  info: <Info className="h-5 w-5 shrink-0 text-[#94a3b8]" />,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const dismiss = React.useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = React.useCallback(
    (type: ToastType, message: string, options?: ToastOptions) => {
      const id = ++nextId;
      const item: ToastItem = {
        id,
        type,
        message,
        action: options?.action,
      };
      setToasts((current) => [...current.slice(-4), item]);
      window.setTimeout(() => dismiss(id), options?.duration ?? 4000);
    },
    [dismiss],
  );

  const api = React.useMemo<ToastApi>(
    () => ({
      success: (message, options) => push("success", message, options),
      error: (message, options) => push("error", message, options),
      info: (message, options) => push("info", message, options),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {mounted
        ? createPortal(
            <div
              aria-live="polite"
              className="pointer-events-none fixed top-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
            >
              <AnimatePresence>
                {toasts.map((toast) => (
                  <motion.div
                    key={toast.id}
                    initial={{ opacity: 0, x: 24, scale: 0.97 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: 24, scale: 0.97 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-white/10 bg-[#131921]/95 p-4 shadow-2xl backdrop-blur-xl"
                  >
                    {ICONS[toast.type]}
                    <p className="min-w-0 flex-1 text-sm text-white">
                      {toast.message}
                    </p>
                    {toast.action ? (
                      <button
                        type="button"
                        onClick={() => {
                          toast.action?.onClick();
                          dismiss(toast.id);
                        }}
                        className="shrink-0 cursor-pointer rounded-lg bg-[#eeff00] px-3 py-1 text-xs font-bold text-[#0a0c10] transition hover:bg-[#eeff00]/90"
                      >
                        {toast.action.label}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => dismiss(toast.id)}
                      aria-label="Dismiss notification"
                      className="-my-0.5 shrink-0 cursor-pointer rounded-lg p-1 text-[#94a3b8] transition hover:bg-white/5 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
