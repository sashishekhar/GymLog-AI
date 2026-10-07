"use client";

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface GlassStatProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
  trend?: "up" | "down";
  /** Small caption under the value, e.g. "3.2 per week". */
  hint?: React.ReactNode;
  hover?: boolean;
}

export function GlassStat({
  label,
  value,
  icon: Icon,
  className,
  trend,
  hint,
  hover = true,
}: GlassStatProps) {
  const classes = cn(
    "bg-[#131921]/65 backdrop-blur-xl border border-white/12 rounded-3xl shadow-2xl p-5",
    className,
  );

  const content = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-[0.05em] text-[#94a3b8] uppercase">
          {label}
        </p>
        <div className="font-heading mt-2 text-2xl font-bold tracking-tight text-white">
          {value}
        </div>
        {trend && (
          <p
            className={cn(
              "mt-1 text-xs font-semibold tracking-[0.05em] uppercase",
              trend === "up" ? "text-[#eeff00]" : "text-red-400",
            )}
          >
            {trend === "up" ? "▲ Trending up" : "▼ Trending down"}
          </p>
        )}
        {hint && <p className="mt-1 text-xs text-[#94a3b8]">{hint}</p>}
      </div>
      {Icon && (
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10">
          <Icon className="h-5 w-5 text-[#eeff00]" />
        </div>
      )}
    </div>
  );

  if (!hover) {
    return <div className={classes}>{content}</div>;
  }

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      className={classes}
    >
      {content}
    </motion.div>
  );
}
