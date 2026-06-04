import { LiveRunClient } from "@/components/LiveRunClient";

export default async function LiveRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return <LiveRunClient runId={id} />;
}
