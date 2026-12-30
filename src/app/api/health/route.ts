import { NextResponse } from "next/server";
import { detectEngineInfo } from "@/tools/llmClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const engine = detectEngineInfo("auto");
  return NextResponse.json({
    status: "ok",
    app: "Zycus ClauseGuard",
    version: "1.0.0",
    engine,
    timestamp: new Date().toISOString(),
  });
}
