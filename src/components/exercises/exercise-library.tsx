"use client";

import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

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
  if (!res.ok) throw new Error("Request failed");
  return res.json() as Promise<T>;
}

const categories = [
  "All",
  "STRENGTH",
  "BODYWEIGHT",
  "CARDIO",
  "MOBILITY",
  "OTHER",
];
const muscleGroups = [
  "All",
  "Chest",
  "Back",
  "Shoulders",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Biceps",
  "Triceps",
  "Core",
  "Cardio",
  "Hip Flexors",
  "Full Body",
];

export function ExerciseLibrary() {
  const { data: exercises = [], isLoading } = useQuery<Exercise[]>({
    queryKey: ["exercises", "all"],
    queryFn: () => fetchJson<Exercise[]>("/api/exercises?scope=all"),
  });

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [muscleFilter, setMuscleFilter] = useState("All");

  const filtered = useMemo(() => {
    return exercises.filter((ex) => {
      if (search && !ex.name.toLowerCase().includes(search.toLowerCase()))
        return false;
      if (categoryFilter !== "All" && ex.category !== categoryFilter)
        return false;
      if (muscleFilter !== "All" && ex.primaryMuscleGroup !== muscleFilter)
        return false;
      return true;
    });
  }, [exercises, search, categoryFilter, muscleFilter]);

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28 text-white">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3">
          <Link
            href="/workouts"
            className="text-sm font-semibold text-[#eeff00] transition hover:opacity-80"
          >
            ← Back to workouts
          </Link>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Exercise library
          </h1>
          <p className="max-w-2xl text-sm leading-7 text-[#94a3b8] sm:text-base">
            Browse {exercises.length} exercises across 13 muscle groups. Use the
            search and filters to find what you need.
          </p>
        </div>

        {/* Search + Filters */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-white">
              Search
            </label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercises..."
              className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
            />
          </div>
          <div className="w-full sm:w-48">
            <label className="mb-1 block text-sm font-medium text-white">
              Category
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full sm:w-48">
            <label className="mb-1 block text-sm font-medium text-white">
              Muscle group
            </label>
            <select
              value={muscleFilter}
              onChange={(e) => setMuscleFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#131921]/60 px-4 py-3 text-sm text-white backdrop-blur-md transition outline-none focus:border-[#eeff00]"
            >
              {muscleGroups.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <p className="shrink-0 pb-1 text-sm text-[#94a3b8]">
            {filtered.length} exercises
          </p>
        </div>

        {/* Exercise grid */}
        {isLoading ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-6 text-sm text-[#94a3b8]">
            Loading exercises...
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-[#94a3b8]">
            No exercises match your filters. Try adjusting your search criteria.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((ex) => (
              <div
                key={ex.id}
                className="rounded-2xl border border-white/10 bg-[#131921]/60 p-5 backdrop-blur-md"
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <h3 className="font-heading text-lg font-bold tracking-tight text-white">
                    {ex.name}
                  </h3>
                  {!ex.isPublic && (
                    <span className="shrink-0 rounded-full border border-[#eeff00]/20 bg-[#eeff00]/10 px-2 py-0.5 text-[10px] font-medium text-[#eeff00]">
                      Custom
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                    {ex.primaryMuscleGroup}
                  </span>
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                    {ex.category}
                  </span>
                  {ex.equipment && (
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                      {ex.equipment}
                    </span>
                  )}
                  {ex.force && (
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
                      {ex.force}
                    </span>
                  )}
                  {ex.mechanic && (
                    <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[#94a3b8]">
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
