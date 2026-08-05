'use client';

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';

interface Exercise {
  id: string;
  name: string;
  primaryMuscleGroup: string;
  category: string;
  equipment: string | null;
  force: string | null;
  mechanic: string | null;
  isPublic: boolean;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Request failed');
  return res.json() as Promise<T>;
}

const categories = ['All', 'STRENGTH', 'BODYWEIGHT', 'CARDIO', 'MOBILITY', 'OTHER'];
const muscleGroups = [
  'All', 'Chest', 'Back', 'Shoulders', 'Quads', 'Hamstrings', 'Glutes',
  'Calves', 'Biceps', 'Triceps', 'Core', 'Cardio', 'Hip Flexors', 'Full Body',
];

export function ExerciseLibrary() {
  const { data: exercises = [], isLoading } = useQuery<Exercise[]>({
    queryKey: ['exercises', 'all'],
    queryFn: () => fetchJson<Exercise[]>('/api/exercises?scope=all'),
  });

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [muscleFilter, setMuscleFilter] = useState('All');

  const filtered = useMemo(() => {
    return exercises.filter((ex) => {
      if (search && !ex.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (categoryFilter !== 'All' && ex.category !== categoryFilter) return false;
      if (muscleFilter !== 'All' && ex.primaryMuscleGroup !== muscleFilter) return false;
      return true;
    });
  }, [exercises, search, categoryFilter, muscleFilter]);

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3">
          <Link href="/workouts" className="text-sm font-medium text-primary hover:underline">
            ← Back to workouts
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Exercise library</h1>
          <p className="max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
            Browse {exercises.length} exercises across 13 muscle groups. Use the search and filters to find what you need.
          </p>
        </div>

        {/* Search + Filters */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-foreground">Search</label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercises..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
            />
          </div>
          <div className="w-full sm:w-48">
            <label className="mb-1 block text-sm font-medium text-foreground">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
            >
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="w-full sm:w-48">
            <label className="mb-1 block text-sm font-medium text-foreground">Muscle group</label>
            <select
              value={muscleFilter}
              onChange={(e) => setMuscleFilter(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none ring-0"
            >
              {muscleGroups.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">{filtered.length} exercises</p>
        </div>

        {/* Exercise grid */}
        {isLoading ? (
          <div className="rounded-xl border border-border/70 bg-muted/20 p-6 text-sm text-muted-foreground">Loading exercises...</div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 p-6 text-sm text-muted-foreground">
            No exercises match your filters. Try adjusting your search criteria.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((ex) => (
              <div key={ex.id} className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{ex.name}</h3>
                  {!ex.isPublic && (
                    <span className="shrink-0 rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                      Custom
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-md border border-border/50 bg-muted/30 px-2 py-1 text-muted-foreground">
                    {ex.primaryMuscleGroup}
                  </span>
                  <span className="rounded-md border border-border/50 bg-muted/30 px-2 py-1 text-muted-foreground">
                    {ex.category}
                  </span>
                  {ex.equipment && (
                    <span className="rounded-md border border-border/50 bg-muted/30 px-2 py-1 text-muted-foreground">
                      {ex.equipment}
                    </span>
                  )}
                  {ex.force && (
                    <span className="rounded-md border border-border/50 bg-muted/30 px-2 py-1 text-muted-foreground">
                      {ex.force}
                    </span>
                  )}
                  {ex.mechanic && (
                    <span className="rounded-md border border-border/50 bg-muted/30 px-2 py-1 text-muted-foreground">
                      {ex.mechanic}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}