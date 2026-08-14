import Link from "next/link";
import {
  Dumbbell,
  Sparkles,
  TrendingUp,
  Brain,
  CalendarDays,
} from "lucide-react";

type AuthShellProps = {
  children: React.ReactNode;
  /** Short tagline shown under the wordmark on mobile (card-only) view. */
  mobileTagline?: string;
};

const highlights = [
  {
    icon: TrendingUp,
    text: "Track progress with AI-powered insights",
  },
  {
    icon: Brain,
    text: "Get coaching that remembers every session",
  },
  {
    icon: CalendarDays,
    text: "Build routines and train with a plan",
  },
];

function BrandLockup({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`group inline-flex items-center gap-2.5 ${className}`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eeff00] shadow-[0_0_20px_rgba(238,255,0,0.25)]">
        <Dumbbell className="h-5 w-5 text-[#0a0c10]" />
      </span>
      <span className="font-heading text-lg font-bold tracking-tight text-white">
        GymLog AI
      </span>
    </Link>
  );
}

/**
 * Shared frame for the sign-in / sign-up pages. Desktop gets a split layout
 * (gradient branding panel + glass auth card); mobile stacks a compact brand
 * header above a padded, centered card so it never bleeds to the screen edges.
 */
export function AuthShell({ children, mobileTagline }: AuthShellProps) {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#0a0c10]">
      {/* Ambient brand gradients — same palette as the landing hero. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(62,37,245,0.14),transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(238,255,0,0.08),transparent_50%)]" />

      <div className="relative grid min-h-dvh lg:grid-cols-2">
        {/* ── Branding panel (desktop) ── */}
        <aside className="relative hidden flex-col justify-between p-12 lg:flex xl:p-16">
          <BrandLockup />

          <div className="max-w-md">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#eeff00]/30 bg-[#eeff00]/10 px-4 py-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#eeff00]" />
              <span className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                AI-powered fitness tracking
              </span>
            </span>

            <h1 className="font-heading mt-6 text-4xl leading-tight font-bold tracking-tight text-white xl:text-5xl">
              Your <span className="text-gradient-lime">AI-powered</span>{" "}
              fitness coach
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#94a3b8]">
              Log it, and GymLog AI turns your history into coaching that
              actually helps you improve — not just numbers on a screen.
            </p>

            <ul className="mt-8 space-y-4">
              {highlights.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                    <Icon className="h-5 w-5 text-[#eeff00]" />
                  </span>
                  <span className="text-sm text-[#94a3b8]">{text}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-[#475569]">
            Secure authentication powered by Clerk. Your data stays private to
            your account.
          </p>
        </aside>

        {/* ── Auth card ── */}
        <section className="flex min-h-dvh items-center justify-center p-4 py-10 sm:p-8">
          <div className="flex w-full max-w-[440px] flex-col items-center">
            {/* Mobile-only brand header */}
            <div className="mb-8 flex flex-col items-center text-center lg:hidden">
              <BrandLockup />
              {mobileTagline ? (
                <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#94a3b8]">
                  {mobileTagline}
                </p>
              ) : null}
            </div>

            {children}
          </div>
        </section>
      </div>
    </main>
  );
}
