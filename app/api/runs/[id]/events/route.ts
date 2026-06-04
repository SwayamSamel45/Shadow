import { getRun, isTerminalRun } from "@/lib/run-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const sendSnapshot = () => {
        const run = getRun(id);

        if (!run) {
          controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: "Run not found" })}\n\n`));
          controller.close();
          return;
        }

        controller.enqueue(encoder.encode(`event: snapshot\ndata: ${JSON.stringify(run)}\n\n`));

        if (isTerminalRun(run)) {
          clearInterval(interval);
          setTimeout(() => controller.close(), 250);
        }
      };

      const interval = setInterval(sendSnapshot, 800);
      sendSnapshot();

      request.signal.addEventListener("abort", () => {
        clearInterval(interval);
        controller.close();
      });
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}
