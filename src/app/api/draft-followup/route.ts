
import { NextResponse } from "next/server";
import { quote } from "../../../logic/fixtures";
import { activeRule } from "../../../logic/rules";
import { buildPrompt, parsePurchaseOrder, SYSTEM_PROMPT } from "../../../lib/followup";
import { allow } from "../../../lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TIMEOUT_MS = 15_000;

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!allow(ip)) return fail(429, "Too many requests");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fail(503, "Draft service is not configured");

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Invalid JSON");
  }

  const po = parsePurchaseOrder((body as { po?: unknown } | null)?.po);
  if (!po) return fail(400, "Invalid purchase order");

  if (activeRule.evaluate(po, quote).eligible) {
    return fail(400, "This order does not need review");
  }

  const generationConfig: Record<string, unknown> = {
    temperature: 0.3,
    maxOutputTokens: 400,
  };

  if (model.includes("2.5")) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: "user",
              parts: [{ text: buildPrompt(po, quote) }],
            },
          ],
          generationConfig,
        }),
        signal: controller.signal,
      },
    );

    if (!res.ok) {
      const errorBody = await res.text();

      console.error("Gemini API error:", {
        status: res.status,
        model,
        body: errorBody,
      });

      return fail(502, `Provider returned ${res.status}`);
    }

    const data = await res.json();

    const parts: { text?: string }[] =
      data?.candidates?.[0]?.content?.parts ?? [];

    const note = parts.map((p) => p.text ?? "").join("").trim();

    if (!note) {
      console.error("Gemini returned no text:", JSON.stringify(data));
      return fail(502, "Provider returned no text");
    }

    return NextResponse.json({
      note,
      poId: po.poId,
      version: po.version,
    });
  } catch (error) {
    console.error("Gemini request failed:", error);
    return fail(502, "Provider request failed");
  } finally {
    clearTimeout(timer);
  }
}
