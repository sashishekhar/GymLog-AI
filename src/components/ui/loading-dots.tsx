import { cn } from "@/lib/utils";

/**
 * Minimal inline loading indicator: three dots that bounce in a staggered
 * wave (see `.loader-dots` keyframes in globals.css). Inherits `currentColor`,
 * so it matches whichever button/text it sits in. Rendered aria-hidden because
 * the owning button carries the live state (`disabled` + `aria-busy`).
 */
export function LoadingDots({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("loader-dots", className)}>
      <span />
      <span />
      <span />
    </span>
  );
}
