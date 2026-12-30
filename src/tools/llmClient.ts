import { z } from "zod";
import type { EngineInfo } from "@/types/contract";

const PROVIDER_ORDER = ["gemini", "openai", "groq"] as const;
type LiveProvider = (typeof PROVIDER_ORDER)[number];

export function detectEngineInfo(forceMode?: "auto" | "deterministic"): EngineInfo {
  if (forceMode === "deterministic") {
    return {
      provider: "deterministic",
      llmEnabled: false,
      model: "rule-engine-v1",
      fallbackReason: "Deterministic mode selected manually.",
    };
  }

  const explicit = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (explicit === "deterministic") {
    return {
      provider: "deterministic",
      llmEnabled: false,
      model: "rule-engine-v1",
      fallbackReason: "LLM_PROVIDER set to deterministic.",
    };
  }

  const keyMap: Record<LiveProvider, string | undefined> = {
    gemini: process.env.GEMINI_API_KEY?.trim(),
    openai: process.env.OPENAI_API_KEY?.trim(),
    groq: process.env.GROQ_API_KEY?.trim(),
  };

  const modelMap: Record<LiveProvider, string> = {
    gemini: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    openai: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    groq: process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile",
  };

  if (explicit && (explicit === "gemini" || explicit === "openai" || explicit === "groq")) {
    if (keyMap[explicit]) {
      return { provider: explicit, llmEnabled: true, model: modelMap[explicit] };
    }
    return {
      provider: "deterministic",
      llmEnabled: false,
      model: "rule-engine-v1",
      fallbackReason: `LLM_PROVIDER=${explicit} requested, but API key is missing.`,
    };
  }

  for (const provider of PROVIDER_ORDER) {
    if (keyMap[provider]) {
      return { provider, llmEnabled: true, model: modelMap[provider] };
    }
  }

  return {
    provider: "deterministic",
    llmEnabled: false,
    model: "rule-engine-v1",
    fallbackReason: "No LLM API key configured (add GEMINI_API_KEY, OPENAI_API_KEY, or GROQ_API_KEY to enable live LLM).",
  };
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export interface LlmJsonResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

/**
 * Calls the active LLM provider (Gemini / OpenAI / Groq) with strict timeout
 * and Zod schema validation. Returns `{ ok: false, error }` cleanly on any failure
 * so callers can degrade gracefully to deterministic logic.
 */
export async function callLlmJson<T>(
  engine: EngineInfo,
  systemPrompt: string,
  userPrompt: string,
  schema: z.ZodType<T>,
  timeoutMs = 15000
): Promise<LlmJsonResult<T>> {
  if (!engine.llmEnabled || engine.provider === "deterministic") {
    return { ok: false, error: "LLM disabled" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let rawText = "";

    if (engine.provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        engine.model
      )}:generateContent?key=${encodeURIComponent(apiKey || "")}`;

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        return { ok: false, error: `Gemini API HTTP ${res.status}` };
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else {
      const isGroq = engine.provider === "groq";
      const apiKey = isGroq ? process.env.GROQ_API_KEY?.trim() : process.env.OPENAI_API_KEY?.trim();
      const endpoint = isGroq
        ? "https://api.groq.com/openai/v1/chat/completions"
        : "https://api.openai.com/v1/chat/completions";

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey || ""}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: engine.model,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });

      if (!res.ok) {
        return { ok: false, error: `${engine.provider.toUpperCase()} API HTTP ${res.status}` };
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = json.choices?.[0]?.message?.content ?? "";
    }

    if (!rawText.trim()) {
      return { ok: false, error: "Empty LLM response" };
    }

    const parsedJson: unknown = JSON.parse(extractJsonObject(rawText));
    const validated = schema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        ok: false,
        error: `Schema validation failed: ${validated.error.issues[0]?.message ?? "invalid structure"}`,
      };
    }

    return { ok: true, data: validated.data };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown LLM error";
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}
