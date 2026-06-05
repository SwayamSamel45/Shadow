import { getRun, isTerminalRun } from "@/lib/run-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let sentStreamEvents = 0;

      const sendEvents = () => {
        const run = getRun(id);

        if (!run) {
          controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: "Run not found" })}\n\n`));
          controller.close();
          return;
        }

        for (const event of run.streamEvents.slice(sentStreamEvents)) {
          controller.enqueue(encoder.encode(`event: ${event.type}\ndata: ${JSON.stringify(event.payload)}\n\n`));
        }
        sentStreamEvents = run.streamEvents.length;

        controller.enqueue(encoder.encode(`event: run\ndata: ${JSON.stringify(run)}\n\n`));

        if (isTerminalRun(run)) {
          clearInterval(interval);
          setTimeout(() => controller.close(), 250);
        }
      };

      const interval = setInterval(sendEvents, 650);
      sendEvents();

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
