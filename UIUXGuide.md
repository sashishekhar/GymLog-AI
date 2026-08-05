# GymLog AI — UI/UX & Motion Design System Specification

## Overview & Brand Identity

**GymLog AI** is an intelligent, high-performance fitness tracking platform designed for modern athletes and fitness enthusiasts. The design aesthetic is **dark, futuristic, high-contrast, and dynamic**, capturing an energetic "cyber-performance" vibe while maintaining effortless usability.

This document serves as the single source of truth for UI components, color palettes, typography, glassmorphism card/button specs, and Framer Motion animation configurations. Use this guide directly in AI coding assistants (like Claude Code) or frontend implementation workflows.

---

## 1. Color System & Palette Matrix

The visual identity relies on a high-contrast dark background paired with hyper-vibrant electric accents (lime green and electric royal purple) to create focal points and high-energy cues.

### Primary Brand Palette

| Token Name | Hex Code | Role / Usage |
| :--- | :--- | :--- |
| **Lime Light** | `#EEFF00` | Primary accent, primary CTA background, active state highlights, key metrics, completion badges |
| **Royal Nebula** | `#3E25F5` | Secondary accent, primary action buttons, focused UI containers, brand highlights |
| **Noir Eclipse** | `#0A0C10` | Base background color, deepest layer of the app interface |
| **Obsidian Wave** | `#131921` | Surface containers, card backgrounds, dark elevated panels |

### Secondary & Surface Palette

| Token Name | Hex Code | Role / Usage |
| :--- | :--- | :--- |
| **Surface Dark** | `#1A1F2B` | Interactive hover backgrounds, elevated card layers |
| **Glass Border** | `rgba(255, 255, 255, 0.12)` | Subtle, crisp translucent borders for glassmorphism |
| **Glass Overlay** | `rgba(255, 255, 255, 0.05)` | Translucent fill layer for frosted glass containers |
| **Text Primary** | `#FFFFFF` | Headings, primary titles, critical values |
| **Text Secondary** | `#94A3B8` | Body copy, descriptions, secondary stats, unit labels |
| **Text Muted** | `#475569` | Placeholders, disabled states, subtle grid guidelines |

---

## 2. Typography System

The typography pairs a expressive, bold geometric display sans (Poly Sans style) for headers with a clean, highly readable technical sans (Hubot Sans style) for body copy and data tables.

* **Primary Display Font (Headings):** `Poly Sans` or `Syne` / `Space Grotesk` (Fallback: `sans-serif`)
* **Technical Body Font (Data & UI):** `Hubot Sans` or `Inter` / `Plus Jakarta Sans` (Fallback: `sans-serif`)

### Type Scale

| Style | Font Family | Weight | Size (px/rem) | Line Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Display XL** | Poly Sans | ExtraBold (800) | `48px` / `3rem` | `1.1` | `-0.03em` | Hero titles, onboarding headlines |
| **Heading 1** | Poly Sans | Bold (700) | `32px` / `2rem` | `1.2` | `-0.02em` | Main screen titles, modal headers |
| **Heading 2** | Poly Sans | SemiBold (600) | `24px` / `1.5rem` | `1.25` | `-0.01em` | Card section titles, workout specs |
| **Heading 3** | Hubot Sans | Bold (700) | `18px` / `1.125rem` | `1.3` | `0` | Sub-sections, component headers |
| **Body Large** | Hubot Sans | Medium (500) | `16px` / `1rem` | `1.5` | `0` | Key descriptions, highlighted text |
| **Body Regular** | Hubot Sans | Regular (400) | `14px` / `0.875rem` | `1.5` | `0` | Standard body copy, workout detail text |
| **Caption / Metric** | Hubot Sans | SemiBold (600) | `12px` / `0.75rem` | `1.4` | `0.05em` | Stat labels, tags, unit text (UPPERCASE) |

---

## 3. Glassmorphism & Translucent UI Components

All cards, interactive containers, floating bottom bars, and pills feature a sleek **glass translucent visual surface** with smooth backdrop blur and high-contrast borders.

### CSS Glassmorphism Rules (Tailwind & Raw CSS)

#### Standard Glass Card

```css
.glass-card {
  background: rgba(19, 25, 33, 0.65);
  backdrop-filter: blur(16px) saturate(180%);
  -webkit-backdrop-filter: blur(16px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.37);
  border-radius: 24px;
}
```

#### Tailwind Utility Preset

```tsx
// Tailwind CSS class combination for Glass Card
const glassCardClasses = "bg-[#131921]/65 backdrop-blur-xl border border-white/12 shadow-2xl rounded-3xl";
```

#### Glass Accent Button (Lime/Royal Variant)

```css
.glass-button-primary {
  background: rgba(238, 255, 0, 0.9);
  color: #0A0C10;
  backdrop-filter: blur(8px);
  border: 1px solid rgba(238, 255, 0, 0.5);
  box-shadow: 0 0 20px rgba(238, 255, 0, 0.25);
  font-weight: 700;
  border-radius: 16px;
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.glass-button-primary:hover {
  background: #EEFF00;
  box-shadow: 0 0 30px rgba(238, 255, 0, 0.45);
  transform: translateY(-2px);
}
```

---

## 4. Component Design Specifications

### A. Navigation & Floating Tab Bar

