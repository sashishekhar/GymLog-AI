import { ForbiddenError } from "@/lib/api-helpers";

/**
 * Features a demo workspace can't use. Share links are off because a link
 * would outlive the workspace it points at (and lets anonymous visitors mint
 * public URLs). Importing built-in programs and opening links others shared
 * still work.
 */
export function assertNotDemo(
  user: { isDemo: boolean },
  message = "Share links are turned off in the demo.",
): void {
  if (user.isDemo) throw new ForbiddenError(message, "DEMO_RESTRICTED");
}
