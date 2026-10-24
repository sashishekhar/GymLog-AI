import { SharedTemplate } from "@/components/programs/shared-template";

/** A shared-template link. Sign-in is required (middleware); Clerk brings a
 *  new visitor back here after they sign up. */
export default async function SharedTemplatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <SharedTemplate code={code} />;
}
