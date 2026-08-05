import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface PageWrapperProps {
  children: React.ReactNode;
  title?: string;
  phase?: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  className?: string;
}

export function PageWrapper({
  children,
  title,
  phase,
  description,
  backHref,
  backLabel,
  className,
}: PageWrapperProps) {
  return (
    <main className="min-h-dvh bg-background text-foreground">
      <section
        className={cn(
          "mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8",
          className,
        )}
      >
        {backHref && (
          <Link
            href={backHref}
            className="text-sm font-medium text-primary transition hover:underline"
          >
            ← {backLabel ?? "Back"}
          </Link>
        )}

        {(title || phase || description) && (
          <div className="flex flex-col gap-3">
            {phase && (
              <p className="text-sm font-medium uppercase tracking-[0.24em] text-muted-foreground">
                {phase}
              </p>
            )}
            {title && (
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
            )}
            {description && (
              <p className="max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                {description}
              </p>
            )}
          </div>
        )}

        {children}
      </section>
    </main>
  );
}