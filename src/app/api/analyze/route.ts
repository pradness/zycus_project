import { NextRequest, NextResponse } from "next/server";
import { runRedliningPipeline } from "@/agents/orchestrator";
import { AnalyzeRequestSchema } from "@/types/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid analysis request." },
      { status: 400 }
    );
  }

  const { contractText, playbook, forceMode } = parsed.data;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: unknown) => {
        const chunk = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(chunk));
      };

      try {
        const result = await runRedliningPipeline({
          contractText,
          playbook,
          forceMode,
          onTrace: (traceEvent) => {
            sendEvent("trace", traceEvent);
          },
        });

        // Tiny breather so the final SSE stage animation paints smoothly in the UI
        await sleep(40);
        sendEvent("result", result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Pipeline execution failed.";
        sendEvent("error", { error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
