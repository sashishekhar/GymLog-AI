"use client";

import Link from "next/link";
import {
  motion,
  AnimatePresence,
  useScroll,
  useTransform,
} from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import {
  DEMO_NOTICE,
  StartDemoButton,
} from "@/components/demo/start-demo-button";
import {
  Dumbbell,
  BarChart3,
  Sparkles,
  CalendarDays,
  TrendingUp,
  ArrowRight,
  Check,
  ClipboardList,
  Activity,
  LineChart,
  Bot,
  Menu,
  X,
  Quote,
  Zap,
  Trophy,
  Timer,
  Target,
  ChevronDown,
  Users,
  Shield,
  Smartphone,
  Flame,
  Apple,
  Gauge,
  Heart,
  Weight,
  Sun,
  WifiOff,
  Shuffle,
  PlayCircle,
  Share2,
  Clock,
  ListChecks,
  Library,
} from "lucide-react";
import type { LandingFacts } from "@/lib/landing-facts";

/* ──────────────────────────────────────────────────────────────────────────
   Data
   ────────────────────────────────────────────────────────────────────────── */

// Program and exercise counts arrive as props (see getLandingFacts), so the
// page can't drift out of date when programs or exercises are added.
const AI_TOOL_COUNT = 7;

const featureList = (programCount: number) => [
  {
    icon: Dumbbell,
    title: "Logging in seconds",
    description:
      "Every set is pre-filled from last time. Big steppers that know your plates, one-tap effort ratings and a rest timer that starts itself — so logging never slows your workout down.",
    accent: "lime" as const,
  },
  {
    icon: Apple,
    title: "Nutrition you can trust",
    description:
      "Describe a meal in plain words. AI reads what you ate; the numbers come from a reviewed food table and USDA data, with every gram adjustable before you save. Daily calorie and macro targets come from your profile.",
    accent: "purple" as const,
  },
  {
    icon: CalendarDays,
    title: "Programs & routines",
    description: `Start from ${programCount} ready-made programs or build your own templates and weekly routine. Open the app and today's workout is waiting.`,
    accent: "lime" as const,
  },
  {
    icon: TrendingUp,
    title: "Smart weight suggestions",
    description:
      "Rate how hard a set felt and get the next set's weight — rounded to plates you can actually load. Plan by % of your max, schedule deload weeks and swap lifts around injuries.",
    accent: "purple" as const,
  },
  {
    icon: PlayCircle,
    title: "Know every exercise",
    description:
      "Start and end photos, step-by-step instructions and short form videos for the exercise library — one tap from your workout. Pin your own form cues.",
    accent: "lime" as const,
  },
  {
    icon: BarChart3,
    title: "Analytics & PRs",
    description:
      "Strength trends and estimated maxes, weekly volume, muscle balance, consistency, body composition and nutrition — each with plain-language takeaways.",
    accent: "purple" as const,
  },
];

/** The gym-floor details: what makes logging fast mid-workout. */
const gymFloor = [
  {
    icon: ClipboardList,
    title: "Pre-filled sets",
    description:
      "Weight and reps carry over from your last set or last session. A repeat is one tap.",
  },
  {
    icon: Weight,
    title: "Real plate maths",
    description:
      "Steps match what you can load: 2.5 kg a side on a barbell, one plate on a stack.",
  },
  {
    icon: Timer,
    title: "Rest timer",
    description:
      "Starts when you log a set, vibrates and beeps when it's time, and remembers your rest for each exercise.",
  },
  {
    icon: Shuffle,
    title: "Any order",
    description:
      "Rack taken? Switch exercises anytime. Finished ones slide out of the way.",
  },
  {
    icon: Sun,
    title: "Screen stays on",
    description:
      "No unlocking your phone between sets while you're working out.",
  },
  {
    icon: WifiOff,
    title: "Works offline",
    description:
      "No signal in the basement gym? Keep logging — sets sync the moment you're back online.",
  },
];

