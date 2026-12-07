"use client";

import { createContext, useContext, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard,
  Dumbbell,
  TrendingUp,
  BarChart3,
  Sparkles,
  MoreHorizontal,
  Menu,
  Settings,
  X,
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
  { id: "analytics", label: "Analytics", icon: BarChart3, href: "/analytics" },
  { id: "coaching", label: "Coaching", icon: Sparkles, href: "/coaching" },
  { id: "more", label: "More", icon: MoreHorizontal, href: "/exercises" },
  { id: "settings", label: "Settings", icon: Settings, href: "/settings" },
];

/**
 * The phone menu's open state, shared so a page with its own top bar (the
 * active workout) can put the menu button inside that bar instead of having
 * the floating one sit on top of it.
 */
const MobileNavContext = createContext<{
  open: boolean;
  setOpen: (open: boolean) => void;
} | null>(null);

export function MobileNavProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <MobileNavContext.Provider value={{ open, setOpen }}>
      {children}
    </MobileNavContext.Provider>
  );
}

export function useMobileNav() {
  const context = useContext(MobileNavContext);
  if (!context) throw new Error("useMobileNav needs <MobileNavProvider>");
  return context;
}

/** Pages that render their own menu button (see useMobileNav). */
const PAGES_WITH_OWN_MENU_BUTTON = ["/workouts/active"];

export function MobileNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { open, setOpen } = useMobileNav();
  const ownButton = PAGES_WITH_OWN_MENU_BUTTON.includes(pathname);

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname.startsWith(href);
  };

  const navigate = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <div className="fixed top-4 right-0 z-50 sm:hidden">
      {/* Backdrop */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      {/* Hamburger button (pages with their own top bar render it there) */}
      {ownButton ? null : (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
          className="glass-nav absolute top-3 right-3 z-50 flex size-11 cursor-pointer items-center justify-center rounded-full text-white shadow-2xl transition hover:bg-white/10"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      )}

      {/* Dropdown menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className="glass-nav absolute top-15 right-3 w-52 overflow-hidden rounded-2xl p-2 shadow-2xl"
          >
            {tabs.map((tab) => {
              const active = isActive(tab.href);
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigate(tab.href)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-[#eeff00] text-[#0a0c10]"
                      : "text-[#94a3b8] hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
