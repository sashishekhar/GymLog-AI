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
  Brain,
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
  Star,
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
} from "lucide-react";

/* ──────────────────────────────────────────────────────────────────────────
   Data
   ────────────────────────────────────────────────────────────────────────── */

const features = [
  {
    icon: Dumbbell,
    title: "Workout tracking",
    description:
      "Log sets, reps, and weights with ease. Build reusable templates and start sessions in seconds — your entire training history in your pocket.",
    accent: "lime" as const,
  },
  {
    icon: Brain,
    title: "AI nutrition analysis",
    description:
      "Describe your meal in plain text and Gemini instantly parses macros — calories, protein, carbs, and fat — no barcode scanning required.",
    accent: "purple" as const,
  },
  {
    icon: BarChart3,
    title: "Analytics & PRs",
    description:
      "Track volume trends, exercise frequency, and personal records. See exactly where your strength is moving with interactive charts.",
    accent: "lime" as const,
  },
  {
    icon: Sparkles,
    title: "AI coaching",
    description:
      "Get weekly analysis, progressive overload suggestions, plateau detection, and deload advice — like having a coach that never forgets.",
    accent: "purple" as const,
  },
  {
    icon: CalendarDays,
    title: "Weekly routines",
    description:
      "Set up a weekly schedule with templates assigned to each day. Open the app and know exactly what to train — no more guesswork.",
    accent: "lime" as const,
  },
  {
    icon: TrendingUp,
    title: "Progress tracking",
    description:
      "Log body weight and measurements, then watch the trend lines move over time. Proof your hard work is paying off.",
    accent: "purple" as const,
  },
];

const steps = [
  {
    icon: ClipboardList,
    title: "Set up your routine",
    description:
      "Create workout templates, assign them to days of the week, and build your perfect training split — all in a few taps.",
  },
  {
    icon: Activity,
    title: "Train & log",
    description:
      "Open the app on workout days to see exactly what's programmed. Log sets, reps, and weights as you go, rep by rep.",
  },
  {
    icon: LineChart,
    title: "Track progress",
    description:
      "Watch your volume trends, body measurements, and personal records grow over time with beautiful interactive charts.",
  },
  {
    icon: Bot,
    title: "Get AI insights",
    description:
      "Receive weekly analysis, progressive overload suggestions, and plateau detection — a coach that lives in your pocket.",
  },
];

const coachingHighlights = [
  {
    icon: Gauge,
    title: "Weekly analysis",
    description: "Consistency score, volume trend, and intensity assessment.",
  },
  {
    icon: TrendingUp,
    title: "Progressive overload",
    description:
      "Smart next-weight & rep targets for every exercise you train.",
  },
  {
    icon: Target,
    title: "Plateau detection",
    description:
      "Spots stalled lifts early and tells you how to break through.",
  },
  {
    icon: Timer,
    title: "Deload advice",
    description:
      "Know when to back off before burnout — with a clear protocol.",
  },
  {
    icon: Sparkles,
    title: "Next workout",
    description: "An AI-suggested session built from your recent history.",
  },
  {
    icon: Trophy,
    title: "Monthly summary",
    description: "A full report on training, nutrition, and body changes.",
  },
];

const testimonials = [
  {
    name: "Marcus T.",
    role: "Intermediate lifter",
    quote:
      "I used to keep workouts in Notes and forget everything. GymLog AI remembers every set — and the AI coach actually caught a plateau I'd been stuck on for months.",
    rating: 5,
  },
  {
    name: "Priya S.",
    role: "Recomping",
    quote:
      "The nutrition parsing is wild. I type 'chicken salad with avocado' and it just knows the macros. I'm finally hitting my protein target consistently.",
    rating: 5,
  },
  {
    name: "Devon R.",
    role: "Powerlifter",
    quote:
      "PR tracking and volume analytics alone are worth it. The weekly routine means I walk in knowing the plan instead of winging it.",
    rating: 5,
  },
];

const faqs = [
  {
    q: "Is GymLog AI free to use?",
    a: "Yes. Core tracking — workouts, nutrition, routines, progress, and analytics — is free. AI coaching features require a configured Gemini API key, which is included at no extra cost in your own deployment.",
  },
  {
    q: "Do I need to scan barcodes to log food?",
    a: "No. Just describe your meal in plain language and the AI estimates the calories and macros for you. You can also save custom foods to your library for one-tap logging.",
  },
  {
    q: "Will my data stay private?",
    a: "Your data is your data. Everything is stored under your account and only you can see it. We never sell or share your training or nutrition history.",
  },
  {
    q: "Does it work on mobile?",
    a: "Absolutely. GymLog AI is mobile-first and installs as a Progressive Web App — add it to your home screen and it works like a native app, even offline for previously loaded pages.",
  },
  {
    q: "How does the AI coaching work?",
    a: "It analyzes your historical workout and nutrition data to surface patterns: consistency, volume trends, stalled lifts, and smart next-step suggestions — all grounded in your own numbers.",
  },
  {
    q: "Can beginners use it?",
    a: "Yes. Whether you're on your first workout or chasing a new PR, the routine builder and AI guidance scale to where you are. No coaching experience required.",
  },
];

const navItems = [
  { id: "features", label: "Features" },
  { id: "how-it-works", label: "How it works" },
  { id: "coaching", label: "AI coaching" },
  { id: "pricing", label: "Pricing" },
  { id: "faq", label: "FAQ" },
];

