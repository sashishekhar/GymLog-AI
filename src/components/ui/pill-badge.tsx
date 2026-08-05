import { cn } from "@/lib/utils";

interface PillBadgeProps {
  children: React.ReactNode;
  variant?: "lime" | "purple" | "default";
  className?: string;
}

export function PillBadge({
  children,
  variant = "default",
  className,
}: PillBadgeProps) {
  return (
    <span
      className={cn(
        "inline-block rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider",
        variant === "lime" &&
          "bg-[#eeff00]/15 text-[#eeff00] border border-[#eeff00]/30",
        variant === "purple" &&
          "bg-[#3e25f5]/15 text-[#3e25f5] border border-[#3e25f5]/30",
        variant === "default" &&
          "bg-[#0a0c10]/60 text-[#94a3b8] border border-white/10",
        className,
      )}
    >
      {children}
    </span>
  );
}