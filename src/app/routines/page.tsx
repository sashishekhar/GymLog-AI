import { RoutinesManager } from '@/components/routines/routines-manager';

export default function RoutinesPage() {
  return (
    <main className="min-h-dvh bg-background text-foreground">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <RoutinesManager />
      </section>
    </main>
  );
}