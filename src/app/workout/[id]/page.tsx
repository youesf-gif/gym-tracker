import { ActiveWorkoutClient } from "@/components/ActiveWorkoutClient";

export default async function ActiveWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ActiveWorkoutClient sessionId={id} />;
}
