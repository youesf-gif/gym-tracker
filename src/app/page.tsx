import { AppShell } from "@/components/AppShell";
import { WorkoutHomeClient } from "@/components/WorkoutHomeClient";

export default function HomePage() {
  return (
    <AppShell
      title="IRONLOG"
      subtitle="Upper / Lower Progressive Overload"
    >
      <WorkoutHomeClient />
    </AppShell>
  );
}
