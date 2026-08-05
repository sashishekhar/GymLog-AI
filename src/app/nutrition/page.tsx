import { NutritionDashboard } from "@/components/nutrition/nutrition-dashboard";

// Explicitly typing the Next.js page arguments prevents prop leaks
export default function NutritionPage() {
  const apiKeyExists = typeof process.env.GEMINI_API_KEY === "string" && process.env.GEMINI_API_KEY.length > 0;

  return (
    <NutritionDashboard hasGeminiKey={apiKeyExists} />
  );
}