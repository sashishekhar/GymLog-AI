import { SkeletonCard } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pt-8 sm:px-6 lg:px-8">
        <div className="space-y-3">
          <div className="h-4 w-40 animate-pulse rounded bg-white/10" />
          <div className="h-9 w-64 animate-pulse rounded bg-white/10" />
          <div className="h-3 w-80 max-w-full animate-pulse rounded bg-white/10" />
        </div>
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </main>
  );
}
