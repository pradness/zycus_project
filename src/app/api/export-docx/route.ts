import { NextRequest, NextResponse } from "next/server";
import { buildCleanDraftDocx, buildRedlineReportDocx } from "@/tools/docxExporter";
import { ExportRequestSchema } from "@/types/contract";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = ExportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid export payload." },
      { status: 400 }
    );
  }

  const { analysis, decisions, format } = parsed.data;

  try {
    const buffer =
      format === "redline"
        ? await buildRedlineReportDocx(analysis, decisions)
        : await buildCleanDraftDocx(analysis, decisions);

    const safeSlug = analysis.metadata.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) || "contract";

    const filename =
      format === "redline"
        ? `${safeSlug}-clauseguard-redline-report.docx`
        : `${safeSlug}-accepted-clean-draft.docx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate .docx export.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
