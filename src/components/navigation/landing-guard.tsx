"use client";

import { usePathname } from "next/navigation";

export function LandingGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPublicPage =
    pathname === "/" ||
    pathname.startsWith("/sign-in") ||
    pathname.startsWith("/sign-up") ||
    pathname.startsWith("/demo/");

  if (isPublicPage) return null;
  return <>{children}</>;
}