const stats = [
  { value: "13", label: "Muscle groups tracked" },
  { value: "6", label: "AI coaching tools" },
  { value: "100%", label: "Your data, your control" },
  { value: "0", label: "Setup headaches" },
];

const plans = [
  {
    name: "Free",
    price: "$0",
    period: "limited launch offer",
    description:
      "During our launch window, every GymLog AI feature is unlocked — completely free. No card, no catch.",
    features: [
      "Unlimited workout sessions & templates",
      "Weekly routine builder",
      "AI nutrition analysis & meal logging",
      "Weekly AI coaching & progress reports",
      "Volume, PR & body-measurement analytics",
      "Exercise library (800+ exercises)",
      "Mobile PWA — train anywhere",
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

function Hero({ scrollTo }: { scrollTo: (id: string) => void }) {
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
          Track workouts, log nutrition, and get intelligent coaching — all in
          one place. GymLog AI learns your history so you can stop guessing and
          start getting stronger.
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
          {["No credit card", "Free to use", "Your data, your control"].map(
            (text) => (
              <span key={text} className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-[#eeff00]" /> {text}
              </span>
            ),
          )}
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
                    Push Day A
                  </p>
                </div>
                <span className="flex items-center gap-1.5 rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-3 py-1 text-xs font-medium text-[#eeff00]">
                  <Flame className="h-3.5 w-3.5" /> 12 day streak
                </span>
              </div>
              {/* fake exercise rows */}
              <div className="space-y-2.5">
                {[
                  { name: "Bench Press", sets: "4 × 8", done: true },
                  { name: "Overhead Press", sets: "3 × 10", done: true },
                  { name: "Incline Dumbbell", sets: "3 × 12", done: false },
                  { name: "Tricep Pushdown", sets: "3 × 15", done: false },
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
          {stats.map((s, i) => (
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

function Features() {
  return (
    <section id="features" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Features"
          title="Everything you need to train smarter"
          subtitle="From logging your first set to reviewing a monthly progress report — GymLog AI covers the full training lifecycle."
        />

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature, i) => {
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
          title="Four steps to transform your training"
          subtitle="Get up and running in minutes. No setup headaches, no configuration — just consistent progress."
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
                label: "Create routine",
                desc: "Mon: Push • Wed: Pull • Fri: Legs",
                icon: CalendarDays,
              },
              {
                label: "Train",
                desc: "Follow your daily plan • Log every set",
                icon: Activity,
              },
              {
                label: "Improve",
                desc: "AI analyses your progress weekly",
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
              subtitle="Every tool below is grounded in your own training and nutrition history — not generic advice."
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
                  push/pull/legs split; add 2.5 kg to bench next session.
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
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
   Testimonials
   ────────────────────────────────────────────────────────────────────────── */

function Testimonials() {
  return (
    <section className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Loved by lifters"
          title="Trainers and beginners alike"
          subtitle="Real people using GymLog AI to stay consistent and get stronger."
        />

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {testimonials.map((t, i) => (
            <motion.div
              key={t.name}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.1 }}
              className="glass-card-hover flex flex-col p-6"
            >
              <Quote className="mb-4 h-7 w-7 text-[#eeff00]/60" />
              <p className="flex-1 text-sm leading-relaxed text-white/90">
                {t.quote}
              </p>
              <div className="mt-5 flex items-center gap-1">
                {Array.from({ length: t.rating }).map((_, s) => (
                  <Star
                    key={s}
                    className="h-4 w-4 fill-[#eeff00] text-[#eeff00]"
                  />
                ))}
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className="font-heading flex size-9 items-center justify-center rounded-full bg-[#eeff00]/10 text-sm font-bold text-[#eeff00]">
                  {t.name.charAt(0)}
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{t.name}</p>
                  <p className="text-xs text-[#94a3b8]">{t.role}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Pricing
   ────────────────────────────────────────────────────────────────────────── */

function Pricing() {
  return (
    <section id="pricing" className="border-b border-white/10 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="Pricing"
          title="Free during launch — everything included"
          subtitle="For a limited time, every GymLog AI feature is unlocked at no cost. Start training today and keep your progress forever."
        />

        <div className="mx-auto mt-14 grid max-w-xl gap-6">
          {plans.map((plan, i) => (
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
                  FREE FOR A LIMITED TIME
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

function Faq() {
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
          {faqs.map((item, i) => {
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
              No credit card. Your data stays yours.
            </p>

            <Link
              href="/sign-up"
              className="glass-button-lime mt-8 inline-flex items-center justify-center gap-2 rounded-2xl px-8 py-4 text-sm font-bold"
            >
              Get started
              <ArrowRight className="h-4 w-4" />
            </Link>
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
        { label: "How it works", id: "how-it-works" },
        { label: "AI coaching", id: "coaching" },
        { label: "Pricing", id: "pricing" },
      ],
    },
    {
      title: "Track",
      links: [
        { label: "Workouts", href: "/workouts" },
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

export function LandingPage() {
  const scrollTo = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-[#0a0c10]">
      <Navbar scrollTo={scrollTo} />
      <Hero scrollTo={scrollTo} />
      <Features />
      <HowItWorks />
      <CoachingShowcase scrollTo={scrollTo} />
      <Testimonials />
      <Pricing />
      <Faq />
      <FinalCta />
      <Footer scrollTo={scrollTo} />
    </div>
  );
}
