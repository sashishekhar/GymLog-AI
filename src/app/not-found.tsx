import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-dvh bg-[#0a0c10] text-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-24 text-center sm:px-6 lg:px-8">
        <p className="text-xs font-semibold tracking-[0.24em] text-[#eeff00] uppercase">
          404
        </p>
        <h1 className="font-heading text-3xl font-bold text-white">
          Page not found
        </h1>
        <p className="max-w-md text-sm text-[#94a3b8]">
          The page you&apos;re looking for doesn&apos;t exist or has moved.
        </p>
        <Link
          href="/dashboard"
          className="glass-button-lime inline-flex items-center gap-2 px-5 py-2.5 text-sm"
        >
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}