const steps = [
  {
    icon: ClipboardList,
    title: "Pick your plan",
    description:
      "Choose a ready-made program or build your own templates, then set your weekly routine.",
  },
  {
    icon: Activity,
    title: "Train & log",
    description:
      "Today's workout is on your dashboard. Log each set in a tap, rest on the timer, check form anytime.",
  },
  {
    icon: LineChart,
    title: "Track progress",
    description:
      "Watch strength, volume, body measurements and nutrition move — with PRs called out.",
  },
  {
    icon: Bot,
    title: "Get AI insights",
    description:
      "Daily and weekly analysis, overload targets and plateau checks — grounded in your own numbers.",
  },
];

const coachingHighlights = [
  {
    icon: Zap,
    title: "Daily analysis",
    description:
      "Strengths, focus areas and recovery notes for each training day.",
  },
  {
    icon: Gauge,
    title: "Weekly analysis",
    description: "Consistency score, volume trend and intensity assessment.",
  },
  {
    icon: TrendingUp,
    title: "Progressive overload",
    description:
      "Next weight and rep targets for every exercise you train regularly.",
  },
  {
    icon: Target,
    title: "Plateau detection",
    description: "Spots stalled lifts early and suggests how to break through.",
  },
  {
    icon: Timer,
    title: "Deload advice",
    description: "Tells you when to back off, and how to run the deload week.",
  },
  {
    icon: Sparkles,
    title: "Next workout",
    description: "A suggested session built from your recent history.",
  },
  {
    icon: Trophy,
    title: "Monthly summary",
    description: "A full report on training, nutrition and body changes.",
  },
];

// Draft — the founder should edit this to their own words.
const founderNote = {
  quote:
    "I built GymLog because my tracker was slowing my workouts down. Every feature here started as something that annoyed me mid-session — re-typing the same weights, doing plate maths in my head, losing track of rest. I train with it five days a week on the Founder's Split, which you'll find in the program library.",
  name: "Founder, GymLog AI",
  role: "Trains 5 days a week",
};

const faqList = (programCount: number) => [
  {
    q: "Is GymLog AI free to use?",
    a: "Yes. Every feature — workouts, programs, nutrition, analytics and AI coaching — is free. No trial period, no card, no locked features. AI tools have fair-use limits so they stay fast for everyone.",
  },
  {
    q: "Can I try it without signing up?",
    a: "Yes. Start the live demo and you get a private, temporary workspace to click around in. No account needed; it's deleted automatically when the session ends.",
  },
  {
    q: "How accurate is the nutrition tracking?",
    a: "AI only reads your meal description — it doesn't invent the numbers. Calories and macros come from a reviewed food table (including many home-cooked dishes) and USDA data, and you can adjust every item's grams before saving. Anything it has to estimate is clearly marked.",
  },
  {
    q: "Do I have to do exercises in a fixed order?",
    a: "No. Gyms get busy, so you can switch to any exercise at any time. Finished exercises move aside and nothing is lost.",
  },
  {
    q: "Will my data stay private?",
    a: "Your training, nutrition and body data is tied to your account and never shown to other users. Sharing a workout or routine is always your choice, and the link shares only the plan — never your history or body stats. AI features send the numbers they need to Google's Gemini to write your advice.",
  },
  {
    q: "Does it work on my phone and offline?",
    a: "Yes. GymLog AI is built for phones and installs to your home screen like an app. Lose signal mid-workout and you can keep logging — your sets sync as soon as you're back online.",
  },
  {
    q: "How does the AI coaching work?",
    a: "It reads your own training and nutrition history and turns it into plain advice: how consistent you've been, which lifts are stalling, what to try next session and when a deload would help.",
  },
  {
    q: "Can beginners use it?",
    a: `Yes. Start with a beginner program, and library exercises come with photos, step-by-step instructions and form videos, so you know what a move looks like before you try it. ${programCount} programs cover full-gym, dumbbell-only, machine-only and no-equipment training.`,
  },
];

const navItems = [
  { id: "features", label: "Features" },
  { id: "programs", label: "Programs" },
  { id: "coaching", label: "AI coaching" },
  { id: "pricing", label: "Pricing" },
  { id: "faq", label: "FAQ" },
];

const statList = (facts: LandingFacts) => [
  { value: String(facts.programCount), label: "Ready-made programs" },
  { value: String(facts.exerciseCount), label: "Exercises in the library" },
  { value: String(AI_TOOL_COUNT), label: "AI coaching tools" },
  { value: "1 tap", label: "To log a repeat set" },
];

