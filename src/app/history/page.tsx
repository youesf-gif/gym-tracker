import { AppShell } from "@/components/AppShell";
import { HistoryClient } from "@/components/HistoryClient";

export default function HistoryPage() {
  return (
    <AppShell
      title="History"
      subtitle="Completed sessions & volume deltas"
    >
      <HistoryClient />
    </AppShell>
  );
}
