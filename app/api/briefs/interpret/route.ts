import { NextResponse } from "next/server";
import { interpretBrief } from "@/lib/brief-interpreter";
import type { TestBrief } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json()) as Partial<TestBrief>;
  const result = await interpretBrief(body);

  return NextResponse.json({
    ok: true,
    result
  });
}
