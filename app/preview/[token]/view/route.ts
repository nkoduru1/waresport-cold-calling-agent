import { NextResponse } from "next/server";
import { recordPreviewView } from "@/lib/prospect-preview";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new NextResponse(null, { status: 403 });
  const { token } = await params;
  try {
    await recordPreviewView(token, request.headers.get("x-waresport-preview-viewer"));
    return new NextResponse(null, { status: 204 });
  } catch {
    console.error("[outreach] preview view could not be recorded");
    return new NextResponse(null, { status: 503 });
  }
}
