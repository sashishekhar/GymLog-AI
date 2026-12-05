import { LandingPage } from "@/components/landing/landing-page";
import { getLandingFacts } from "@/lib/landing-facts";

export default function Home() {
  return <LandingPage facts={getLandingFacts()} />;
}
