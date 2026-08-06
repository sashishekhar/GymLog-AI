import { NutritionDashboard } from "@/components/nutrition/nutrition-dashboard";

// Explicitly typing the Next.js page arguments prevents prop leaks
export default function NutritionPage() {
  const apiKeyExists =
    typeof process.env.GEMINI_API_KEY === "string" &&
    process.env.GEMINI_API_KEY.length > 0;

  return (
    <main className="min-h-dvh bg-[#0a0c10] pb-28 text-white">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <NutritionDashboard hasGeminiKey={apiKeyExists} />
      </section>
    </main>
  );
}
