import { AppShell } from "@/components/AppShell";
import { AnalyticsClient } from "@/components/AnalyticsClient";

export default function AnalyticsPage() {
  return (
    <AppShell
      title="Analytics"
      subtitle="Strength progression & weekly volume"
    >
      <AnalyticsClient />
    </AppShell>
  );
}
