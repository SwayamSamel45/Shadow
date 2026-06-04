import { EvidenceClient } from "@/components/EvidenceClient";

export default async function FindingEvidencePage({ params }: { params: Promise<{ id: string; findingId: string }> }) {
  const { id, findingId } = await params;

  return <EvidenceClient findingId={findingId} runId={id} />;
}