const planList = (facts: LandingFacts) => [
  {
    name: "Free",
    price: "$0",
    period: "everything included",
    description:
      "Every GymLog AI feature, free. No trial period, no card, no locked features.",
    features: [
      "Unlimited workouts, templates & weekly routines",
      `${facts.programCount} ready-made programs, plus share your own`,
      "Smart weight suggestions, deloads & injury swaps",
      "Nutrition logging with daily calorie & macro targets",
      `${facts.exerciseCount}-exercise library, most with photos & form videos`,
      `${AI_TOOL_COUNT} AI coaching tools`,
      "Strength, volume, body & nutrition analytics",
      "Installs on your phone, keeps logging through bad signal",
    ],
    cta: "Get started free",
    highlighted: true,
  },
];

/* ──────────────────────────────────────────────────────────────────────────
   Navbar
   ────────────────────────────────────────────────────────────────────────── */

function Navbar({ scrollTo }: { scrollTo: (id: string) => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <motion.nav
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? "border-b border-white/10 bg-[#0a0c10]/85 backdrop-blur-xl"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <button
          onClick={() => scrollTo("hero")}
          className="group flex items-center gap-2.5"
          aria-label="GymLog AI home"
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-[#eeff00] text-[#0a0c10] shadow-[0_0_20px_rgba(238,255,0,0.25)]">
            <Dumbbell className="h-4 w-4" />
          </span>
          <span className="font-heading text-lg font-bold tracking-tight text-white">
            GymLog<span className="text-[#eeff00]"> AI</span>
          </span>
        </button>

        {/* Desktop links */}
        <div className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => scrollTo(item.id)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-[#94a3b8] transition hover:bg-white/5 hover:text-white"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Desktop CTA */}
        <div className="hidden items-center gap-3 md:flex">
          <Link
            href="/sign-in"
            className="text-sm font-medium text-[#94a3b8] transition hover:text-white"
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className="rounded-xl bg-[#eeff00] px-4 py-2 text-sm font-bold text-[#0a0c10] shadow-[0_0_20px_rgba(238,255,0,0.15)] transition hover:shadow-[0_0_28px_rgba(238,255,0,0.3)]"
          >
            Get started
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="flex size-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white md:hidden"
          aria-label="Toggle menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden border-t border-white/10 bg-[#0a0c10]/95 backdrop-blur-xl md:hidden"
          >
            <div className="flex flex-col gap-1 px-4 py-4">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setMobileOpen(false);
                    scrollTo(item.id);
                  }}
                  className="rounded-lg px-3 py-3 text-left text-sm font-medium text-[#94a3b8] transition hover:bg-white/5 hover:text-white"
                >
                  {item.label}
                </button>
              ))}
              <div className="mt-2 flex flex-col gap-2">
                <Link
                  href="/sign-in"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-center text-sm font-semibold text-white"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-[#eeff00] px-4 py-3 text-center text-sm font-bold text-[#0a0c10]"
                >
                  Get started free
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.nav>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Hero
   ────────────────────────────────────────────────────────────────────────── */

