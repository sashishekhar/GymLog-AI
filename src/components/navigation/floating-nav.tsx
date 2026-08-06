"use client";

import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard,
  Dumbbell,
  TrendingUp,
  Sparkles,
  MoreHorizontal,
} from "lucide-react";

const tabs = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    href: "/dashboard",
  },
  { id: "workouts", label: "Workouts", icon: Dumbbell, href: "/workouts" },
  { id: "progress", label: "Progress", icon: TrendingUp, href: "/progress" },
  { id: "coaching", label: "Coaching", icon: Sparkles, href: "/coaching" },
  { id: "more", label: "More", icon: MoreHorizontal, href: "/exercises" },
];

export function FloatingNav() {
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname.startsWith(href);
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-3"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1rem)" }}
    >
      <nav className="glass-nav pointer-events-auto flex w-full max-w-lg items-center gap-0.5 rounded-full px-1.5 py-1.5 shadow-2xl sm:gap-1 sm:px-2 sm:py-2">
        {tabs.map((tab) => {
          const active = isActive(tab.href);
          const Icon = tab.icon;
          return (
            <motion.button
              key={tab.id}
              type="button"
              onClick={() => router.push(tab.href)}
              whileTap={{ scale: 0.92 }}
              transition={{ type: "spring", stiffness: 500, damping: 35 }}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-2 text-xs font-medium transition-colors sm:gap-1 sm:px-2 ${
                active ? "text-[#0a0c10]" : "text-[#475569] hover:text-white"
              }`}
            >
              <AnimatePresence initial={false}>
                {active && (
                  <motion.div
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-4xl bg-[#eeff00] shadow-[0_0_24px_rgba(238,255,0,0.45)]"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
              </AnimatePresence>
              <span className="relative z-10 flex items-center justify-center">
                <Icon className={`h-5 w-5 ${active ? "text-[#0a0c10]" : ""}`} />
              </span>
              <span
                className={`relative z-10 max-w-full truncate text-[9px] leading-none tracking-wider uppercase sm:text-[10px] ${
                  active ? "font-bold" : "font-medium"
                }`}
              >
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
}
