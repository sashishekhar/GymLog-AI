"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  as?: "div" | "section";
}

export function GlassCard({
  children,
  className,
  hover = true,
  as: Tag = "div",
}: GlassCardProps) {
  const classes = cn(
    "bg-[#131921]/65 backdrop-blur-xl border border-white/12 rounded-3xl shadow-2xl",
    hover && "transition-all duration-200 hover:bg-[#1a1f2b]/70 hover:shadow-[0_12px_40px_0_rgba(0,0,0,0.5)] hover:-translate-y-0.5",
    className,
  );

  if (hover) {
    return (
      <motion.div
        whileHover={{ scale: 1.01, y: -2 }}
        whileTap={{ scale: 0.99 }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
        className={classes}
      >
        {children}
      </motion.div>
    );
  }

  return <Tag className={classes}>{children}</Tag>;
}

export function GlassCardHeader({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3", className)}>
      {children}
    </div>
  );
}

export function GlassCardTitle({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h3
      className={cn(
        "text-xl font-bold text-white font-heading tracking-tight",
        className,
      )}
    >
      {children}
    </h3>
  );
}

export function GlassCardDescription({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("mt-1 text-sm text-[#94a3b8]", className)}>{children}</p>
  );
}