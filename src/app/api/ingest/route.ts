import { NextRequest, NextResponse } from "next/server";
import { ingestExternalUrl, ingestFileBuffer, ingestPastedText } from "@/lib/ingest";
import { checkRateLimit } from "@/lib/security";

export const runtime = "nodejs";

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  return (forwarded?.split(",")[0] ?? "local").trim();
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(`ingest:${getClientKey(req)}`, 30, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many uploads. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  try {
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "Please attach a file to upload." }, { status: 400 });
      }
      const arrayBuf = await file.arrayBuffer();
      const document = await ingestFileBuffer({
        buffer: Buffer.from(arrayBuf),
        fileName: file.name,
        mimeType: file.type,
      });
      return NextResponse.json({ document });
    }

    const body = (await req.json()) as { type?: string; text?: string; title?: string; url?: string };

    if (body.type === "text" || (body.text && !body.url)) {
      const document = ingestPastedText({
        text: body.text ?? "",
        title: body.title,
      });
      return NextResponse.json({ document });
    }

    if (body.type === "url" || body.url) {
      const document = await ingestExternalUrl(body.url ?? "");
      return NextResponse.json({ document });
    }

    return NextResponse.json({ error: "Invalid ingest request." }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process document.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
