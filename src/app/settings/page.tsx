import type { Metadata } from "next";

import { AccountSettings } from "@/components/settings/account-settings";
import { EXPORT_FILES, type ExportKey } from "@/lib/account-export";

export const metadata: Metadata = { title: "Settings · GymLog AI" };

export default function SettingsPage() {
  // Only the labels go to the browser — the queries stay on the server.
  const files = (Object.keys(EXPORT_FILES) as ExportKey[]).map((key) => ({
    key,
    label: EXPORT_FILES[key].label,
    description: EXPORT_FILES[key].description,
    group: EXPORT_FILES[key].group,
  }));
  return <AccountSettings files={files} />;
}