function Hero({
  scrollTo,
  facts,
}: {
  scrollTo: (id: string) => void;
  facts: LandingFacts;
}) {
  const { scrollY } = useScroll();
  const y1 = useTransform(scrollY, [0, 600], [0, 80]);
  const y2 = useTransform(scrollY, [0, 600], [0, -60]);

  return (
    <section
      id="hero"
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden border-b border-white/10 pt-16"
    >
      {/* Animated background */}
      <div className="pointer-events-none absolute inset-0">
        <motion.div
          style={{ y: y1 }}
          className="absolute -top-32 left-1/2 h-[42rem] w-[42rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(62,37,245,0.18),transparent_60%)] blur-3xl"
        />
        <motion.div
          style={{ y: y2 }}
          className="absolute -right-32 -bottom-40 h-[36rem] w-[36rem] rounded-full bg-[radial-gradient(circle,rgba(238,255,0,0.10),transparent_60%)] blur-3xl"
        />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)] bg-[size:64px_64px]" />
      </div>

      <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-7 px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-20 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 rounded-full border border-[#eeff00]/30 bg-[#eeff00]/10 px-4 py-1.5"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#eeff00]" />
          <span className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
            AI-powered fitness tracking
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="font-heading max-w-4xl text-5xl leading-[1.05] font-bold tracking-tight text-white sm:text-6xl lg:text-7xl"
        >
          Your <span className="text-gradient-lime">AI-powered</span> coach that
          remembers <span className="text-gradient-lime">every rep</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="max-w-2xl text-base leading-relaxed text-[#94a3b8] sm:text-lg"
        >
          Log sets in seconds, follow a proven program, track nutrition you can
          trust and get coaching grounded in your own numbers — all in one app
          built for the gym floor.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex flex-wrap items-center justify-center gap-4"
        >
          <Link
            href="/sign-up"
            className="glass-button-lime inline-flex items-center gap-2 rounded-2xl px-8 py-4 text-sm font-bold"
          >
            Get started free
            <ArrowRight className="h-4 w-4" />
          </Link>
          <StartDemoButton />
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.35 }}
          className="max-w-md text-xs leading-relaxed text-[#94a3b8]"
        >
          {DEMO_NOTICE}{" "}
          <button
            onClick={() => scrollTo("how-it-works")}
            className="cursor-pointer font-semibold text-white underline-offset-4 hover:underline"
          >
            See how it works
          </button>
        </motion.p>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-[#94a3b8]"
        >
          {[
            "Free, everything included",
            "No credit card",
            "Demo without signing up",
          ].map((text) => (
            <span key={text} className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4 text-[#eeff00]" /> {text}
            </span>
          ))}
        </motion.div>

        {/* Product preview mockup */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="mt-10 w-full max-w-4xl"
        >
          <div className="glass-card overflow-hidden p-2">
            <div className="rounded-2xl border border-white/10 bg-[#0a0c10] p-6 text-left">
              {/* fake app header */}
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                    Today&apos;s workout
                  </p>
                  <p className="font-heading mt-1 text-xl font-bold text-white">
                    Upper A
                  </p>
                </div>
                <span className="flex items-center gap-1.5 rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1 text-xs font-medium text-[#eeff00]">
                  <Flame className="h-3.5 w-3.5" /> 12 day streak
                </span>
              </div>
              {/* fake exercise rows */}
              <div className="space-y-2.5">
                {[
                  { name: "Bench Press", sets: "4 × 5–8 @ RPE 8", done: true },
                  { name: "Barbell Row", sets: "4 × 6–8 @ RPE 8", done: true },
                  {
                    name: "Overhead Press",
                    sets: "3 × 6–10 @ RPE 8",
                    done: false,
                  },
                  { name: "Lat Pulldown", sets: "3 × 8–12", done: false },
                ].map((ex, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3"
                  >
                    <span className="flex items-center gap-3 text-sm font-medium text-white">
                      <span
                        className={`flex size-5 items-center justify-center rounded-md ${
                          ex.done
                            ? "bg-[#eeff00] text-[#0a0c10]"
                            : "border border-white/15 text-[#94a3b8]"
                        }`}
                      >
                        {ex.done && <Check className="h-3 w-3" />}
                      </span>
                      {ex.name}
                    </span>
                    <span className="text-xs text-[#94a3b8]">{ex.sets}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eeff00]/25 bg-[#eeff00]/5 px-4 py-3">
                <span className="text-sm text-white">
                  Next set:{" "}
                  <span className="font-semibold">60 kg × 8 @ RPE 8</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#eeff00]">
                  <Timer className="h-3.5 w-3.5" /> Rest 1:25
                </span>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                  <p className="text-xs text-[#94a3b8]">Calories</p>
                  <p className="font-heading mt-0.5 text-lg font-bold text-white">
                    1,840
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                  <p className="text-xs text-[#94a3b8]">Protein</p>
                  <p className="font-heading mt-0.5 text-lg font-bold text-white">
                    142g
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                  <p className="text-xs text-[#94a3b8]">Volume</p>
                  <p className="font-heading mt-0.5 text-lg font-bold text-white">
                    9.2k
                  </p>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Stats strip */}
      <div className="relative w-full border-t border-white/10 bg-[#0a0c10]/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px sm:grid-cols-4">
          {statList(facts).map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="px-4 py-6 text-center"
            >
              <p className="font-heading text-3xl font-bold text-white">
                {s.value}
              </p>
              <p className="mt-1 text-xs text-[#94a3b8]">{s.label}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Section heading helper
   ────────────────────────────────────────────────────────────────────────── */

function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="mx-auto max-w-2xl text-center"
    >
      <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
        {eyebrow}
      </p>
      <h2 className="font-heading mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
        {title}
      </h2>
      <p className="mt-4 text-base leading-relaxed text-[#94a3b8]">
        {subtitle}
      </p>
    </motion.div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Features
   ────────────────────────────────────────────────────────────────────────── */

function Features({ programCount }: { programCount: number }) {
  return (
    <section id="features" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Features"
          title="Everything you need to train smarter"
          subtitle="From your first logged set to a monthly progress report — training, nutrition and coaching in one place."
        />

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featureList(programCount).map((feature, i) => {
            const Icon = feature.icon;
            const isLime = feature.accent === "lime";
            return (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                whileHover={{ scale: 1.02, y: -4 }}
                className="glass-card-hover group relative cursor-default overflow-hidden p-6"
              >
                <div
                  className={`pointer-events-none absolute -top-10 -right-10 size-32 rounded-full opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100 ${
                    isLime ? "bg-[#eeff00]/10" : "bg-[#3e25f5]/10"
                  }`}
                />
                <div
                  className={`relative mb-4 flex size-11 items-center justify-center rounded-2xl ${
                    isLime
                      ? "bg-[#eeff00]/10 text-[#eeff00]"
                      : "bg-[#3e25f5]/10 text-[#3e25f5]"
                  }`}
                >
                  <Icon className="h-5.5 w-5.5" />
                </div>
                <h3 className="font-heading relative text-lg font-bold text-white">
                  {feature.title}
                </h3>
                <p className="relative mt-2 text-sm leading-relaxed text-[#94a3b8]">
                  {feature.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   How it works
   ────────────────────────────────────────────────────────────────────────── */

function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="border-b border-white/10 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="How it works"
          title="From first workout to steady progress"
          subtitle="Up and running in minutes: pick a program, start training, and let your history do the coaching."
        />

        <div className="relative mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
                whileHover={{ y: -4 }}
                className="relative text-center"
              >
                <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl border border-[#eeff00]/20 bg-[#eeff00]/10">
                  <span className="font-heading text-lg font-bold text-[#eeff00]">
                    {i + 1}
                  </span>
                </div>
                {i < steps.length - 1 && (
                  <div className="absolute top-7 -right-3 hidden h-px w-6 border-t border-dashed border-white/20 lg:block" />
                )}
                <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-[#3e25f5]/10">
                  <Icon className="h-6 w-6 text-[#3e25f5]" />
                </div>
                <h3 className="font-heading text-lg font-bold text-white">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#94a3b8]">
                  {step.description}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Flow visual */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.3 }}
          className="glass-card mt-14 overflow-hidden"
        >
          <div className="grid gap-0 sm:grid-cols-3">
            {[
              {
                label: "Pick a program",
                desc: "Mon: Push • Wed: Pull • Fri: Legs",
                icon: CalendarDays,
              },
              {
                label: "Train",
                desc: "Today's workout ready • A tap per set",
                icon: Activity,
              },
              {
                label: "Improve",
                desc: "Next-set targets • Daily & weekly analysis",
                icon: Bot,
              },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <div
                  key={i}
                  className={`p-6 ${
                    i < 2
                      ? "border-b border-white/10 sm:border-r sm:border-b-0"
                      : ""
                  }`}
                >
                  <Icon className="mb-3 h-6 w-6 text-[#eeff00]" />
                  <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                    STEP {i + 1}
                  </p>
                  <p className="font-heading mt-1 text-lg font-bold text-white">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm text-[#94a3b8]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Built for the gym floor
   ────────────────────────────────────────────────────────────────────────── */

function GymFloor() {
  return (
    <section id="gym-floor" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Built for the gym floor"
          title="Spend your time lifting, not typing"
          subtitle="The details that make logging fast between sets, when your hands are full and the gym is busy."
        />

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gymFloor.map((item, i) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.06 }}
                className="glass-card-hover flex items-start gap-4 p-5"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#eeff00]/10 text-[#eeff00]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#94a3b8]">
                    {item.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Programs
   ────────────────────────────────────────────────────────────────────────── */

function ProgramsShowcase({ facts }: { facts: LandingFacts }) {
  return (
    <section id="programs" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Programs"
          title={`${facts.programCount} ready-made programs`}
          subtitle="Full gym, dumbbells only, machines or no equipment at all. Filter by days, time per workout and level — and hide any program with an exercise you never do."
        />

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {facts.featuredPrograms.map((program, i) => (
            <motion.div
              key={program.slug}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.06 }}
              className="glass-card-hover flex flex-col p-5"
            >
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full border border-[#eeff00]/30 bg-[#eeff00]/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[#eeff00] uppercase">
                  {program.days} days / week
                </span>
                <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[#94a3b8] uppercase">
                  {program.level}
                </span>
              </div>
              <h3 className="font-heading mt-3 text-lg font-bold text-white">
                {program.name}
              </h3>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-[#94a3b8]">
                {program.summary}
              </p>
              <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#cbd5e1]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#94a3b8]" />≈{" "}
                  {program.minutes} min
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ListChecks className="h-3.5 w-3.5 text-[#94a3b8]" />
                  {program.exercises}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Dumbbell className="h-3.5 w-3.5 text-[#94a3b8]" />
                  {program.equipment}
                </span>
              </p>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 }}
          className="glass-card mt-6 grid gap-0 overflow-hidden sm:grid-cols-2"
        >
          {[
            {
              icon: Library,
              title: "Make it yours",
              desc: "Adding a program gives you ordinary templates — swap any exercise, set or day.",
            },
            {
              icon: Share2,
              title: "Share with friends",
              desc: "Send any workout or weekly routine as a link. They get their own copy.",
            },
          ].map((item, i) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={`flex items-start gap-4 p-6 ${
                  i === 0
                    ? "border-b border-white/10 sm:border-r sm:border-b-0"
                    : ""
                }`}
              >
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#eeff00]" />
                <div>
                  <p className="font-heading text-base font-bold text-white">
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-[#94a3b8]">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   AI Coaching showcase
   ────────────────────────────────────────────────────────────────────────── */

function CoachingShowcase({ scrollTo }: { scrollTo: (id: string) => void }) {
  return (
    <section id="coaching" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <SectionHeading
              eyebrow="AI coaching"
              title="A coach that studies your numbers"
              subtitle={`${AI_TOOL_COUNT} tools, each grounded in your own training and nutrition history — not generic advice.`}
            />
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/sign-up"
                className="glass-button-lime inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-bold"
              >
                Try AI coaching
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                onClick={() => scrollTo("features")}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Explore features
              </button>
            </div>
          </div>

          {/* AI output mock card */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="glass-card relative overflow-hidden p-6"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(62,37,245,0.12),transparent_55%)]" />
            <div className="relative">
              <div className="mb-4 flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-xl bg-[#3e25f5]/15 text-[#3e25f5]">
                  <Bot className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-heading text-sm font-bold text-white">
                    Weekly analysis
                  </p>
                  <p className="text-xs text-[#94a3b8]">
                    Generated from 5 sessions
                  </p>
                </div>
              </div>

              <div className="mb-4 rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-sm leading-relaxed text-white">
                  Strong week — consistency at{" "}
                  <span className="text-[#eeff00]">92%</span>. Volume is
                  trending up and intensity looks healthy. Keep the
                  push/pull/legs split; add 5 kg to bench next session.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center">
                  <p className="text-xs text-emerald-400">Consistency</p>
                  <p className="font-heading mt-0.5 text-lg font-bold text-white">
                    92%
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                  <p className="text-xs text-[#94a3b8]">Volume</p>
                  <p className="font-heading mt-0.5 text-lg font-bold text-white capitalize">
                    Up
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center">
                  <p className="text-xs text-[#94a3b8]">Plateaus</p>
                  <p className="font-heading mt-0.5 text-lg font-bold text-white">
                    0
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  "Progressive overload",
                  "Deload check",
                  "Next workout",
                  "Monthly report",
                ].map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1 text-xs text-[#eeff00]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* Highlight grid */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {coachingHighlights.map((c, i) => {
            const Icon = c.icon;
            return (
              <motion.div
                key={c.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.06 }}
                className="glass-card-hover flex items-start gap-4 p-5"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#3e25f5]/10 text-[#3e25f5]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-heading text-base font-bold text-white">
                    {c.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#94a3b8]">
                    {c.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Founder note
   ────────────────────────────────────────────────────────────────────────── */

function FounderNote() {
  return (
    <section className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Why GymLog"
          title="Built by a lifter, for the gym floor"
          subtitle="Not a feature checklist — a tool made to stay out of the way while you train."
        />

        <motion.figure
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
          className="glass-card relative mt-12 overflow-hidden p-7 sm:p-9"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(238,255,0,0.06),transparent_55%)]" />
          <div className="relative">
            <Quote className="mb-5 h-8 w-8 text-[#eeff00]/60" />
            <blockquote className="text-base leading-relaxed text-white/90 sm:text-lg">
              {founderNote.quote}
            </blockquote>
            <figcaption className="mt-6 flex items-center gap-3">
              <span className="font-heading flex size-10 items-center justify-center rounded-full bg-[#eeff00]/10 text-[#eeff00]">
                <Dumbbell className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  {founderNote.name}
                </p>
                <p className="text-xs text-[#94a3b8]">{founderNote.role}</p>
              </div>
            </figcaption>
          </div>
        </motion.figure>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Pricing
   ────────────────────────────────────────────────────────────────────────── */

function Pricing({ facts }: { facts: LandingFacts }) {
  return (
    <section id="pricing" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Pricing"
          title="Free — everything included"
          subtitle="One plan with every feature. Start training today and keep your progress."
        />

        <div className="mx-auto mt-14 grid max-w-xl gap-6">
          {planList(facts).map((plan, i) => (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className={`relative flex flex-col rounded-3xl border p-7 ${
                plan.highlighted
                  ? "border-[#eeff00]/40 bg-[#131921]/90 shadow-[0_0_40px_rgba(238,255,0,0.08)]"
                  : "border-white/10 bg-white/[0.03]"
              }`}
            >
              {plan.highlighted && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#eeff00] px-3 py-1 text-xs font-bold whitespace-nowrap text-[#0a0c10]">
                  EVERYTHING INCLUDED
                </span>
              )}
              <h3 className="font-heading text-lg font-bold text-white">
                {plan.name}
              </h3>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="font-heading text-3xl font-bold text-white">
                  {plan.price}
                </span>
                <span className="text-sm text-[#94a3b8]">{plan.period}</span>
              </div>
              <p className="mt-2 text-sm text-[#94a3b8]">{plan.description}</p>

              <ul className="mt-6 flex-1 space-y-3">
                {plan.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2.5 text-sm text-white/90"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#eeff00]" />
                    {f}
                  </li>
                ))}
              </ul>

              <Link
                href="/sign-up"
                className={`mt-7 inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold ${
                  plan.highlighted
                    ? "glass-button-lime rounded-2xl"
                    : "rounded-2xl border border-white/12 bg-white/5 text-white transition hover:bg-white/10"
                }`}
              >
                {plan.cta}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   FAQ (accordion)
   ────────────────────────────────────────────────────────────────────────── */

function Faq({ programCount }: { programCount: number }) {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="FAQ"
          title="Questions, answered"
          subtitle="Everything you might be wondering before you start training with GymLog AI."
        />

        <div className="mt-12 space-y-3">
          {faqList(programCount).map((item, i) => {
            const isOpen = open === i;
            return (
              <motion.div
                key={item.q}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.35, delay: i * 0.05 }}
                className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
              >
                <button
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  aria-expanded={isOpen}
                >
                  <span className="font-heading text-base font-semibold text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-[#94a3b8] transition-transform duration-300 ${
                      isOpen ? "rotate-180 text-[#eeff00]" : ""
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3 }}
                      className="overflow-hidden"
                    >
                      <p className="px-5 pb-5 text-sm leading-relaxed text-[#94a3b8]">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Final CTA
   ────────────────────────────────────────────────────────────────────────── */

function FinalCta() {
  return (
    <section className="py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#131921]/80 px-6 py-16 text-center backdrop-blur-xl sm:px-16 sm:py-20"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(238,255,0,0.08),transparent_55%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_80%,rgba(62,37,245,0.10),transparent_55%)]" />
          <div className="relative">
            <h2 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Ready to train with a coach that remembers?
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-[#94a3b8]">
              Join GymLog AI and start logging, tracking, and improving today.
              No credit card, no locked features.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/sign-up"
                className="glass-button-lime inline-flex items-center justify-center gap-2 rounded-2xl px-8 py-4 text-sm font-bold"
              >
                Get started free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <StartDemoButton />
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Footer
   ────────────────────────────────────────────────────────────────────────── */

function Footer({ scrollTo }: { scrollTo: (id: string) => void }) {
  type FooterLink = { label: string; id?: string; href?: string };

  const columns: { title: string; links: FooterLink[] }[] = [
    {
      title: "Product",
      links: [
        { label: "Features", id: "features" },
        { label: "Programs", id: "programs" },
        { label: "AI coaching", id: "coaching" },
        { label: "How it works", id: "how-it-works" },
        { label: "Pricing", id: "pricing" },
      ],
    },
    {
      title: "Track",
      links: [
        { label: "Workouts", href: "/workouts" },
        { label: "Program library", href: "/workouts/programs" },
        { label: "Nutrition", href: "/nutrition" },
        { label: "Routines", href: "/routines" },
        { label: "Progress", href: "/progress" },
        { label: "Exercises", href: "/exercises" },
      ],
    },
    {
      title: "Company",
      links: [
        { label: "FAQ", id: "faq" },
        { label: "Coaching", href: "/coaching" },
        { label: "Dashboard", href: "/dashboard" },
      ],
    },
  ];

  return (
    <footer className="border-t border-white/10 bg-[#0a0c10] py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-[#eeff00] text-[#0a0c10]">
                <Dumbbell className="h-4 w-4" />
              </span>
              <span className="font-heading text-lg font-bold tracking-tight text-white">
                GymLog<span className="text-[#eeff00]"> AI</span>
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#94a3b8]">
              Your AI-powered fitness companion. Track every rep, log every
              meal, and train with a coach that remembers everything.
            </p>
            <div className="mt-5 flex items-center gap-3">
              {[Shield, Smartphone, Users].map((Icon, i) => (
                <span
                  key={i}
                  className="flex size-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#94a3b8]"
                >
                  <Icon className="h-4 w-4" />
                </span>
              ))}
            </div>
          </div>

          {/* Link columns */}
          {columns.map((col) => (
            <div key={col.title}>
              <p className="font-heading text-sm font-bold text-white">
                {col.title}
              </p>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) =>
                  link.id ? (
                    <li key={link.label}>
                      <button
                        onClick={() => scrollTo(link.id!)}
                        className="text-sm text-[#94a3b8] transition hover:text-[#eeff00]"
                      >
                        {link.label}
                      </button>
                    </li>
                  ) : (
                    <li key={link.label}>
                      <Link
                        href={link.href!}
                        className="text-sm text-[#94a3b8] transition hover:text-[#eeff00]"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row">
          <p className="text-xs text-[#94a3b8]">
            &copy; {new Date().getFullYear()} GymLog AI. All rights reserved.
          </p>
          <div className="flex items-center gap-5 text-xs text-[#94a3b8]">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-[#eeff00]" /> Built for speed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 text-[#3e25f5]" /> Made for lifters
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Page
   ────────────────────────────────────────────────────────────────────────── */

export function LandingPage({ facts }: { facts: LandingFacts }) {
  const scrollTo = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-[#0a0c10]">
      <Navbar scrollTo={scrollTo} />
      <Hero scrollTo={scrollTo} facts={facts} />
      <Features programCount={facts.programCount} />
      <GymFloor />
      <ProgramsShowcase facts={facts} />
      <CoachingShowcase scrollTo={scrollTo} />
      <HowItWorks />
      <FounderNote />
      <Pricing facts={facts} />
      <Faq programCount={facts.programCount} />
      <FinalCta />
      <Footer scrollTo={scrollTo} />
    </div>
  );
}
