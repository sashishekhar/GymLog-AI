import { cn } from "@/lib/utils";

interface EmptyStateProps {
  title?: string;
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

export function EmptyState({
  title,
  message,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-dashed border-white/10 p-6 text-center",
        className,
      )}
    >
      {title ? (
        <p className="font-heading text-base font-bold text-white">{title}</p>
      ) : null}
      <p className="mt-1 text-sm text-[#475569]">{message}</p>
      {action ? (
        <button
          type="button"
          onClick={action.onClick}
          className="glass-button-lime mt-4 inline-flex cursor-pointer items-center gap-2 px-4 py-2 text-sm"
        >
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
