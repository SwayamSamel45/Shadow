import { NextResponse } from "next/server";
import { createRun, listRuns } from "@/lib/run-store";
import { validateStartRunRequest } from "@/lib/safety";
import type { StartRunRequest } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    runs: listRuns()
  });
}

export async function POST(request: Request) {
  const body = (await request.json()) as StartRunRequest;
  const validation = validateStartRunRequest(body);

  if (!validation.ok) {
    return NextResponse.json(
      {
        ok: false,
        errors: validation.errors
      },
      { status: 400 }
    );
  }

  const run = createRun(body);

  return NextResponse.json(
    {
      ok: true,
      run
    },
    { status: 202 }
  );
}
