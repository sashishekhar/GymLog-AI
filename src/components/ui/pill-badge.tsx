import { cn } from "@/lib/utils";

interface PillBadgeProps {
  children: React.ReactNode;
  variant?: "lime" | "purple" | "blue" | "default";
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
        "inline-flex items-center rounded-full px-3 py-1 text-[10px] font-bold tracking-wider uppercase",
        variant === "lime" &&
          "border border-[#eeff00]/30 bg-[#eeff00]/15 text-[#eeff00]",
        variant === "purple" &&
          "border border-[#3e25f5]/30 bg-[#3e25f5]/15 text-[#3e25f5]",
        variant === "blue" &&
          "border border-blue-500/30 bg-blue-500/15 text-blue-400",
        variant === "default" &&
          "border border-white/10 bg-[#0a0c10]/60 text-[#94a3b8]",
        className,
      )}
    >
      {children}
    </span>
  );
}
