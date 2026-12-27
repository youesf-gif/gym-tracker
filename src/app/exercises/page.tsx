import { AppShell } from "@/components/AppShell";
import { ExercisesClient } from "@/components/ExercisesClient";

export default function ExercisesPage() {
  return (
    <AppShell
      title="Exercises"
      subtitle="35+ movements grouped by muscle"
    >
      <ExercisesClient />
    </AppShell>
  );
}
