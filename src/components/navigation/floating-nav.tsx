"use client";

import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  LayoutDashboard,
  Dumbbell,
  TrendingUp,
  Sparkles,
  MoreHorizontal,
} from "lucide-react";

const tabs = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" },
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
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center pb-5 pointer-events-none">
      <nav className="glass-nav pointer-events-auto flex items-center gap-1 rounded-full px-2 py-2 shadow-2xl">
        {tabs.map((tab) => {
          const active = isActive(tab.href);
          const Icon = tab.icon;
          return (
            <motion.button
              key={tab.id}
              onClick={() => router.push(tab.href)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.92 }}
              className={`relative flex flex-col items-center gap-0.5 rounded-full px-4 py-2 text-xs font-medium transition-colors ${
                active
                  ? "text-[#0a0c10]"
                  : "text-[#475569] hover:text-[#94a3b8]"
              }`}
            >
              {active && (
                <motion.div
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-full bg-[#eeff00]"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">
                <Icon className={`h-5 w-5 ${active ? "text-[#0a0c10]" : ""}`} />
              </span>
              <span className="relative z-10 text-[10px] uppercase tracking-wider">
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
}