* **Floating Bottom Dock:** Centered dock floating `20px` above bottom margin.
* **Style:** High-blur dark glass (`rgba(10, 12, 16, 0.8)`), pill-shaped (`border-radius: 9999px`).
* **Active Indicator:** Glowing accent tab with `Lime Light` icon and background glow indicator (`0 0 12px rgba(238,255,0,0.5)`).

### B. Workout & Data Cards

* **Border Radius:** `24px` to `28px` rounded corners across all cards.
* **Layout:** Top section holds thumbnail image/video or metric visualization; bottom section displays bold titles, metadata tags (e.g., `STRETCHING`, `25 MIN`, `BEGINNER`), and dynamic progress bars.
* **Pill Badges:** Translucent black (`rgba(0,0,0,0.4)`) or dark royal purple pills with uppercase bold text (`10px`–`11px`).

### C. Primary Actions & Interactive Buttons

* **Full-Width Action Button:** Height `56px`, pill or rounded rectangle (`16px` radius).
* **CTA Accent:** `Lime Light` (`#EEFF00`) with dark `#0A0C10` text for maximum pop and contrast.
* **Secondary Action Button:** `Royal Nebula` (`#3E25F5`) with crisp white text.

---

## 5. Framer Motion Integration & Motion Specs

Motion is critical to GymLog AI's dynamic feel. All animations should feel snappy, responsive, and tactile.

### Motion Tokens & Easings

```typescript
export const MOTION_TRANSITION = {
  springSnappy: { type: "spring", stiffness: 400, damping: 30 },
  springBouncy: { type: "spring", stiffness: 300, damping: 20 },
  easeSmooth: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
};
```

### Framer Motion Code Snippets

#### 1. Glass Card Staggered Entrance

```tsx
import { motion } from "framer-motion";

export const ContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.1,
    },
  },
};

export const CardItemVariants = {
  hidden: { opacity: 0, y: 24, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 350,
      damping: 25,
    },
  },
};

// Usage Example
export const WorkoutCardList = ({ items }: { items: any[] }) => (
  <motion.div
    variants={ContainerVariants}
    initial="hidden"
    animate="visible"
    className="grid grid-cols-1 md:grid-cols-2 gap-4"
  >
    {items.map((item, idx) => (
      <motion.div
        key={idx}
        variants={CardItemVariants}
        whileHover={{
          scale: 1.02,
          y: -4,
          transition: { type: "spring", stiffness: 400, damping: 25 },
        }}
        whileTap={{ scale: 0.98 }}
        className="p-6 bg-[#131921]/65 backdrop-blur-xl border border-white/12 rounded-3xl"
      >
        <h3 className="text-xl font-bold text-white">{item.title}</h3>
        <p className="text-sm text-slate-400 mt-2">{item.description}</p>
      </motion.div>
    ))}
  </motion.div>
);
```

#### 2. Glass Interactive Button Animation

```tsx
import { motion } from "framer-motion";

export const GlassButton = ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => {
  return (
    <motion.button
      whileHover={{
        scale: 1.03,
        boxShadow: "0px 0px 25px rgba(238, 255, 0, 0.4)",
      }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
      onClick={onClick}
      className="w-full py-4 px-6 bg-[#EEFF00] text-[#0A0C10] font-extrabold rounded-2xl border border-[#EEFF00]/50 shadow-lg tracking-wide uppercase text-sm"
    >
      {children}
    </motion.button>
  );
};
```

#### 3. Modal / Slide-over Screen Animation

```tsx
import { motion, AnimatePresence } from "framer-motion";

export const ModalVariants = {
  hidden: { opacity: 0, y: "100%", scale: 0.95 },
  visible: {
    opacity: 1,
    y: "0%",
    scale: 1,
    transition: { type: "spring", stiffness: 300, damping: 30 },
  },
  exit: {
    opacity: 0,
    y: "100%",
    scale: 0.95,
    transition: { duration: 0.2, ease: "easeIn" },
  },
};
```

---

## 6. Key Screen Blueprints & Layout Guidance

### Screen 1: Dashboard / Today's Training
* **Top Bar:** Sleek welcome headline (`Display XL` style font) with current streak count badge (`Lime Light` accent).
* **Hero Metric Card:** Glass background showing daily target progress (Steps, Calories, Active Minutes) with custom high-contrast bar charts.
* **Workout Cards Queue:** Vertical list using staggered Framer Motion entrance.

### Screen 2: Workout Spec & Player
* **Media Frame:** Dark rounded video frame (`28px` corner radius) with overlay play button inside a translucent circular blurred glass container.
* **Stats Row:** Compact metadata metrics grid showing `AVG. TIME`, `LEVEL`, and `INTENSITY` in `Lime Light` value text paired with muted subheadings.
* **Action Footer:** Persistent glass bottom bar with single high-intensity CTA (`"START WORKOUT"` or `"MARK AS DONE"`).

---

## 7. Development Guidelines for Claude Code / LLM Builders

When instructing Claude Code or building components based on this document:
1. Always implement dark background default (`#0A0C10`).
2. Use **Tailwind CSS v3/v4** with inline standard backdrop-blur utilities (`backdrop-blur-md` or `backdrop-blur-xl`).
3. Ensure all interactive cards have both `whileHover` and `whileTap` micro-interactions configured via Framer Motion.
4. Keep borders subtle (`border-white/10` to `border-white/15`) to create authentic glass depth without cluttering.
