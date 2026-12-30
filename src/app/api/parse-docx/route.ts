import { NextRequest, NextResponse } from "next/server";
import { parseDocxBuffer } from "@/tools/docxParser";

export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a .docx, .txt, or .md contract file." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 10 MB upload limit." },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (lowerName.endsWith(".docx")) {
      const parsed = await parseDocxBuffer(buffer);
      if (!parsed.text) {
        return NextResponse.json(
          { error: "Could not extract readable text from this .docx file." },
          { status: 422 }
        );
      }
      return NextResponse.json({
        filename: file.name,
        text: parsed.text,
        wordCount: parsed.wordCount,
        warnings: parsed.warnings,
      });
    }

    if (lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
      const text = buffer
        .toString("utf-8")
        .replace(/\r\n/g, "\n")
        .trim();
      const wordCount = text.split(/\s+/).filter(Boolean).length;
      if (!text) {
        return NextResponse.json(
          { error: "Uploaded text file is empty." },
          { status: 422 }
        );
      }
      return NextResponse.json({
        filename: file.name,
        text,
        wordCount,
        warnings: [],
      });
    }

    return NextResponse.json(
      { error: "Unsupported file type. Upload a .docx, .txt, or .md file." },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to parse uploaded document.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
