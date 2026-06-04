import { NextResponse } from "next/server";
import { buildSeedRun } from "@/lib/run-simulator";
import { getRun } from "@/lib/run-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = getRun(id);

  if (run) {
    return NextResponse.json(run);
  }

  if (id === "run_shadow_v1_seed") {
    return NextResponse.json({
      ...buildSeedRun(),
      id
    });
  }

  return NextResponse.json(
    {
      error: "Run not found"
    },
    { status: 404 }
  );
}
