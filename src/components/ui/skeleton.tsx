import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden
      style={style}
      className={cn("animate-pulse rounded-xl bg-white/10", className)}
    />
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "rounded-2xl border border-white/10 bg-[#131921]/60 p-6 backdrop-blur-md",
        className,
      )}
    >
      <Skeleton className="h-5 w-32" />
      <Skeleton className="mt-4 h-3 w-3/4" />
      <Skeleton className="mt-2 h-3 w-2/3" />
      <Skeleton className="mt-6 h-24 w-full" />
    </div>
  );
}

export function SkeletonChart({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "rounded-2xl border border-white/10 bg-[#131921]/60 p-6 backdrop-blur-md",
        className,
      )}
    >
      <Skeleton className="h-5 w-40" />
      <div className="mt-6 flex h-40 items-end gap-2">
        {Array.from({ length: 12 }, (_, i) => (
          <div
            key={i}
            className="flex-1 animate-pulse rounded-t-md bg-white/10"
            style={{ height: `${35 + ((i * 37) % 55)}%` }}
          />
        ))}
      </div>
      <Skeleton className="mt-6 h-3 w-1/2" />
    </div>
  );
}
