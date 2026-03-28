export const maxDuration = 300;

import { runE2ETest } from "@/lib/test/e2e-runner";
import type { E2ETestConfig } from "@/lib/test/types";

interface E2ERequest {
  config: E2ETestConfig;
  drawings: Record<string, string>; // base64 images keyed by drawing type
}

/**
 * POST /api/test/e2e
 *
 * Runs the full E2E test pipeline with SSE streaming for real-time progress.
 * Accepts pre-loaded drawings (base64) and test configuration.
 */
export async function POST(request: Request) {
  let body: E2ERequest;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { config, drawings } = body;

  if (!config.models || config.models.length === 0) {
    return Response.json({ error: "At least one model is required" }, { status: 400 });
  }

  if (!drawings || Object.keys(drawings).length === 0) {
    return Response.json({ error: "Drawings are required" }, { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      function sendEvent(event: string, data: unknown) {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // Client disconnected
        }
      }

      try {
        sendEvent("started", {
          testCaseId: config.testCaseId,
          models: config.models,
          timestamp: new Date().toISOString(),
        });

        const result = await runE2ETest(config, drawings, (event, data) => {
          sendEvent(event, data);
        });

        sendEvent("complete", result);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendEvent("fatal", { error: message });
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
