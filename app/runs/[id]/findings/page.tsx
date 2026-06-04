import { FindingsClient } from "@/components/FindingsClient";

export default async function FindingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return <FindingsClient runId={id} />;
}
