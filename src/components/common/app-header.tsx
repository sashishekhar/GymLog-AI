import { UserButton, SignedIn, SignedOut } from "@clerk/nextjs";
import Link from "next/link";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/70 bg-background/80 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          GymLog AI
        </Link>

        <nav className="flex items-center gap-3">
          <SignedIn>
            <Link
              href="/dashboard"
              className="text-sm font-medium text-muted-foreground transition hover:text-foreground"
            >
              Dashboard
            </Link>
            <UserButton
              appearance={{
                elements: {
                  userButtonAvatarBox: "h-8 w-8",
                },
              }}
              afterSignOutUrl="/"
            />
          </SignedIn>

          <SignedOut>
            <Link
              href="/sign-in"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:text-foreground"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="rounded-lg bg-foreground px-4 py-1.5 text-sm font-medium text-background transition hover:opacity-80"
            >
              Get started
            </Link>
          </SignedOut>
        </nav>
      </div>
    </header>
  );
}