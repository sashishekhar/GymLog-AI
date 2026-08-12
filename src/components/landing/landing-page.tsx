"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useCallback } from "react";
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
} from "lucide-react";

const features = [
  {
    icon: Dumbbell,
    title: "Workout tracking",
    description:
      "Log sets, reps, and weights with ease. Build reusable templates and start sessions in seconds.",
  },
  {
    icon: Brain,
    title: "AI nutrition analysis",
    description:
      "Describe your meal in plain text and Gemini instantly parses macros — calories, protein, carbs, and fat.",
  },
  {
    icon: BarChart3,
    title: "Analytics & PRs",
    description:
      "Track volume trends, exercise frequency, and personal records. See your progress clearly.",
  },
  {
    icon: Sparkles,
    title: "AI coaching",
    description:
      "Get weekly analysis, progressive overload suggestions, plateau detection, deload advice, and more.",
  },
  {
    icon: CalendarDays,
    title: "Weekly routines",
    description:
      "Set up a weekly schedule with templates assigned to each day. Know exactly what to do each day.",
  },
  {
    icon: TrendingUp,
    title: "Progress tracking",
    description:
      "Log body weight, measurements, and track changes over time with interactive charts.",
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
      "Open the app on workout days to see exactly what's programmed. Log sets, reps, and weights as you go.",
  },
  {
    icon: LineChart,
    title: "Track progress",
    description:
      "Watch your volume trends, body measurements, and personal records grow over time with interactive charts.",
  },
  {
    icon: Bot,
    title: "Get AI insights",
    description:
      "Receive weekly analysis, progressive overload suggestions, and plateau detection — like having a coach in your pocket.",
  },
];

const navItems = [
  { id: "features", label: "Features" },
  { id: "how-it-works", label: "How It Works" },
  { id: "cta", label: "Get Started" },
];

export function LandingPage() {
  const scrollTo = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-[#0a0c10]">
      {/* ── Sticky Nav ── */}
      <nav className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-[#0a0c10]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <span className="font-heading text-lg font-bold tracking-tight text-white">
            GymLog AI
          </span>
          <div className="hidden items-center gap-6 sm:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => scrollTo(item.id)}
                className="text-sm font-medium text-[#94a3b8] transition hover:text-white"
              >
                {item.label}
              </button>
            ))}
            <Link
              href="/sign-up"
              className="rounded-xl bg-[#eeff00] px-4 py-1.5 text-sm font-bold text-[#0a0c10] transition hover:opacity-80"
            >
              Sign up
            </Link>
          </div>
          {/* Mobile menu */}
          <Link
            href="/sign-up"
            className="rounded-xl bg-[#eeff00] px-4 py-1.5 text-sm font-bold text-[#0a0c10] sm:hidden"
          >
            Sign up
          </Link>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section
        id="hero"
        className="relative overflow-hidden border-b border-white/10 pt-14"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(62,37,245,0.12),transparent_50%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(238,255,0,0.06),transparent_50%)]" />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 pt-20 pb-24 text-center sm:px-6 sm:pt-28 sm:pb-32 lg:px-8">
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
            className="font-heading max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl"
          >
            Your <span className="text-gradient-lime">AI-powered</span> fitness
            coach
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="max-w-xl text-base leading-relaxed text-[#94a3b8] sm:text-lg"
          >
            Track workouts, log nutrition, and get intelligent coaching insights
            — all in one place. GymLog AI remembers everything so you can focus
            on getting stronger.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="flex flex-wrap items-center justify-center gap-4"
          >
            <Link
              href="/sign-up"
              className="glass-button-lime inline-flex items-center gap-2 px-8 py-4 text-sm font-bold"
            >
              Get started free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              onClick={() => scrollTo("how-it-works")}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/5 px-8 py-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/10"
            >
              See how it works
            </button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="flex flex-wrap items-center justify-center gap-6 text-sm text-[#94a3b8]"
          >
            {["No credit card", "Free to use", "Your data, your control"].map(
              (text) => (
                <span key={text} className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#eeff00]" /> {text}
                </span>
              ),
            )}
          </motion.div>
        </div>
      </section>

      {/* ── Features ── */}
      <section
        id="features"
        className="border-b border-white/10 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mx-auto max-w-2xl text-center"
          >
            <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
              FEATURES
            </p>
            <h2 className="font-heading mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Everything you need to train smarter
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#94a3b8]">
              From logging your first set to reviewing monthly progress — GymLog
              AI covers the full training lifecycle.
            </p>
          </motion.div>

          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, i) => {
              const Icon = feature.icon;
              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.08 }}
                  whileHover={{ scale: 1.02, y: -4 }}
                  className="glass-card-hover cursor-default p-6"
                >
                  <div className="mb-4 flex size-11 items-center justify-center rounded-2xl bg-[#eeff00]/10">
                    <Icon className="h-5.5 w-5.5 text-[#eeff00]" />
                  </div>
                  <h3 className="font-heading text-lg font-bold text-white">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#94a3b8]">
                    {feature.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section
        id="how-it-works"
        className="border-b border-white/10 py-20 sm:py-28"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mx-auto max-w-2xl text-center"
          >
            <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
              HOW IT WORKS
            </p>
            <h2 className="font-heading mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Four steps to transform your training
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#94a3b8]">
              Get up and running in minutes. No setup headaches, no
              configuration.
            </p>
          </motion.div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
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
                  {/* Step number */}
                  <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl border border-[#eeff00]/20 bg-[#eeff00]/10">
                    <span className="font-heading text-lg font-bold text-[#eeff00]">
                      {i + 1}
                    </span>
                  </div>
                  {/* Connector line (desktop) */}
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

          {/* Quick demo visual */}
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
                },
                {
                  label: "Train",
                  desc: "Follow your daily plan • Log every set",
                },
                { label: "Improve", desc: "AI analyses your progress weekly" },
              ].map((item, i) => (
                <div
                  key={i}
                  className={`p-5 ${i < 2 ? "border-b border-white/10 sm:border-r sm:border-b-0" : ""}`}
                >
                  <p className="text-xs font-semibold tracking-wider text-[#eeff00] uppercase">
                    STEP {i + 1}
                  </p>
                  <p className="font-heading mt-1 text-lg font-bold text-white">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm text-[#94a3b8]">{item.desc}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section id="cta" className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#131921]/80 px-6 py-16 text-center backdrop-blur-xl sm:px-16 sm:py-20"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(238,255,0,0.06),transparent_50%)]" />
            <div className="relative">
              <h2 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Ready to transform your training?
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-[#94a3b8]">
                Join GymLog AI and start training with a coach that remembers
                everything.
              </p>
              <Link
                href="/sign-up"
                className="glass-button-lime mt-8 inline-flex items-center gap-2 px-8 py-4 text-sm font-bold"
              >
                Get started free
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-white/10 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="font-heading text-sm font-bold text-white">
              GymLog AI
            </p>
            <p className="mt-1 text-xs text-[#94a3b8]">
              Your AI-powered fitness companion.
            </p>
          </div>
          <div className="flex items-center gap-6 text-xs text-[#94a3b8]">
            {navItems.map((item) => (
              <button
                key={item.id}
                onClick={() => scrollTo(item.id)}
                className="transition hover:text-[#94a3b8]"
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#94a3b8]">
            &copy; {new Date().getFullYear()} GymLog AI. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
